// Tests for the dependency audit gate (THREAT_MODEL T12, ADR-0010): any advisory fails unless a
// live exception names it, and an exception stops counting after its date or when a package it
// does not list starts depending on the vulnerable one.
import { describe, expect, it } from "vitest";
import {
  type AuditException,
  type AuditReport,
  type Lockfile,
  EXCEPTIONS,
  auditFailures,
  dependentsOf,
} from "../../tools/audit/audit.ts";

const URL_A = "https://github.com/advisories/GHSA-aaaa-aaaa-aaaa";
const EXC: AuditException[] = [
  {
    advisory: URL_A,
    pkg: "spawnlib",
    dependents: ["node_modules/linter"],
    until: "2026-12-13",
    reason: "test",
  },
];
const report = (url = URL_A, name = "spawnlib"): AuditReport => ({
  vulnerabilities: { [name]: { name, severity: "critical", via: [{ url }] } },
});
const lock = (...dependents: string[]): Lockfile => ({
  packages: Object.fromEntries<Lockfile["packages"][string]>([
    ["", { devDependencies: { linter: "1.0.0" } }],
    ...dependents.map((d): [string, Lockfile["packages"][string]] => [
      d,
      { dependencies: { spawnlib: "^7.0.0" } },
    ]),
    ["node_modules/spawnlib", {}],
  ]),
});

describe("dependentsOf", () => {
  it("finds every lockfile package declaring the dependency in any section", () => {
    const l: Lockfile = {
      packages: {
        "": { devDependencies: { x: "1" } },
        "node_modules/a": { optionalDependencies: { x: "1" } },
        "node_modules/b": { peerDependencies: { x: "1" } },
        "node_modules/c": { dependencies: { y: "1" } },
      },
    };
    expect(dependentsOf(l, "x")).toEqual(["(root)", "node_modules/a", "node_modules/b"]);
  });
});

describe("auditFailures", () => {
  it("passes a clean report", () => {
    expect(auditFailures({ vulnerabilities: {} }, lock(), "2026-12-03", EXC)).toEqual([]);
    expect(auditFailures({}, lock(), "2026-12-03", EXC)).toEqual([]);
  });

  it("passes an advisory covered by a live exception, through its last day", () => {
    expect(auditFailures(report(), lock("node_modules/linter"), "2026-12-13", EXC)).toEqual([]);
  });

  it("fails after the exception's date", () => {
    expect(auditFailures(report(), lock("node_modules/linter"), "2026-12-14", EXC)).toEqual([
      `spawnlib (critical) ${URL_A}: exception expired 2026-12-13`,
    ]);
  });

  it("fails when a new package depends on the vulnerable one", () => {
    const failures = auditFailures(
      report(),
      lock("node_modules/linter", "node_modules/other"),
      "2026-12-03",
      EXC,
    );
    expect(failures).toEqual([`spawnlib (critical) ${URL_A}: new dependents: node_modules/other`]);
  });

  it("fails another advisory on the same package, and any advisory without an exception", () => {
    const other = "https://github.com/advisories/GHSA-bbbb-bbbb-bbbb";
    expect(
      auditFailures(report(other), lock("node_modules/linter"), "2026-12-03", EXC),
    ).toHaveLength(1);
    expect(auditFailures(report(URL_A, "elsewhere"), lock(), "2026-12-03", EXC)).toHaveLength(1);
  });

  it("skips string vias, which npm reports again under the package they name", () => {
    const r: AuditReport = {
      vulnerabilities: { parent: { name: "parent", severity: "high", via: ["spawnlib"] } },
    };
    expect(auditFailures(r, lock(), "2026-12-03", EXC)).toEqual([]);
  });
});

describe("the shipped exceptions (ADR-0010, ADR-0044)", () => {
  it("each names its ADR, a real end date and the lockfile paths it allows", () => {
    for (const e of EXCEPTIONS) {
      expect(e.reason).toMatch(/^ADR-\d{4}/);
      expect(e.until).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(new Date(`${e.until}T00:00:00Z`).toISOString().slice(0, 10)).toBe(e.until);
      expect(e.dependents.length).toBeGreaterThan(0);
    }
  });

  it("keeps the cross-spawn exception to eslint, until 2026-12-31 (ADR-0044)", () => {
    const e = EXCEPTIONS.find((x) => x.pkg === "cross-spawn");
    expect(e?.dependents).toEqual(["node_modules/eslint"]);
    expect(e?.until).toBe("2026-12-31");
    expect(e?.reason).toMatch(/upgrade after diff review/);
  });
});
