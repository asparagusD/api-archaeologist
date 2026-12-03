// Dependency audit gate (THREAT_MODEL T12, ADR-0010, C11.3): runs `npm audit --json` and fails on
// any advisory, of any severity, except an exception that names its advisory, the only packages
// allowed to depend on the vulnerable one, and an expiry date. After the date the exception stops
// counting and the audit fails again. Run in CI (`npm run audit`); it needs the registry, so it is
// not part of the offline `npm run verify`.
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { npmCliPath } from "../run-steps.mjs";

export interface AuditException {
  /** The advisory URL as npm audit reports it. */
  readonly advisory: string;
  readonly pkg: string;
  /** Lockfile paths of every package allowed to depend on `pkg`; any other dependent fails. */
  readonly dependents: readonly string[];
  /** Last day (UTC, YYYY-MM-DD) on which the exception counts. */
  readonly until: string;
  readonly reason: string;
}

export const EXCEPTIONS: readonly AuditException[] = [
  {
    advisory: "https://github.com/advisories/GHSA-ghv9-86vm-4v8m",
    pkg: "cross-spawn",
    dependents: ["node_modules/eslint"],
    until: "2026-12-31",
    reason:
      "ADR-0010, ADR-0044: dev only under eslint, fixed args; 7.1.2 allowed from 2026-12-13, upgrade after diff review",
  },
];

interface Via {
  readonly url?: string;
}
interface Vulnerability {
  readonly name: string;
  readonly severity: string;
  readonly via: readonly (Via | string)[];
}
export interface AuditReport {
  readonly vulnerabilities?: Record<string, Vulnerability>;
}
interface LockPackage {
  readonly dependencies?: Record<string, string>;
  readonly devDependencies?: Record<string, string>;
  readonly optionalDependencies?: Record<string, string>;
  readonly peerDependencies?: Record<string, string>;
}
export interface Lockfile {
  readonly packages: Record<string, LockPackage>;
}

/** Lockfile paths of every installed package that declares `pkg` as a dependency of any kind. */
export function dependentsOf(lock: Lockfile, pkg: string): string[] {
  return Object.entries(lock.packages)
    .filter(([, p]) =>
      [p.dependencies, p.devDependencies, p.optionalDependencies, p.peerDependencies].some(
        (deps) => deps !== undefined && Object.hasOwn(deps, pkg),
      ),
    )
    .map(([path]) => (path === "" ? "(root)" : path))
    .sort();
}

/** One line per advisory that no live exception covers; empty when the audit passes. */
export function auditFailures(
  report: AuditReport,
  lock: Lockfile,
  today: string,
  exceptions: readonly AuditException[] = EXCEPTIONS,
): string[] {
  const failures: string[] = [];
  for (const v of Object.values(report.vulnerabilities ?? {})) {
    for (const via of v.via) {
      if (typeof via === "string") continue; // reported again under the package it names
      const url = via.url ?? "(no advisory url)";
      const e = exceptions.find((x) => x.advisory === url && x.pkg === v.name);
      const dependents = dependentsOf(lock, v.name);
      const covered =
        e !== undefined && today <= e.until && dependents.every((d) => e.dependents.includes(d));
      if (!covered) {
        const why =
          e === undefined
            ? "no exception"
            : today > e.until
              ? `exception expired ${e.until}`
              : `new dependents: ${dependents.filter((d) => !e.dependents.includes(d)).join(", ")}`;
        failures.push(`${v.name} (${v.severity}) ${url}: ${why}`);
      }
    }
  }
  return failures;
}

function runAudit(): AuditReport {
  const cli = npmCliPath(process.env);
  if (cli === null) throw new Error("audit: run through npm (npm run audit)");
  try {
    // npm started as `node npm-cli.js`, no shell (as tools/run-steps.mjs does, ADR-0010).
    return JSON.parse(
      execFileSync(process.execPath, [cli, "audit", "--json"], { encoding: "utf8" }),
    ) as AuditReport;
  } catch (error) {
    // npm audit exits 1 when it finds anything; its JSON report is still on stdout.
    const stdout = (error as { stdout?: string }).stdout;
    if (typeof stdout !== "string" || stdout === "") throw error;
    return JSON.parse(stdout) as AuditReport;
  }
}

if (process.argv[1] !== undefined && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const lock = JSON.parse(readFileSync("package-lock.json", "utf8")) as Lockfile;
  const today = new Date().toISOString().slice(0, 10);
  const failures = auditFailures(runAudit(), lock, today);
  for (const e of EXCEPTIONS.filter((x) => today <= x.until)) {
    process.stdout.write(`audit: exception ${e.pkg} until ${e.until} (${e.reason})\n`);
  }
  if (failures.length > 0) {
    for (const f of failures) process.stderr.write(`audit: ${f}\n`);
    process.exit(1);
  }
  process.stdout.write("audit: no advisory outside a live exception\n");
}
