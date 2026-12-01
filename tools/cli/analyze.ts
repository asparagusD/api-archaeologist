// `npm run analyze -- <file.har> [--summary]`: runs the engine on a capture in plain Node (no DOM,
// no bundler; Node's built-in type stripping). Prints only engine results, which today are counts
// and fixed codes; capture content is never printed (hard constraint 4). Imports only the engine
// and Node built-ins. Exit codes: 0 result ok, 1 engine reported invalid input, 2 usage error.
import { readFileSync, statSync } from "node:fs";
import { countEntries, type CountResult } from "../../src/engine/index.ts";
import { policy } from "../../src/engine/policy.ts";

type Result = CountResult | { ok: false; error: "too-large" };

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

const LABELS = ["result", "entries"] as const;
/** One label column width for every result, so summaries of different files line up. */
const LABEL_WIDTH = Math.max(...LABELS.map((l) => l.length)) + 2;

function table(result: Result): string {
  const rows: [(typeof LABELS)[number], string][] = result.ok
    ? [
        ["result", "ok"],
        ["entries", String(result.entries)],
      ]
    : [["result", result.error]];
  return rows.map(([k, v]) => `${k.padEnd(LABEL_WIDTH)}${v}\n`).join("");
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
  if (size > policy.limits.fileRefuseBytes) return { ok: false, error: "too-large" };
  let bytes: Buffer;
  try {
    bytes = readFileSync(file);
  } catch {
    cannotRead();
  }
  // Decode like the app's Blob.text(): UTF-8, byte-order mark removed, invalid bytes replaced.
  return countEntries(new TextDecoder("utf-8").decode(bytes));
}

const args = process.argv.slice(2);
const summary = args.includes("--summary");
const rest = args.filter((a) => a !== "--summary");
const file = rest[0];
if (rest.length !== 1 || file === undefined || file.startsWith("--")) usage();

const result = analyze(file);
process.stdout.write(summary ? table(result) : stableJson(result));
process.exitCode = result.ok ? 0 : 1;
