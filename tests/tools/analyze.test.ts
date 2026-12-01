// The CLI harness runs the engine in plain Node: no DOM, no bundler, no Vitest transform. These
// tests spawn the real `node` binary on tools/cli/analyze.ts.
import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const root = fileURLToPath(new URL("../../", import.meta.url));
const CLI = path.join(root, "tools", "cli", "analyze.ts");
const MINIMAL = path.join(root, "tests", "fixtures", "minimal.har");
const MALFORMED = path.join(root, "tests", "fixtures", "malformed-entries.har");
const CANARY = "CANARY-cli-body-1";
const SPEC = path.join(root, "tests", "fixtures", "spec-examples.har");
const MINIMAL_RESULT = {
  endpoints: [
    {
      count: 1,
      id: "ep-1",
      method: "GET",
      origin: "https://api.example.com:443",
      statuses: "200×1",
      template: "/users/1",
      trafficClass: "api",
    },
  ],
  excluded: [],
  ok: true,
  summary: { diagnostics: [], entries: 1, kept: 1, skipped: 0 },
};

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
    expect(run(MINIMAL, "--explain", "GET /users/1").status).toBe(0);
    const missing = run(path.join(root, "no-such-file.har"));
    expect(missing.status).toBe(2);
    expect(missing.stdout).toBe("");
  });

  it("lists endpoint candidates in the --summary table", () => {
    const r = run(SPEC, "--summary");
    expect(r.status).toBe(0);
    expect(r.stdout).toContain("endpoints   8\n");
    expect(r.stdout).toContain(
      "  ep-4 GET /products/{id} https://paths.example.com:443 ×3 200×3 api\n",
    );
  });

  it("adds schema counts to the --summary table and node support to --explain (C6.4)", () => {
    expect(run(SPEC, "--summary").stdout).toContain(
      "  ep-6 GET /people/{id} https://schemas.example.com:443 ×2 200×2 api\n    schemas 1 group: 1 inferred, 0 unavailable\n",
    );
    const lines = run(SPEC, "--explain", "GET /people/{id}").stdout.split("\n");
    const at = lines.findIndex((l) => l.startsWith("  schema "));
    expect(lines.slice(at, at + 5)).toEqual([
      "  schema    response 200 application/json: inferred, 2 bodies, 2 parsed of 2 sampled of 2 observed",
      "    $  object  F6-type 2 of 2 (Inferred from multiple samples)",
      "    $.active  boolean  F6-type 1 of 1 (Uncertain); present 1 of 2",
      "    $.id  integer  F6-type 2 of 2 (Inferred from multiple samples); present 2 of 2, required",
      "    $.name  string  F6-type 2 of 2 (Inferred from multiple samples); present 2 of 2, required",
    ]);
  });

  it("explains the rules and find numbers behind a template or an original path", () => {
    const r = run(SPEC, "--explain", "GET /products/{id}");
    expect(r.status).toBe(0);
    expect(r.stdout.split("\n").slice(0, 3)).toEqual([
      "ep-4  GET /products/{id}  https://paths.example.com:443",
      "  origin    observed in 3 entries (Observed multiple times)",
      "  template  inferred by F2-template, 3 of 3 (Inferred from multiple samples), rules N2, N3",
    ]);
    expect(r.stdout).toContain("  entries   find ");
    const byPath = run(SPEC, "--explain", "GET /products/2025/special");
    expect(byPath.stdout).toContain(
      "2025  literal, short-integer, possibly dynamic (N3 needs 2 distinct values)",
    );
    expect(run(SPEC, "--explain", "POST /products/{id}").status).toBe(3);
    expect(run(SPEC, "--explain").status).toBe(2);
    expect(run(SPEC, "--explain", "GET /x", "--summary").status).toBe(2);
  });

  it("withholds opaque path segments and never prints query values", () => {
    const token = "Ab1".repeat(12);
    const hex = "507f1f77bcf86cd799439011";
    const file = tempFile(
      JSON.stringify({
        log: {
          version: "1.2",
          entries: [
            {
              request: { method: "GET", url: `https://a.test/reset/${token}?q=${CANARY}` },
              response: { status: 200 },
            },
            {
              request: { method: "GET", url: `https://a.test/doc/${hex}` },
              response: { status: 200 },
            },
          ],
        },
      }),
    );
    const out =
      run(file).stdout +
      run(file, "--summary").stdout +
      run(file, "--explain", `GET /reset/${token}`).stdout;
    expect(out).toContain("/reset/REDACTED-");
    expect(out).toContain("/doc/REDACTED-");
    for (const secret of [token, hex, CANARY]) expect(out).not.toContain(secret);
  });

  it("imports only the engine and Node built-ins", () => {
    const source = readFileSync(CLI, "utf8");
    const specifiers = [...source.matchAll(/^import\s[^;]*?from\s+"([^"]+)"/gms)].map((m) => m[1]);
    expect(specifiers.length).toBeGreaterThan(0);
    for (const s of specifiers) expect(s, s).toMatch(/^(node:|\.\.\/\.\.\/src\/engine\/)/);
  });
});

describe("analyze --out (C7.5)", () => {
  const golden = (fixture: string, name: string) =>
    readFileSync(path.join(root, "tests", "golden", "out", fixture, name), "utf8");

  it("writes the default export bundle, byte for byte the golden files", () => {
    const out = path.join(mkdtempSync(path.join(tmpdir(), "aa-out-")), "exports");
    const r = run(SPEC, "--out", out);
    expect(r.status).toBe(0);
    const names = readdirSync(out).sort();
    expect(names).toEqual(
      readdirSync(path.join(root, "tests", "golden", "out", "spec-examples")).sort(),
    );
    for (const name of names)
      expect(readFileSync(path.join(out, name), "utf8")).toBe(golden("spec-examples", name));
    expect(r.stdout).toContain("wrote api.example.com.openapi.json");
    expect(r.stdout).toMatch(/endpoints\s+\d+/);
  });

  it("never overwrites: an existing file stops the export before anything is written", () => {
    const out = mkdtempSync(path.join(tmpdir(), "aa-out-"));
    writeFileSync(path.join(out, "api.example.com.md"), "mine\n");
    const r = run(MINIMAL, "--out", out);
    expect(r.status).toBe(4);
    expect(r.stderr).toContain("api.example.com.md already exists");
    expect(readdirSync(out)).toEqual(["api.example.com.md"]);
    expect(readFileSync(path.join(out, "api.example.com.md"), "utf8")).toBe("mine\n");
  });

  it("needs a folder and cannot be combined with --explain", () => {
    expect(run(MINIMAL, "--out").status).toBe(2);
    expect(run(MINIMAL, "--out", "x", "--explain", "GET /users/1").status).toBe(2);
  });

  it("writes nothing for a file that does not open as a HAR", () => {
    const out = path.join(mkdtempSync(path.join(tmpdir(), "aa-out-")), "exports");
    expect(run(MALFORMED, "--out", out).status).toBe(0);
    const bad = tempFile("not json");
    const r = run(bad, "--out", out + "-bad");
    expect(r.status).toBe(1);
    expect(existsSync(out + "-bad")).toBe(false);
  });
});
