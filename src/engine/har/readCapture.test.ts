import { afterEach, describe, expect, it, vi } from "vitest";
import { entries, har } from "../../../tools/fixtures/harBuilder.ts";
import { policy } from "../policy.ts";
import { checkSize, readCapture, type ReadResult } from "./readCapture.ts";

const CANARY = "CANARY-read-1";
const read = (text: string, limits = policy.limits) => readCapture(text, text.length, limits);

function failure(result: ReadResult) {
  if (result.ok) throw new Error("expected a failed read");
  return result;
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe("readCapture", () => {
  it("reads a valid HAR: entry source, version and creator, no diagnostics", () => {
    const r = read(entries(3).text());
    if (!r.ok) throw new Error("expected ok");
    expect(r.entries.count).toBe(3);
    expect(r.entries.at(0)).toMatchObject({ request: { method: "GET" } });
    expect(r.entries.at(3)).toBeUndefined();
    r.entries.release();
    expect([r.entries.count, r.entries.at(0)]).toEqual([3, undefined]);
    expect(r.header).toEqual({
      version: "1.2",
      creator: { name: "api-archaeologist-fixture-builder", version: "1" },
    });
    expect(r.diagnostics).toEqual([]);
  });

  it("reads log.browser when present (SPEC F1 metadata) and leaves it absent otherwise", () => {
    const r = read(entries(1).set("log.browser", { name: "Edge", version: "158.0" }).text());
    if (!r.ok) throw new Error("expected ok");
    expect(r.header.browser).toEqual({ name: "Edge", version: "158.0" });
    const plain = read(entries(1).text());
    expect(plain.ok && plain.header.browser).toBeUndefined();
  });

  it("accepts an empty entries array as a valid, empty capture", () => {
    const r = read(har().text());
    expect(r.ok && r.entries.count).toBe(0);
  });

  it("strips a byte-order mark before parsing", () => {
    const r = read(String.fromCharCode(0xfeff) + har().text());
    expect(r.ok).toBe(true);
  });

  it("notes a version other than 1.2 and keeps reading", () => {
    const r = read(har().set("log.version", "1.1").text());
    expect(r.ok && r.header.version).toBe("1.1");
    expect(r.diagnostics).toEqual([
      { code: "version-not-1.2", severity: "info", field: "log.version" },
    ]);
  });

  it("reports invalid JSON with the line and column of the first error", () => {
    const f = failure(read(`{\n  "log": {\n    "entries": [] x\n  }\n}`));
    expect(f.error).toBe("not-json");
    expect(f.diagnostic).toEqual({
      code: "not-json",
      severity: "fatal",
      detail: { line: 3, column: 19 },
    });
    expect(failure(read("   ")).error).toBe("not-json");
  });

  it("reports text that ends mid-structure as probably truncated", () => {
    const text = entries(2).text();
    for (const cut of [text.slice(0, text.length / 2), '{"log": {"entries": [', '{"a": "b']) {
      const f = failure(read(cut));
      expect(f.error, cut.slice(0, 20)).toBe("probably-truncated");
      expect(f.diagnostic.code).toBe("probably-truncated");
    }
  });

  it("reports a missing or wrong-typed log as not a HAR", () => {
    for (const text of ["{}", '{"log": []}', '{"log": null}', "[]", "5", "null", '"log"']) {
      const f = failure(read(text));
      expect([f.error, f.diagnostic.code, f.diagnostic.field], text).toEqual([
        "not-a-har",
        "missing-log",
        "log",
      ]);
    }
  });

  it("reports missing entries or entries that are not an array as not a HAR", () => {
    for (const text of [har().drop("log.entries").text(), '{"log": {"entries": {}}}']) {
      const f = failure(read(text));
      expect([f.error, f.diagnostic.code, f.diagnostic.field]).toEqual([
        "not-a-har",
        "missing-entries",
        "log.entries",
      ]);
    }
  });

  it("reads own properties only, so prototype keys never supply a log", () => {
    const f = failure(read('{"__proto__": {"log": {"entries": []}}}'));
    expect(f.diagnostic.code).toBe("missing-log");
  });

  it("refuses a file above the refusal size before parsing, naming the limit", () => {
    const limits = { ...policy.limits, fileRefuseBytes: 100, supportedFileBytes: 50 };
    const parse = vi.spyOn(JSON, "parse");
    const f = failure(readCapture("{ not even json", 101, limits));
    expect(f.error).toBe("too-large");
    expect(f.diagnostic).toEqual({
      code: "file-too-large",
      severity: "fatal",
      detail: { limit: 100, actual: 101 },
    });
    expect(parse).not.toHaveBeenCalled();
  });

  it("warns above the supported size and still reads", () => {
    const limits = { ...policy.limits, fileRefuseBytes: 1_000, supportedFileBytes: 10 };
    const r = readCapture(har().text(), 20, limits);
    expect(r.ok).toBe(true);
    expect(r.diagnostics).toEqual([
      { code: "file-above-supported", severity: "warning", detail: { limit: 10, actual: 20 } },
    ]);
    expect([checkSize(10, limits), checkSize(11, limits), checkSize(1_001, limits)]).toEqual([
      "ok",
      "warn",
      "refuse",
    ]);
  });

  it("refuses nesting deeper than the limit, ignoring brackets inside strings", () => {
    const limits = { ...policy.limits, maxHarDepth: 4 };
    const deep = `{"log": {"entries": [[{"x": 1}]]}}`;
    const f = failure(read(deep, limits));
    expect([f.error, f.diagnostic]).toEqual([
      "too-deep",
      { code: "har-too-deep", severity: "fatal", detail: { limit: 4 } },
    ]);
    const inStrings = `{"log": {"entries": [], "x": "[[[[{{{{\\"[[[["}}`;
    expect(read(inStrings, limits).ok).toBe(true);
    expect(failure(read("[".repeat(100_000))).error).toBe("too-deep");
  });

  it("turns a RangeError while parsing into too-large and any other throw into internal", () => {
    vi.spyOn(JSON, "parse").mockImplementationOnce(() => {
      throw new RangeError(CANARY);
    });
    const f = failure(read(har().text()));
    expect([f.error, f.diagnostic.code]).toEqual(["too-large", "out-of-memory"]);
    vi.spyOn(JSON, "parse").mockImplementationOnce(() => {
      throw new TypeError(CANARY);
    });
    expect(failure(read(har().text())).diagnostic.code).toBe("internal-error");
  });

  it("never puts file content into a diagnostic", () => {
    const texts = [`{"log": "${CANARY}"`, `{"${CANARY}": 1} ${CANARY}`, `${CANARY}`];
    for (const text of texts) {
      expect(JSON.stringify(read(text))).not.toContain(CANARY);
    }
  });
});
