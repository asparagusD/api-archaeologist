// Value-free diagnostics (DATA_MODEL "Diagnostics", untrusted-input rule 7): a code, its severity,
// an optional find number, a fixed HAR field name and numbers. No field can hold capture text,
// so a diagnostic may go to the UI, exports and logs as it is. The UI turns codes into words.
import type { EntryId } from "./ids.ts";

/** Every code under exactly one severity, as in the DATA_MODEL table. */
export const DIAGNOSTIC_CODES = Object.freeze({
  fatal: Object.freeze([
    "file-too-large",
    "file-read-failed",
    "not-json",
    "probably-truncated",
    "missing-log",
    "missing-entries",
    "har-too-deep",
    "out-of-memory",
    "internal-error",
  ] as const),
  skipped: Object.freeze([
    "entry-not-object",
    "missing-request",
    "missing-method",
    "missing-url",
    "unparseable-url",
    "entry-internal-error",
  ] as const),
  warning: Object.freeze([
    "malformed-json",
    "body-too-large",
    "body-too-deep",
    "base64-invalid-utf8",
    "status-out-of-range",
    "file-above-supported",
    "query-string-mismatch",
    "field-wrong-type",
    "limit-samples",
    "limit-array-elements",
    "limit-depth",
    "limit-properties",
    "limit-values",
    "limit-type-samples",
    "ambiguous-url",
  ] as const),
  info: Object.freeze([
    "version-not-1.2",
    "no-response",
    "body-not-captured",
    "unsupported-traffic",
    "non-http-scheme",
  ] as const),
});

export type Severity = keyof typeof DIAGNOSTIC_CODES;
export type CodeOf<S extends Severity> = (typeof DIAGNOSTIC_CODES)[S][number];
export type DiagnosticCode = CodeOf<Severity>;
/** Codes that mark a result as cut short by a policy limit (Provenance `limits`). */
export type LimitCode = Extract<DiagnosticCode, `limit-${string}`>;

/** The fixed vocabulary of HAR locations a diagnostic may name (SPEC Feature 1 fields). */
export type HarField =
  | "log"
  | "log.version"
  | "log.creator"
  | "log.browser"
  | "log.entries"
  | "entry"
  | `entry.${"startedDateTime" | "time" | "serverIPAddress" | "pageref" | "_resourceType"}`
  | "request"
  | `request.${"method" | "url" | "httpVersion" | "headers" | "queryString" | "cookies"}`
  | `request.postData${"" | ".mimeType" | ".text" | ".params"}`
  | `request.${"headersSize" | "bodySize"}`
  | "response"
  | `response.${"status" | "statusText" | "httpVersion" | "headers" | "cookies" | "redirectURL"}`
  | `response.${"headersSize" | "bodySize" | "content"}`
  | `response.content.${"size" | "mimeType" | "text" | "encoding"}`;

export interface Detail {
  readonly line?: number;
  readonly column?: number;
  readonly limit?: number;
  readonly actual?: number;
}

export interface Diagnostic {
  readonly code: DiagnosticCode;
  readonly severity: Severity;
  readonly entryId?: EntryId;
  readonly field?: HarField;
  readonly detail?: Detail;
}

export interface Where {
  readonly entryId?: EntryId;
  readonly field?: HarField;
  readonly detail?: Detail;
}

export function severityOf(code: DiagnosticCode): Severity {
  for (const severity of ["fatal", "skipped", "warning", "info"] as const) {
    if ((DIAGNOSTIC_CODES[severity] as readonly string[]).includes(code)) return severity;
  }
  // Unreachable while DiagnosticCode is derived from DIAGNOSTIC_CODES.
  throw new RangeError("unknown diagnostic code");
}

function make(code: DiagnosticCode, where: Where): Diagnostic {
  return {
    code,
    severity: severityOf(code),
    ...(where.entryId === undefined ? {} : { entryId: where.entryId }),
    ...(where.field === undefined ? {} : { field: where.field }),
    ...(where.detail === undefined ? {} : { detail: where.detail }),
  };
}

/** The import cannot continue; nothing is shown but this. */
export const fatal = (code: CodeOf<"fatal">, detail?: Detail, field?: HarField): Diagnostic =>
  make(code, {
    ...(detail === undefined ? {} : { detail }),
    ...(field === undefined ? {} : { field }),
  });

/** One entry was left out; SPEC Feature 1 requires its find number and the reason. */
export const skipped = (code: CodeOf<"skipped">, entryId: EntryId, field?: HarField): Diagnostic =>
  make(code, field === undefined ? { entryId } : { entryId, field });

export const warning = (code: CodeOf<"warning">, where: Where = {}): Diagnostic =>
  make(code, where);

export const info = (code: CodeOf<"info">, where: Where = {}): Diagnostic => make(code, where);
