// `npm run analyze -- <file.har> [--summary] [--explain "<METHOD> <path or template>"]
// [--out <folder>]`: runs the engine on a capture in plain Node (no DOM, no bundler; Node's
// built-in type stripping). It calls
// analyze (openCapture, the function the worker calls, then endpoint grouping) and prints the
// value-free SessionSummary (or the read error) and endpoint rows: counts, codes, field names,
// find numbers, and templates with opaque segments withheld (report.ts), never query strings,
// headers or bodies (hard constraint 4). The table adds schema group counts per endpoint (C6.4);
// `--explain` prints the rules and find numbers behind the matching candidates and each schema
// node's support (schemaReport.ts). `--out <folder>` writes the default export bundle (every
// origin, OpenAPI JSON, OpenAPI YAML and Markdown, no observed values, no hidden classes), the
// same files the app and the goldens produce (C7.5); it creates the folder, never overwrites a
// file (nothing is written
// if any name exists) and prints the file names and the value-free report counts. Imports only
// the engine and Node built-ins. Exit codes: 0 opened, 1 the file did not open as a HAR, 2
// usage error, 3 `--explain` matched no endpoint, 4 an export file already exists.
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import path from "node:path";
import { exportBundle } from "../../src/engine/export/bundle.ts";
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
  'usage: npm run analyze -- <file.har> [--summary] [--explain "<METHOD> <path or template>"] [--out <folder>]\n';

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
/** The opened capture, kept for --out. */
let opened: Extract<ReturnType<typeof analyzeCapture>, { ok: true }> | undefined;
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
  const capture = analyzeCapture(new TextDecoder("utf-8").decode(bytes), size);
  if (!capture.ok) return { ok: false, error: capture.error, diagnostic: capture.diagnostic };
  opened = capture;
  for (const c of capture.endpoints)
    schemas.set(c.id, schemaCounts(endpointSchemas(c, capture.store)));
  if (query !== undefined)
    explanation = explain(capture.endpoints, query, (c) =>
      schemaLines(endpointSchemas(c, capture.store)),
    );
  return {
    ok: true,
    summary: capture.summary,
    endpoints: endpointRows(capture.endpoints),
    excluded: capture.excluded,
  };
}

/** Writes the default bundle into `folder`; refuses before writing if any file exists. */
function writeBundle(file: string, folder: string): void {
  if (opened === undefined) return;
  const bundle = exportBundle(
    { ...opened, sourceName: path.basename(file) },
    { formats: ["openapi-json", "openapi-yaml", "markdown"] },
  );
  const taken = bundle.files.find((f) => existsSync(path.join(folder, f.name)));
  if (taken !== undefined) {
    process.stderr.write(
      `analyze: ${taken.name} already exists in the output folder; nothing was written\n`,
    );
    process.exit(4);
  }
  mkdirSync(folder, { recursive: true });
  for (const f of bundle.files) {
    writeFileSync(path.join(folder, f.name), f.text, { flag: "wx" });
    process.stdout.write(`wrote ${f.name}\n`);
  }
  const r = bundle.report;
  process.stdout.write(row("endpoints", String(r.endpoints)));
  for (const o of r.omitted) process.stdout.write(row("omitted", `${o.what} ${o.count}`));
  for (const x of r.redacted)
    process.stdout.write(row("redacted", `${x.location} ${x.rule} ${x.count}`));
  for (const x of r.sampled)
    process.stdout.write(row("sampled", `${x.endpointId} ${x.used} of ${x.observed}`));
}

const args = process.argv.slice(2);
const summary = args.includes("--summary");
const at = args.indexOf("--explain");
const query = at < 0 ? undefined : args[at + 1];
if (at >= 0 && (query === undefined || summary)) usage();
const outAt = args.indexOf("--out");
const outDir = outAt < 0 ? undefined : args[outAt + 1];
if (outAt >= 0 && (outDir === undefined || outDir.startsWith("--") || at >= 0 || summary)) usage();
const flagged = new Set([
  ...(at >= 0 ? [at, at + 1] : []),
  ...(outAt >= 0 ? [outAt, outAt + 1] : []),
]);
const rest = args.filter((a, i) => a !== "--summary" && !flagged.has(i));
const file = rest[0];
if (rest.length !== 1 || file === undefined || file.startsWith("--")) usage();

const result = analyze(file, query);
if (outDir !== undefined) {
  if (result.ok) writeBundle(file, outDir);
  else process.stdout.write(stableJson(result));
  process.exitCode = result.ok ? 0 : 1;
} else if (query === undefined || !result.ok) {
  process.stdout.write(summary ? table(result) : stableJson(result));
  process.exitCode = result.ok ? 0 : 1;
} else if (explanation === undefined) {
  process.stdout.write("explain: no endpoint matches that method and path or template\n");
  process.exitCode = 3;
} else {
  process.stdout.write(`${explanation.join("\n")}\n`);
}
