// Words for the import screen: every code, phase and error kind the engine reports becomes plain
// text here. Inputs are value-free (codes, HAR field names, numbers), so nothing from a capture
// can reach this text. Copy states what was observed in this file, never what the API does
// (evidence-integrity rule 8).
import type {
  Diagnostic,
  DiagnosticCode,
  DiagnosticGroup,
  ReadErrorKind,
} from "../engine/view/types";
import type { ImportOutcome } from "../worker/client";
import type { Phase } from "../worker/protocol";

export const count = (n: number) => n.toLocaleString("en-US");
const plural = (n: number, one: string, many: string) => `${count(n)} ${n === 1 ? one : many}`;

/** Decimal units, as the size policy reads SPEC §5.4 (500 MB = 500,000,000 bytes). */
export function formatSize(bytes: number): string {
  if (bytes >= 1_000_000) {
    const mb = bytes / 1_000_000;
    return `${Number.isInteger(mb) ? count(mb) : mb.toFixed(1).replace(/\.0$/, "")} MB`;
  }
  if (bytes >= 1_000) return `${count(Math.round(bytes / 1_000))} KB`;
  return plural(bytes, "byte", "bytes");
}

export const PHASE_TEXT: Readonly<Record<Phase, string>> = {
  read: "Reading the file…",
  parse: "Parsing the JSON…",
  normalize: "Reading entries…",
  group: "Grouping endpoints…",
};

export const CANCELLED_TEXT = "Import cancelled; nothing was kept.";

/** C0 and C1 controls, DEL, the LRM/RLM marks and the bidi embeddings, overrides and isolates. */
function isHidden(cp: number): boolean {
  return (
    cp <= 0x1f ||
    (cp >= 0x7f && cp <= 0x9f) ||
    cp === 0x200e ||
    cp === 0x200f ||
    (cp >= 0x202a && cp <= 0x202e) ||
    (cp >= 0x2066 && cp <= 0x2069)
  );
}

/** Control and bidirectional-override characters made visible as U+FFFD, so a file name can
 *  never reorder or hide the text around it (untrusted-input rule 6). One pass, no regex. */
export function displayName(name: string): string {
  return Array.from(name, (ch) => (isHidden(ch.codePointAt(0) ?? 0) ? "\ufffd" : ch)).join("");
}

/** One label per code; the record type makes a new code fail the typecheck until it has words. */
const CODE_TEXT: Readonly<Record<DiagnosticCode, string>> = {
  "file-too-large": "File larger than the limit",
  "file-read-failed": "File could not be read",
  "not-json": "Not valid JSON",
  "probably-truncated": "File ends early",
  "missing-log": "No log object",
  "missing-entries": "No entries list",
  "har-too-deep": "Nested too deeply",
  "out-of-memory": "Too large for the memory available",
  "internal-error": "Internal error",
  "entry-not-object": "Not an entry object",
  "missing-request": "No request",
  "missing-method": "No request method",
  "missing-url": "No request URL",
  "unparseable-url": "Request URL cannot be parsed",
  "entry-internal-error": "Entry could not be read (internal error)",
  "malformed-json": "Body declared as JSON is not valid JSON",
  "body-too-large": "Body too large to analyse",
  "body-too-deep": "Body nested too deeply to parse",
  "base64-invalid-utf8": "Base64 body is not valid UTF-8 text",
  "status-out-of-range": "Response status not between 100 and 599, kept without a status",
  "file-above-supported": "File above the measured size",
  "query-string-mismatch": "queryString differs from the URL's query, both kept",
  "field-wrong-type": "Field of the wrong type, ignored",
  "limit-samples": "Sample limit reached",
  "limit-array-elements": "Array element limit reached",
  "limit-depth": "Depth limit reached",
  "limit-properties": "Property limit reached",
  "limit-values": "Value limit reached",
  "limit-type-samples": "Narrower type withheld: too few requests",
  "ambiguous-url": "Request URL read differently by URL parsers, kept out of endpoint discovery",
  "version-not-1.2": "HAR version is not 1.2; read with the 1.2 structure",
  "no-response": "No response observed",
  "body-not-captured": "Body not captured",
  "unsupported-traffic": "Traffic of a kind this app does not analyse",
  "non-http-scheme": "Not an HTTP or HTTPS request, kept out of endpoint discovery",
};

