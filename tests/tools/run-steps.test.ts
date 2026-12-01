// Tests for tools/run-steps.mjs (ADR-0010): steps run in order through node + npm-cli.js with no
// shell, the first failure stops the run and is named, signal exits and spawn errors count as
// failures, and a missing or foreign npm_execpath is refused.
import { EventEmitter } from "node:events";
import { describe, expect, it } from "vitest";
import { npmCliPath, runSteps } from "../../tools/run-steps.mjs";

type Outcome = { code: number | null; signal?: string } | { error: string } | { throws: string };

const CLI = "C:\\Program Files\\nodejs\\node_modules\\npm\\bin\\npm-cli.js";

function fakeSpawn(outcomes: Record<string, Outcome>) {
  const calls: { command: string; args: string[]; shell: boolean }[] = [];
  const spawnFn = (command: string, args: string[], options: { shell: false }) => {
    calls.push({ command, args, shell: options.shell });
    const outcome = outcomes[args[2] ?? ""] ?? { code: 0 };
    if ("throws" in outcome) throw Object.assign(new Error("boom"), { code: outcome.throws });
    const child = new EventEmitter();
    setTimeout(() => {
      if ("error" in outcome)
        child.emit("error", Object.assign(new Error("x"), { code: outcome.error }));
      else child.emit("close", outcome.code, outcome.signal ?? null);
    }, 0);
    return child;
  };
  return { spawnFn, calls };
}

const run = (
  steps: string[],
  outcomes: Record<string, Outcome> = {},
  env = { npm_execpath: CLI },
) => {
  const { spawnFn, calls } = fakeSpawn(outcomes);
  const lines: string[] = [];
  const result = runSteps(steps, { env, spawnFn, node: "node.exe", log: (l) => lines.push(l) });
  return { result, calls, lines };
};

describe("npmCliPath", () => {
  it("accepts only npm's own CLI script", () => {
    expect(npmCliPath({ npm_execpath: CLI })).toBe(CLI);
    expect(npmCliPath({})).toBeNull();
    expect(npmCliPath({ npm_execpath: "C:\\pnpm\\bin\\pnpm.cjs" })).toBeNull();
  });
});

describe("runSteps", () => {
  it("runs every step in order as node + npm-cli.js without a shell", async () => {
    const r = run(["lint", "test"]);
    expect(await r.result).toBe(0);
    expect(r.calls).toEqual([
      { command: "node.exe", args: [CLI, "run", "lint"], shell: false },
      { command: "node.exe", args: [CLI, "run", "test"], shell: false },
    ]);
  });

  it("stops at the first failing step and names it", async () => {
    const r = run(["lint", "test", "graph:check"], { test: { code: 1 } });
    expect(await r.result).toBe(1);
    expect(r.calls.map((c) => c.args[2])).toEqual(["lint", "test"]);
    expect(r.lines.at(-1)).toContain('FAILED at "test" (exit code 1); 1 step(s) not run');
  });

  it("treats a signal exit, a spawn error and a throwing spawn as failures", async () => {
    expect(await run(["a"], { a: { code: null, signal: "SIGTERM" } }).result).toBe(1);
    expect(await run(["a"], { a: { error: "ENOENT" } }).result).toBe(1);
    const thrown = run(["a"], { a: { throws: "EACCES" } });
    expect(await thrown.result).toBe(1);
    expect(thrown.lines.at(-1)).toContain("could not start (EACCES)");
  });

  it("refuses to run without npm's CLI or without steps", async () => {
    const noNpm = run(["lint"], {}, {} as { npm_execpath: string });
    expect(await noNpm.result).toBe(2);
    expect(noNpm.calls).toEqual([]);
    expect(await run([]).result).toBe(2);
  });
});
