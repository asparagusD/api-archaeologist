// The export encoders (untrusted-input rule 8, SPEC §5.4, THREAT_MODEL T7, ADR-0020): the only
// producers of ExportText. Documents arrive as data from the builders and leave as text written
// by an encoder, never by concatenation, so no captured string can change their structure. JSON
// is JSON.stringify, two-space indented with a final newline, in the builders' key order (so the
// same document always gives the same bytes). YAML is the `yaml` library's YAML 1.2 output with
// no anchors or aliases, no line folding, and strings quoted wherever a YAML 1.1 reader would
// read them as something else (`yes`, `<<`), so the file means the same in older tools. Unicode
// line separators are already escaped by visible() in every captured string. The library logs
// nothing, and a failure leaves as a fixed, value-free error (untrusted-input rule 7).
import { stringify } from "yaml";
import type { JsonObject } from "./openapiParts.ts";

declare const exportText: unique symbol;
/** Text made only by these encoders. */
export type ExportText = string & { readonly [exportText]: true };

/** Thrown when an encoder fails; carries no document content. */
export class EncodeError extends Error {
  constructor(format: "json" | "yaml") {
    super(`${format}-encode-failed`);
    this.name = "EncodeError";
  }
}

/** A Markdown document from lines that markdown.ts built with the encode.ts encoders only. */
export function markdownText(lines: readonly string[]): ExportText {
  return `${lines.join("\n")}\n` as ExportText;
}

export function toJson(doc: JsonObject): ExportText {
  try {
    return `${JSON.stringify(doc, null, 2)}\n` as ExportText;
  } catch {
    throw new EncodeError("json");
  }
}

export function toYaml(doc: JsonObject): ExportText {
  try {
    return stringify(doc, {
      version: "1.2",
      aliasDuplicateObjects: false,
      lineWidth: 0,
      compat: "yaml-1.1",
      logLevel: "silent",
    }) as ExportText;
  } catch {
    throw new EncodeError("yaml");
  }
}