/** One diagnostic of one entry: "Label (field)". */
export function diagnosticText(d: Diagnostic): string {
  return `${CODE_TEXT[d.code]}${d.field === undefined ? "" : ` (${d.field})`}`;
}

/** "Label (field): 3 entries, find numbers 2, 3, 4 and 1 more" */
export function groupText(g: DiagnosticGroup): string {
  const label = `${CODE_TEXT[g.code]}${g.field === undefined ? "" : ` (${g.field})`}`;
  if (g.entryIds.length === 0) return label;
  const ids = g.entryIds.map(count).join(", ");
  const more = g.count - g.entryIds.length;
  const numbers = `${g.entryIds.length === 1 ? "find number" : "find numbers"} ${ids}`;
  return `${label}: ${plural(g.count, "entry", "entries")}, ${numbers}${more > 0 ? ` and ${count(more)} more` : ""}`;
}

export function aboveSupportedText(g: DiagnosticGroup): string {
  return `This file is ${formatSize(g.detail?.actual ?? 0)}, above the ${formatSize(g.detail?.limit ?? 0)} this app has been measured to open; it may run out of memory.`;
}

const REEXPORT =
  "Re-export the HAR from the browser's network panel (Save all as HAR) and open it again.";
const RETRY = "Try opening the file again.";

export interface ErrorText {
  readonly reason: string;
  readonly advice: string;
}

function invalidText(
  error: ReadErrorKind,
  outcome: Extract<ImportOutcome, { kind: "invalid" }>,
): ErrorText {
  const { code, detail } = outcome.diagnostic;
  switch (error) {
    case "too-large":
      return code === "file-too-large"
        ? {
            reason: `This file is ${formatSize(detail?.actual ?? 0)}, larger than the ${formatSize(detail?.limit ?? 0)} limit.`,
            advice:
              "Export a smaller capture, for example by clearing the network panel before recording.",
          }
        : {
            reason: "This file is too large to parse in the memory available.",
            advice:
              "Export a smaller capture, for example by clearing the network panel before recording.",
          };
    case "too-deep":
      return {
        reason: `This file nests more than ${count(detail?.limit ?? 0)} levels deep, so it is not parsed.`,
        advice: REEXPORT,
      };
    case "not-json":
      return {
        reason:
          detail?.line === undefined
            ? "This file is not valid JSON, so it is not a HAR file."
            : `This file is not valid JSON: the first error is at line ${count(detail.line)}, column ${count(detail.column ?? 0)}.`,
        advice: REEXPORT,
      };
    case "probably-truncated":
      return {
        reason: "This file ends before its JSON is complete; it was probably cut off while saving.",
        advice: REEXPORT,
      };
    case "not-a-har":
      return {
        reason:
          code === "missing-log"
            ? "This JSON file is not a HAR file: it has no log object."
            : "This JSON file is not a HAR file: its log has no entries list.",
        advice: REEXPORT,
      };
    case "internal":
      return { reason: "The analysis stopped unexpectedly.", advice: RETRY };
  }
}

export function errorText(
  outcome: Extract<ImportOutcome, { kind: "invalid" | "failed" }>,
): ErrorText {
  if (outcome.kind === "invalid") return invalidText(outcome.error, outcome);
  return outcome.code === "file-read-failed"
    ? {
        reason: "The file could not be read.",
        advice: "Check that the file still exists and that you can open it, then try again.",
      }
    : { reason: "The analysis stopped unexpectedly.", advice: RETRY };
}

export function openedText(s: { entries: number; kept: number; skipped: number }): string {
  return `Opened: ${plural(s.entries, "entry", "entries")}, ${count(s.kept)} kept, ${count(s.skipped)} skipped.`;
}

/** The status line's reveal count (C9.7b): nothing until a value has been revealed. */
export function revealedText(n: number): string {
  return n === 0 ? "" : ` ${plural(n, "value", "values")} revealed this session.`;
}
