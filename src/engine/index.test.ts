import { describe, expect, it } from "vitest";
import { entries, har } from "../../tools/fixtures/harBuilder.ts";
import { countEntries } from "./index";

describe("countEntries", () => {
  it("counts the entries of a valid HAR", () => {
    expect(countEntries(entries(3).text())).toEqual({ ok: true, entries: 3 });
  });

  it("counts zero entries without error", () => {
    expect(countEntries(har().text())).toEqual({ ok: true, entries: 0 });
  });

  it("reports text that is not JSON", () => {
    expect(countEntries("{ not json")).toEqual({ ok: false, error: "not-json" });
    expect(countEntries("")).toEqual({ ok: false, error: "not-json" });
  });

  it("reports JSON without a log object", () => {
    expect(countEntries("[]")).toEqual({ ok: false, error: "no-log" });
    expect(countEntries("null")).toEqual({ ok: false, error: "no-log" });
    expect(countEntries('{"log": 7}')).toEqual({ ok: false, error: "no-log" });
  });

  it("reports a log without an entries array", () => {
    expect(countEntries('{"log": {}}')).toEqual({ ok: false, error: "no-entries" });
    expect(countEntries('{"log": {"entries": {"length": 2}}}')).toEqual({
      ok: false,
      error: "no-entries",
    });
  });

  it("reads only own properties, so prototype keys cannot stand in for log or entries", () => {
    expect(countEntries('{"__proto__": {"log": {"entries": [1]}}}')).toEqual({
      ok: false,
      error: "no-log",
    });
    expect(({} as Record<string, unknown>)["log"]).toBeUndefined();
  });

  it("never throws on hostile nesting", () => {
    const deep = "[".repeat(100_000) + "]".repeat(100_000);
    expect(() => countEntries(deep)).not.toThrow();
    expect(countEntries(deep).ok).toBe(false);
  });
});
