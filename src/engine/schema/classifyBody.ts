// Body kinds (SPEC F5, C6.1): one captured body becomes a Claim of its kind, with its declared
// content type kept. Only a JSON-family type is parsed for schema inference; plain text that
// parses as an object or array is `json-sniffed`, an inference labelled F5-json-sniff, and schema
// inference stays unavailable for it as for every other non-JSON type. Base64 is decoded only
// for textual types, as strict UTF-8 (A4); binary is never decoded or interpreted. Parsing is
// guarded: size in UTF-8 bytes and nesting depth are checked against policy first, and only
// SyntaxError and RangeError are caught. Diagnostics carry codes, the field and numbers only.
import { nestsDeeperThan } from "../har/jsonText.ts";
import { inferred, observed, type Claim } from "../model/claim.ts";
import { info, warning, type Diagnostic, type HarField } from "../model/diagnostic.ts";
import type { EntryId } from "../model/ids.ts";
import { policy } from "../policy.ts";

export type BodyKind =
  "json" | "json-sniffed" | "form" | "text" | "html" | "binary" | "empty" | "too-large";

export type ParseOutcome =
  | { readonly ok: true; readonly value: unknown }
  | { readonly ok: false; readonly reason: "malformed-json" | "body-too-deep" };

export interface BodySource {
  readonly text?: string;
  readonly mimeType?: string;
  readonly base64: boolean;
  readonly size?: number;
}

export interface ClassifiedBody {
  readonly kind: Claim<BodyKind>;
  /** Lower-cased essence, parameters dropped (A2). */
  readonly mediaType?: string;
  /** As observed, for display. */
  readonly declaredMimeType?: string;
  /** The body text (decoded when `decodedFromBase64`); absent for binary, empty and too-large. */
  readonly text?: string;
  readonly decodedFromBase64: boolean;
  /** Only for kind `json`. */
  readonly parse?: ParseOutcome;
  readonly note?: "automatic schema inference unavailable";
  readonly diagnostics: readonly Diagnostic[];
}

export interface BodyWhere {
  readonly entryId: EntryId;
  readonly field: HarField;
}

function essence(mime: string | undefined): string | undefined {
  if (mime === undefined) return undefined;
  const semi = mime.indexOf(";");
  const e = (semi < 0 ? mime : mime.slice(0, semi)).trim().toLowerCase();
  return e === "" ? undefined : e;
}

const has = (
  m: string,
  types: readonly string[],
  prefixes: readonly string[] = [],
  suffixes: readonly string[] = [],
) =>
  types.includes(m) || prefixes.some((p) => m.startsWith(p)) || suffixes.some((s) => m.endsWith(s));

const isJson = (m: string) =>
  has(m, policy.classify.jsonMediaTypes, [], policy.classify.jsonMediaSuffixes);
const isBinary = (m: string) =>
  has(m, policy.bodies.binaryMediaTypes, policy.bodies.binaryMediaPrefixes);
const isTextual = (m: string) =>
  isJson(m) ||
  has(
    m,
    policy.bodies.textMediaTypes,
    policy.bodies.textMediaPrefixes,
    policy.bodies.textMediaSuffixes,
  );

/** True when the UTF-8 encoding of `text` is longer than `limit` bytes; stops early. */
function utf8LongerThan(text: string, limit: number): boolean {
  if (text.length > limit) return true;
  let bytes = 0;
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i);
    if (c < 0x80) bytes += 1;
    else if (c < 0x800) bytes += 2;
    else if (c >= 0xd800 && c <= 0xdbff && (text.charCodeAt(i + 1) & 0xfc00) === 0xdc00) {
      bytes += 4;
      i++;
    } else bytes += 3; // lone surrogates are encoded as U+FFFD
    if (bytes > limit) return true;
  }
  return false;
}

