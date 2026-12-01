// Read stage (ADR-0003, SPEC Feature 1 "Invalid file", §5.4): size check against the policy,
// byte-order mark, depth pre-scan, guarded JSON.parse, then the top-level HAR shape. It returns
// a source of raw entries, so a streaming tokenizer (ADR-0003 option D) can replace the parse
// behind the same interface. Never throws; diagnostics carry codes, field names and numbers only.
import { fatal, info, warning, type Diagnostic } from "../model/diagnostic.ts";
import { policy, type Policy } from "../policy.ts";
import { firstSyntaxError, lineAndColumn, nestsDeeperThan } from "./jsonText.ts";

export type ReadLimits = Pick<
  Policy["limits"],
  "fileRefuseBytes" | "supportedFileBytes" | "maxHarDepth"
>;

/** Raw, untrusted entry values in file order; position is 0-based (find number = position + 1). */
export interface RawEntrySource {
  readonly count: number;
  at(position: number): unknown;
  /** Drops the reference to the parsed entries, so the tree can be collected; `at` then returns undefined. */
  release(): void;
}

export interface NameVersion {
  readonly name?: string;
  readonly version?: string;
}

/** Capture metadata as observed: raw capture text, so it stays in the worker. */
export interface CaptureHeader {
  readonly version?: string;
  readonly creator?: NameVersion;
  readonly browser?: NameVersion;
}

export type ReadErrorKind =
  "too-large" | "too-deep" | "not-json" | "probably-truncated" | "not-a-har" | "internal";

export type ReadResult =
  | {
      readonly ok: true;
      readonly header: CaptureHeader;
      readonly entries: RawEntrySource;
      readonly diagnostics: readonly Diagnostic[];
    }
  | {
      readonly ok: false;
      readonly error: ReadErrorKind;
      readonly diagnostic: Diagnostic;
      readonly diagnostics: readonly Diagnostic[];
    };

/** Size decision for a file of `byteLength` bytes; the worker also uses it before reading. */
export function checkSize(byteLength: number, limits: ReadLimits): "ok" | "warn" | "refuse" {
  if (byteLength > limits.fileRefuseBytes) return "refuse";
  if (byteLength > limits.supportedFileBytes) return "warn";
  return "ok";
}

function own(value: unknown, key: string): unknown {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return undefined;
  return Object.hasOwn(value, key) ? (value as Record<string, unknown>)[key] : undefined;
}

const isObject = (v: unknown): v is object =>
  typeof v === "object" && v !== null && !Array.isArray(v);

function text(value: unknown): string | undefined {
  return typeof value === "string" ? value : undefined;
}

function nameVersion(value: unknown): NameVersion | undefined {
  if (!isObject(value)) return undefined;
  const name = text(own(value, "name"));
  const version = text(own(value, "version"));
  return { ...(name === undefined ? {} : { name }), ...(version === undefined ? {} : { version }) };
}

/** `byteLength` is the file's size in bytes (File.size), not the decoded text's length. */
export function readCapture(
  input: string,
  byteLength: number,
  limits: ReadLimits = policy.limits,
): ReadResult {
  const diagnostics: Diagnostic[] = [];
  const fail = (error: ReadErrorKind, diagnostic: Diagnostic): ReadResult => ({
    ok: false,
    error,
    diagnostic,
    diagnostics: [...diagnostics, diagnostic],
  });
  try {
    const size = checkSize(byteLength, limits);
    const sizes = { limit: limits.fileRefuseBytes, actual: byteLength };
    if (size === "refuse") return fail("too-large", fatal("file-too-large", sizes));
    if (size === "warn") {
      const detail = { limit: limits.supportedFileBytes, actual: byteLength };
      diagnostics.push(warning("file-above-supported", { detail }));
    }

    const body = input.charCodeAt(0) === 0xfeff ? input.slice(1) : input;
    if (nestsDeeperThan(body, limits.maxHarDepth)) {
      return fail("too-deep", fatal("har-too-deep", { limit: limits.maxHarDepth }));
    }

    let root: unknown;
    try {
      root = JSON.parse(body);
    } catch (e) {
      if (e instanceof RangeError) return fail("too-large", fatal("out-of-memory"));
      if (!(e instanceof SyntaxError)) throw e;
      if (body.trim() === "") return fail("not-json", fatal("not-json"));
      const offset = firstSyntaxError(body);
      if (offset === body.length) return fail("probably-truncated", fatal("probably-truncated"));
      return fail(
        "not-json",
        fatal("not-json", offset < 0 ? undefined : lineAndColumn(body, offset)),
      );
    }

    const log = own(root, "log");
    if (!isObject(log)) return fail("not-a-har", fatal("missing-log", undefined, "log"));
    const list = own(log, "entries");
    if (!Array.isArray(list)) {
      return fail("not-a-har", fatal("missing-entries", undefined, "log.entries"));
    }

    const version = text(own(log, "version"));
    if (version !== "1.2") diagnostics.push(info("version-not-1.2", { field: "log.version" }));
    const creator = nameVersion(own(log, "creator"));
    const browser = nameVersion(own(log, "browser"));
    let entries: readonly unknown[] | undefined = list;
    return {
      ok: true,
      header: {
        ...(version === undefined ? {} : { version }),
        ...(creator === undefined ? {} : { creator }),
        ...(browser === undefined ? {} : { browser }),
      },
      entries: {
        count: list.length,
        at: (position) => entries?.[position],
        release: () => {
          entries = undefined;
        },
      },
      diagnostics,
    };
  } catch {
    // A throw here is a bug, not bad input; its message is dropped (it may quote the file).
    return fail("internal", fatal("internal-error"));
  }
}
