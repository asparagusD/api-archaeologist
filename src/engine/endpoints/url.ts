// A captured request URL as endpoint discovery reads it (SPEC Feature 2, A1, ADR-0012). The
// standard parser (inside parseAbsoluteUrl's guard) decides validity and gives the origin; the
// path and query are cut from the URL text itself, because the parser rewrites paths (dot
// segments, percent-encoding, tab removal). The cut is used only when the text lines up with the
// parser's reading; otherwise the entry is excluded from grouping with a value-free diagnostic
// and stays in the capture as evidence. Nothing here decodes or rewrites the observed text, and
// userinfo is reduced to a flag. Raw capture values: worker only (I2).
import { info, skipped, warning, type Diagnostic } from "../model/diagnostic.ts";
import type { EntryId } from "../model/ids.ts";
import { parseAbsoluteUrl } from "../har/url.ts";

/** Scheme, lower-cased host as the parser gives it, and port with defaults made explicit (A1). */
export interface Origin {
  readonly scheme: "http" | "https";
  readonly host: string;
  readonly port: number;
}

/** One `name=value` piece of the raw query; `value` is absent when the piece has no `=`. */
export interface RawPair {
  readonly name: string;
  readonly value?: string;
}

export interface RequestTarget {
  readonly origin: Origin;
  /** The observed path; an empty path is `/`, the request target HTTP sends (RFC 9110 §4.2.3). */
  readonly path: string;
  /** `path` split on `/` after the leading one: empty segments and a trailing slash kept. */
  readonly segments: readonly string[];
  /** Observed form for display; inference reads the decoded `request.query` (ADR-0012). */
  readonly query: readonly RawPair[];
  /** The URL carried a user name or password; the values are not kept (A20). */
  readonly hasCredentials: boolean;
}

export type UrlResult =
  | { readonly kind: "http"; readonly target: RequestTarget }
  | { readonly kind: "excluded"; readonly diagnostic: Diagnostic }
  | { readonly kind: "unparseable"; readonly diagnostic: Diagnostic };

const DEFAULT_PORT = { http: 80, https: 443 } as const;

/** One comparable string per origin, default port always written. */
export const originKey = (o: Origin): string => `${o.scheme}://${o.host}:${o.port}`;

/** Leading and trailing C0 controls and spaces, which the URL Standard strips before parsing. */
function trimControls(text: string): string {
  let start = 0;
  let end = text.length;
  while (start < end && text.charCodeAt(start) <= 0x20) start++;
  while (end > start && text.charCodeAt(end - 1) <= 0x20) end--;
  return text.slice(start, end);
}

/** First index of any of `chars` at or after `from`, or `text.length`. */
function indexOfAny(text: string, chars: string, from: number): number {
  for (let i = from; i < text.length; i++) if (chars.includes(text.charAt(i))) return i;
  return text.length;
}

function rawPairs(query: string): RawPair[] {
  const pairs: RawPair[] = [];
  for (const piece of query.split("&")) {
    if (piece === "") continue;
    const eq = piece.indexOf("=");
    pairs.push(eq < 0 ? { name: piece } : { name: piece.slice(0, eq), value: piece.slice(eq + 1) });
  }
  return pairs;
}

export function parseRequestUrl(text: string, entryId: EntryId): UrlResult {
  const where = { entryId, field: "request.url" } as const;
  const parsed = parseAbsoluteUrl(text);
  if (parsed === undefined) {
    return { kind: "unparseable", diagnostic: skipped("unparseable-url", entryId, "request.url") };
  }
  const scheme = parsed.protocol.slice(0, -1);
  if (scheme !== "http" && scheme !== "https") {
    return { kind: "excluded", diagnostic: info("non-http-scheme", where) };
  }
  const ambiguous: UrlResult = { kind: "excluded", diagnostic: warning("ambiguous-url", where) };

  // The strict shape `scheme://authority[/path][?query][#fragment]`, with nothing the parser
  // would remove or reinterpret: no backslash, tab, CR or LF anywhere, and at most one `@`.
  const trimmed = trimControls(text);
  const prefix = `${scheme}://`;
  if (trimmed.slice(0, prefix.length).toLowerCase() !== prefix) return ambiguous;
  if (/[\\\t\r\n]/.test(trimmed)) return ambiguous;
  const authorityEnd = indexOfAny(trimmed, "/?#", prefix.length);
  const authority = trimmed.slice(prefix.length, authorityEnd);
  const at = authority.indexOf("@");
  if (at !== authority.lastIndexOf("@")) return ambiguous;
  const hostPort = authority.slice(at + 1).toLowerCase();
  const port = parsed.port === "" ? DEFAULT_PORT[scheme] : Number(parsed.port);
  if (hostPort !== parsed.host && hostPort !== `${parsed.hostname}:${port}`) return ambiguous;

  const fragment = indexOfAny(trimmed, "#", authorityEnd);
  const queryStart = indexOfAny(trimmed.slice(0, fragment), "?", authorityEnd);
  const rawPath = trimmed.slice(authorityEnd, queryStart);
  const path = rawPath === "" ? "/" : rawPath;
  return {
    kind: "http",
    target: {
      origin: { scheme, host: parsed.hostname, port },
      path,
      segments: path.slice(1).split("/"),
      query: rawPairs(trimmed.slice(Math.min(queryStart + 1, fragment), fragment)),
      hasCredentials: parsed.username !== "" || parsed.password !== "",
    },
  };
}
