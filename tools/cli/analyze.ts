// `npm run analyze -- <file.har> [--summary] [--explain "<METHOD> <path or template>"]`: runs the
// engine on a capture in plain Node (no DOM, no bundler; Node's built-in type stripping). It calls
// analyze (openCapture, the function the worker calls, then endpoint grouping) and prints the
// value-free SessionSummary (or the read error) and endpoint rows: counts, codes, field names,
// find numbers, and templates with opaque segments withheld (report.ts), never query strings,
// headers or bodies (hard constraint 4). The table adds schema group counts per endpoint (C6.4);
// `--explain` prints the rules and find numbers behind the matching candidates and each schema
// node's support (schemaReport.ts). Imports only the engine and Node built-ins. Exit codes: 0 opened, 1 the
// file did not open as a HAR, 2 usage error, 3 `--explain` matched no endpoint.
import { readFileSync, statSync } from "node:fs";
import { checkSize } from "../../src/engine/har/readCapture.ts";
import { analyze as analyzeCapture } from "../../src/engine/analyze.ts";
import { endpointRows, explain, type EndpointRow } from "../../src/engine/endpoints/report.ts";
import { endpointSchemas } from "../../src/engine/schema/endpointSchemas.ts";
import { schemaCounts, schemaLines } from "../../src/engine/schema/schemaReport.ts";
import type { EntryId } from "../../src/engine/model/ids.ts";
import {
  policy,
  type DiagnosticGroup,
  type ReadErrorKind,
  type SessionSummary,
} from "../../src/engine/index.ts";
import { fatal, type Detail, type Diagnostic } from "../../src/engine/model/diagnostic.ts";

type Result =
  | { ok: true; summary: SessionSummary; endpoints: EndpointRow[]; excluded: readonly EntryId[] }
  | { ok: false; error: ReadErrorKind; diagnostic: Diagnostic };

const USAGE =
  'usage: npm run analyze -- <file.har> [--summary] [--explain "<METHOD> <path or template>"]\n';

function usage(): never {
  process.stderr.write(USAGE);
  process.exit(2);
}

/** JSON with object keys sorted at every level, so output is stable and diffable. */
function stableJson(value: unknown): string {
  const sort = (v: unknown): unknown => {
    if (Array.isArray(v)) return v.map(sort);
    if (typeof v !== "object" || v === null) return v;
    const out: Record<string, unknown> = {};
    for (const k of Object.keys(v).sort()) out[k] = sort((v as Record<string, unknown>)[k]);
    return out;
  };
  return `${JSON.stringify(sort(value), null, 2)}\n`;
}

const LABEL_WIDTH = "diagnostic".length + 2;
const row = (label: string, value: string) => `${label.padEnd(LABEL_WIDTH)}${value}\n`;

function where(d: { readonly field?: string; readonly detail?: Detail }): string {
  const detail = Object.entries(d.detail ?? {}).map(([k, v]) => `${k}=${v}`);
  return [d.field ?? "", ...detail].filter((s) => s !== "").join(" ");
}

function group(g: DiagnosticGroup): string {
  const more = g.count > g.entryIds.length && g.entryIds.length > 0 ? ", …" : "";
  const ids = g.entryIds.length > 0 ? ` (find ${g.entryIds.join(", ")}${more})` : "";
  return `  ${g.severity} ${g.code} ${where(g)} ×${g.count}${ids}`.replace(/ {2,}×/, " ×");
}

function table(result: Result): string {
  if (!result.ok) {
    const d = result.diagnostic;
    return row("result", result.error) + row("diagnostic", `${d.code} ${where(d)}`.trim());
  }
  const s = result.summary;
  const head =
    row("result", "ok") +
    row("entries", String(s.entries)) +
    row("kept", String(s.kept)) +
    row("skipped", String(s.skipped));
  const rows = result.endpoints.map(
    (e) =>
      `  ${e.id} ${e.method} ${e.template} ${e.origin} ×${e.count} ${e.statuses} ${e.trafficClass}\n` +
      `    schemas ${schemas.get(e.id) ?? "0 groups"}\n`,
  );
  return (
    head +
    s.diagnostics.map((g) => `${group(g)}\n`).join("") +
    row("endpoints", String(result.endpoints.length)) +
    rows.join("")
  );
}

function cannotRead(): never {
  process.stderr.write("analyze: cannot read the file (does it exist, and is it a file?)\n");
  process.exit(2);
}

let explanation: string[] | undefined;
/** Schema group counts per endpoint id, for the --summary table only (JSON output unchanged). */
const schemas = new Map<string, string>();

function analyze(file: string, query: string | undefined): Result {
  let size: number;
  try {
    const stat = statSync(file);
    if (!stat.isFile()) cannotRead();
    size = stat.size;
  } catch {
    cannotRead();
  }
  // Refused unread, as the worker does.
  if (checkSize(size, policy.limits) === "refuse") {
    const detail = { limit: policy.limits.fileRefuseBytes, actual: size };
    return { ok: false, error: "too-large", diagnostic: fatal("file-too-large", detail) };
  }
  let bytes: Buffer;
  try {
    bytes = readFileSync(file);
  } catch {
    cannotRead();
  }
  // Decode like the app's Blob.text(): UTF-8, byte-order mark removed, invalid bytes replaced.
  const opened = analyzeCapture(new TextDecoder("utf-8").decode(bytes), size);
  if (!opened.ok) return { ok: false, error: opened.error, diagnostic: opened.diagnostic };
  for (const c of opened.endpoints)
    schemas.set(c.id, schemaCounts(endpointSchemas(c, opened.store)));
  if (query !== undefined)
    explanation = explain(opened.endpoints, query, (c) =>
      schemaLines(endpointSchemas(c, opened.store)),
    );
  return {
    ok: true,
    summary: opened.summary,
    endpoints: endpointRows(opened.endpoints),
    excluded: opened.excluded,
  };
}

const args = process.argv.slice(2);
const summary = args.includes("--summary");
const at = args.indexOf("--explain");
const query = at < 0 ? undefined : args[at + 1];
if (at >= 0 && (query === undefined || summary)) usage();
const rest = args.filter((a, i) => a !== "--summary" && (at < 0 || (i !== at && i !== at + 1)));
const file = rest[0];
if (rest.length !== 1 || file === undefined || file.startsWith("--")) usage();

const result = analyze(file, query);
if (query === undefined || !result.ok) {
  process.stdout.write(summary ? table(result) : stableJson(result));
  process.exitCode = result.ok ? 0 : 1;
} else if (explanation === undefined) {
  process.stdout.write("explain: no endpoint matches that method and path or template\n");
  process.exitCode = 3;
} else {
  process.stdout.write(`${explanation.join("\n")}\n`);
}
