// The CLI harness runs the engine in plain Node: no DOM, no bundler, no Vitest transform. These
// tests spawn the real `node` binary on tools/cli/analyze.ts.
import { execFileSync, spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const root = fileURLToPath(new URL("../../", import.meta.url));
const CLI = path.join(root, "tools", "cli", "analyze.ts");
const MINIMAL = path.join(root, "tests", "fixtures", "minimal.har");
const MALFORMED = path.join(root, "tests", "fixtures", "malformed-entries.har");
const CANARY = "CANARY-cli-body-1";
const MINIMAL_RESULT = { ok: true, summary: { diagnostics: [], entries: 1, kept: 1, skipped: 0 } };

const run = (...args: string[]) =>
  spawnSync(process.execPath, [CLI, ...args], { cwd: root, encoding: "utf8" });

function tempFile(text: string): string {
  const file = path.join(mkdtempSync(path.join(tmpdir(), "aa-cli-")), "input.har");
  writeFileSync(file, text);
  return file;
}

describe("engine in plain Node", () => {
  it("imports and runs the engine entry point with no DOM", () => {
    const out = execFileSync(
      process.execPath,
      [
        "--input-type=module",
        "-e",
        `import { openCapture } from "./src/engine/index.ts";
         const r = openCapture('{"log":{"version":"1.2","entries":[1,2]}}', 40);
         console.log(typeof globalThis.document, typeof globalThis.window,
           JSON.stringify([r.ok, r.ok && r.summary.entries, r.ok && r.summary.skipped]));`,
      ],
      { cwd: root, encoding: "utf8" },
    );
    expect(out.trim()).toBe("undefined undefined [true,2,2]");
  });
});

describe("npm run analyze", () => {
  it("prints the session summary as stable, key-sorted JSON", () => {
    const r = run(MINIMAL);
    expect(r.status).toBe(0);
    expect(r.stdout).toBe(`${JSON.stringify(MINIMAL_RESULT, null, 2)}\n`);
    expect(run(MINIMAL).stdout).toBe(r.stdout);
  });

  it("prints the summary as a table with --summary, diagnostics grouped with find numbers", () => {
    const r = run(MALFORMED, "--summary");
    expect(r.status).toBe(0);
    expect(r.stdout.split("\n").slice(0, 6)).toEqual([
      "result      ok",
      "entries     12",
      "kept        2",
      "skipped     10",
      "  skipped entry-not-object entry ×3 (find 2, 3, 4)",
      "  skipped missing-method request.method ×2 (find 7, 8)",
    ]);
  });

  it("reports invalid input with exit 1 and never prints capture content", () => {
    const r = run(tempFile(`{"note": "${CANARY}"`));
    expect(r.status).toBe(1);
    expect(JSON.parse(r.stdout)).toEqual({
      ok: false,
      error: "probably-truncated",
      diagnostic: { code: "probably-truncated", severity: "fatal" },
    });
    expect(r.stdout + r.stderr).not.toContain(CANARY);
    const s = run(tempFile(`{"note": "${CANARY}"}`), "--summary");
    expect([s.status, s.stdout]).toEqual([
      1,
      "result      not-a-har\ndiagnostic  missing-log log\n",
    ]);
    const bad = run(tempFile(`{\n "a": ${CANARY}\n}`), "--summary");
    expect(bad.stdout).toBe("result      not-json\ndiagnostic  not-json line=2 column=7\n");
    expect(bad.stdout).not.toContain(CANARY);
  });

  it("reads a file with a UTF-8 byte-order mark as the app does (Blob.text strips it)", () => {
    const file = path.join(mkdtempSync(path.join(tmpdir(), "aa-cli-")), "bom.har");
    writeFileSync(file, Buffer.concat([Buffer.from([0xef, 0xbb, 0xbf]), readFileSync(MINIMAL)]));
    const r = run(file);
    expect([r.status, JSON.parse(r.stdout)]).toEqual([0, MINIMAL_RESULT]);
  });

  it("reports a directory or unreadable path as a usage error, without a stack trace", () => {
    const r = run(path.join(root, "tests", "fixtures"));
    expect(r.status).toBe(2);
    expect(r.stderr).not.toMatch(/\n\s+at /);
  });

  it("reports usage errors with exit 2", () => {
    expect(run().status).toBe(2);
    expect(run("--summary").status).toBe(2);
    expect(run(MINIMAL, "--bogus").status).toBe(2);
    const missing = run(path.join(root, "no-such-file.har"));
    expect(missing.status).toBe(2);
    expect(missing.stdout).toBe("");
  });

  it("imports only the engine and Node built-ins", () => {
    const source = readFileSync(CLI, "utf8");
    const specifiers = [...source.matchAll(/^import\s[^;]*?from\s+"([^"]+)"/gms)].map((m) => m[1]);
    expect(specifiers.length).toBeGreaterThan(0);
    for (const s of specifiers) expect(s, s).toMatch(/^(node:|\.\.\/\.\.\/src\/engine\/)/);
  });
});