/** Strict UTF-8 text of a base64 body, or which decoding step failed. */
function decodeBase64(text: string): { text: string } | { invalid: "base64" | "utf8" } {
  let binary: string;
  try {
    binary = atob(text);
  } catch {
    return { invalid: "base64" };
  }
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  try {
    return { text: new TextDecoder("utf-8", { fatal: true }).decode(bytes) };
  } catch {
    return { invalid: "utf8" };
  }
}

/** JSON.parse behind the policy depth pre-scan; only SyntaxError and RangeError are caught. */
export function parseJsonGuarded(text: string): ParseOutcome {
  if (nestsDeeperThan(text, policy.limits.maxBodyJsonDepth))
    return { ok: false, reason: "body-too-deep" };
  try {
    return { ok: true, value: JSON.parse(text) as unknown };
  } catch (e) {
    if (e instanceof SyntaxError) return { ok: false, reason: "malformed-json" };
    if (e instanceof RangeError) return { ok: false, reason: "body-too-deep" };
    throw e;
  }
}

/** `parse: false` classifies without parsing JSON (no `parse`, no parse diagnostics; C6.4 samples first). */
export function classifyBody(
  source: BodySource,
  where: BodyWhere,
  options: { readonly parse?: boolean } = {},
): ClassifiedBody {
  const media = essence(source.mimeType);
  const diagnostics: Diagnostic[] = [];
  const at = { entryId: where.entryId, field: where.field };
  const result = (
    kind: BodyKind,
    extra: Partial<ClassifiedBody> = {},
    claim?: Claim<BodyKind>,
  ): ClassifiedBody => ({
    kind: claim ?? observed(kind, [where.entryId]),
    ...(media === undefined ? {} : { mediaType: media }),
    ...(source.mimeType === undefined ? {} : { declaredMimeType: source.mimeType }),
    decodedFromBase64: false,
    ...(kind === "json" || kind === "empty"
      ? {}
      : { note: "automatic schema inference unavailable" }),
    ...extra,
    diagnostics,
  });

  let text = source.text;
  if (text === undefined || text === "") {
    if ((source.size ?? 0) > 0) diagnostics.push(info("body-not-captured", at));
    return result("empty");
  }
  if (media !== undefined && isBinary(media)) return result("binary");
  const max = policy.limits.maxBodyBytes;
  const tooLarge = () => {
    diagnostics.push(warning("body-too-large", { ...at, detail: { limit: max } }));
    return result("too-large");
  };
  let decoded = false;
  if (source.base64) {
    if (media === undefined || !isTextual(media)) return result("binary");
    if (text.length > Math.ceil((max * 4) / 3) + 4) return tooLarge();
    const d = decodeBase64(text);
    if ("invalid" in d) {
      if (d.invalid === "utf8") diagnostics.push(warning("base64-invalid-utf8", at));
      return result("binary");
    }
    text = d.text;
    decoded = true;
  }
  if (utf8LongerThan(text, max)) return tooLarge();
  const kept = { text, decodedFromBase64: decoded };
  if (media === undefined) return result("text", kept);
  if (isJson(media)) {
    if (options.parse === false) return result("json", kept);
    const parse = parseJsonGuarded(text);
    if (!parse.ok) {
      const detail =
        parse.reason === "body-too-deep"
          ? { detail: { limit: policy.limits.maxBodyJsonDepth } }
          : {};
      diagnostics.push(warning(parse.reason, { ...at, ...detail }));
    }
    return result("json", { ...kept, parse });
  }
  if (has(media, policy.bodies.htmlMediaTypes)) return result("html", kept);
  if (has(media, policy.bodies.formMediaTypes)) return result("form", kept);
  if (has(media, policy.bodies.sniffMediaTypes)) {
    const first = text.trimStart()[0];
    if (first === "{" || first === "[") {
      const parse = parseJsonGuarded(text);
      if (parse.ok && typeof parse.value === "object" && parse.value !== null) {
        const claim = inferred<BodyKind>("json-sniffed", {
          rule: "F5-json-sniff",
          support: 1,
          outOf: 1,
          entryIds: [where.entryId],
        });
        return result("json-sniffed", kept, claim);
      }
    }
  }
  return result("text", kept);
}
