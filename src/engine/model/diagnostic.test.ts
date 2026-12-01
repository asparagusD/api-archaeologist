import { describe, expect, it } from "vitest";
import {
  DIAGNOSTIC_CODES,
  fatal,
  info,
  severityOf,
  skipped,
  warning,
  type Severity,
} from "./diagnostic.ts";
import { entryIdFromPosition } from "./ids.ts";

const SEVERITIES: Severity[] = ["fatal", "skipped", "warning", "info"];

describe("diagnostics", () => {
  it("gives every code exactly one severity (DATA_MODEL Diagnostics table)", () => {
    const all = SEVERITIES.flatMap((s) => DIAGNOSTIC_CODES[s]);
    expect(new Set(all).size).toBe(all.length);
    for (const s of SEVERITIES) {
      for (const code of DIAGNOSTIC_CODES[s]) expect(severityOf(code)).toBe(s);
    }
    expect(Object.isFrozen(DIAGNOSTIC_CODES)).toBe(true);
    for (const s of SEVERITIES) expect(Object.isFrozen(DIAGNOSTIC_CODES[s])).toBe(true);
  });

  it("builds value-free diagnostics with only the fields given", () => {
    const id = entryIdFromPosition(6);
    expect(fatal("not-json", { line: 3, column: 9 })).toEqual({
      code: "not-json",
      severity: "fatal",
      detail: { line: 3, column: 9 },
    });
    expect(fatal("missing-log")).toEqual({ code: "missing-log", severity: "fatal" });
    expect(skipped("missing-url", id, "request.url")).toEqual({
      code: "missing-url",
      severity: "skipped",
      entryId: 7,
      field: "request.url",
    });
    expect(warning("body-too-large", { entryId: id, detail: { limit: 10, actual: 11 } })).toEqual({
      code: "body-too-large",
      severity: "warning",
      entryId: 7,
      detail: { limit: 10, actual: 11 },
    });
    expect(info("version-not-1.2", { field: "log.version" })).toEqual({
      code: "version-not-1.2",
      severity: "info",
      field: "log.version",
    });
  });

  it("only accepts a code with the constructor's severity", () => {
    // @ts-expect-error: missing-url is a skipped code, not a fatal one
    const wrong = fatal("missing-url");
    // @ts-expect-error: a skipped entry must name its find number
    const noEntry = skipped("missing-url");
    expect([wrong.code, noEntry.code]).toEqual(["missing-url", "missing-url"]);
  });
});
