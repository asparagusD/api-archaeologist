// Runs `npm run <step>` for each step in order, stopping at the first failure (ADR-0010).
// npm is started as `node <npm-cli.js>` with no shell, so no batch file (npm.cmd) is spawned;
// npm itself still runs each script line through the platform shell (cmd.exe on Windows).
// Usage (through npm, so npm_execpath is set): node tools/run-steps.mjs lint typecheck test
import { spawn } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

/**
 * @typedef {{ on(event: "error", cb: (err: Error & { code?: string }) => void): unknown;
 *   on(event: "close", cb: (code: number | null, signal: string | null) => void): unknown }} Child
 * @typedef {(command: string, args: string[], options: { stdio: "inherit"; shell: false }) => Child} SpawnFn
 * @typedef {{ env?: Record<string, string | undefined>; spawnFn?: SpawnFn; node?: string;
 *   log?: (line: string) => void }} Options
 */

/**
 * The npm CLI script npm was started with, or null when not run through npm.
 * @param {Record<string, string | undefined>} env
 * @returns {string | null}
 */
export function npmCliPath(env) {
  const p = env["npm_execpath"];
  if (typeof p !== "string" || !/^npm-cli\.[cm]?js$/.test(path.basename(p))) return null;
  return p;
}

/**
 * @param {SpawnFn} spawnFn
 * @param {string} node
 * @param {string} cli
 * @param {string} step
 * @returns {Promise<string | null>} null on success, otherwise why the step failed
 */
function runOne(spawnFn, node, cli, step) {
  return new Promise((resolve) => {
    let settled = false;
    /** @param {string | null} r */
    const finish = (r) => {
      if (!settled) {
        settled = true;
        resolve(r);
      }
    };
    /** @param {unknown} e */
    const startError = (e) =>
      `could not start (${e instanceof Error ? (/** @type {{ code?: string }} */ (e).code ?? e.name) : "unknown"})`;
    try {
      const child = spawnFn(node, [cli, "run", step], { stdio: "inherit", shell: false });
      child.on("error", (e) => finish(startError(e)));
      child.on("close", (code, signal) => {
        if (signal !== null) finish(`killed by ${signal}`);
        else if (code !== 0) finish(`exit code ${String(code)}`);
        else finish(null);
      });
    } catch (e) {
      finish(startError(e));
    }
  });
}

/**
 * Runs each step in order; resolves 0 when all pass, 1 at the first failure, 2 on misuse.
 * @param {string[]} steps
 * @param {Options} [options]
 * @returns {Promise<number>}
 */
export async function runSteps(steps, options = {}) {
  const {
    env = process.env,
    spawnFn = /** @type {SpawnFn} */ (/** @type {unknown} */ (spawn)),
    node = process.execPath,
    log = (line) => void process.stderr.write(`${line}\n`),
  } = options;
  if (steps.length === 0) {
    log("run-steps: no steps given");
    return 2;
  }
  const cli = npmCliPath(env);
  if (cli === null) {
    log("run-steps: npm_execpath is not npm's npm-cli.js; start this through `npm run <script>`");
    return 2;
  }
  for (const [i, step] of steps.entries()) {
    log(`\n> [${i + 1}/${steps.length}] npm run ${step}`);
    const failure = await runOne(spawnFn, node, cli, step);
    if (failure !== null) {
      log(`run-steps: FAILED at "${step}" (${failure}); ${steps.length - i - 1} step(s) not run`);
      return 1;
    }
  }
  log(`run-steps: all ${steps.length} steps passed`);
  return 0;
}

const invokedPath = process.argv[1];
if (invokedPath !== undefined && path.resolve(invokedPath) === fileURLToPath(import.meta.url)) {
  process.exitCode = await runSteps(process.argv.slice(2));
}
