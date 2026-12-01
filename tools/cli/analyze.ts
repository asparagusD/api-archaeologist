// `npm run analyze -- <file.har> [--summary]`: runs the engine on a capture in plain Node (no DOM,
// no bundler; Node's built-in type stripping). It calls openCapture, the same engine function the
// worker calls, and prints the same value-free SessionSummary (or the read error) the app shows:
// counts, codes, field names and find numbers only, never capture content (hard constraint 4).
// Imports only the engine and Node built-ins. Exit codes: 0 opened, 1 the file did not open as a
// HAR, 2 usage error.
import { readFileSync, statSync } from "node:fs";
import { checkSize } from "../../src/engine/har/readCapture.ts";
import {
  openCapture,
  policy,
  type DiagnosticGroup,
  type ReadErrorKind,
  type SessionSummary,
} from "../../src/engine/index.ts";
import { fatal, type Detail, type Diagnostic } from "../../src/engine/model/diagnostic.ts";

type Result =
  | { ok: true; summary: SessionSummary }
  | { ok: false; error: ReadErrorKind; diagnostic: Diagnostic };

const USAGE = "usage: npm run analyze -- <file.har> [--summary]\n";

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
  return head + s.diagnostics.map((g) => `${group(g)}\n`).join("");
}

function cannotRead(): never {
  process.stderr.write("analyze: cannot read the file (does it exist, and is it a file?)\n");
  process.exit(2);
}

function analyze(file: string): Result {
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
  const opened = openCapture(new TextDecoder("utf-8").decode(bytes), size);
  return opened.ok
    ? { ok: true, summary: opened.summary }
    : { ok: false, error: opened.error, diagnostic: opened.diagnostic };
}

const args = process.argv.slice(2);
const summary = args.includes("--summary");
const rest = args.filter((a) => a !== "--summary");
const file = rest[0];
if (rest.length !== 1 || file === undefined || file.startsWith("--")) usage();

const result = analyze(file);
process.stdout.write(summary ? table(result) : stableJson(result));
process.exitCode = result.ok ? 0 : 1;
