// The "messy" and "malformed-entries" fixtures through readCapture and normalizeEntry: one bad
// entry never costs the good ones, and every diagnostic names its find number and field.
import { describe, expect, it } from "vitest";
import { MALFORMED_SKIPS, malformedEntries } from "../../../tests/fixtures/malformed-entries.ts";
import { messy } from "../../../tests/fixtures/messy.ts";
import { normalizeEntry } from "./normalizeEntry.ts";
import { readCapture } from "./readCapture.ts";

function normalizeAll(text: string) {
  const read = readCapture(text, text.length);
  if (!read.ok) throw new Error("fixture must read");
  const results = Array.from({ length: read.entries.count }, (_, i) =>
    normalizeEntry(read.entries.at(i), i),
  );
  return {
    kept: results.flatMap((r) => (r.entry ? [r.entry.id] : [])),
    diagnostics: results.flatMap((r) => r.diagnostics),
  };
}

describe("malformed-entries", () => {
  it("skips each broken entry with its find number and reason and keeps the rest", () => {
    const { kept, diagnostics } = normalizeAll(malformedEntries());
    expect(kept).toEqual([1, 12]);
    const skips = Object.fromEntries(
      diagnostics.map((d): [string, string] => [String(d.entryId), d.code]),
    );
    expect(skips).toEqual(MALFORMED_SKIPS);
    expect(diagnostics.every((d) => d.severity === "skipped")).toBe(true);
  });
});

describe("messy", () => {
  it("keeps every entry and names each wrong-typed field, mismatch and missing response", () => {
    const { kept, diagnostics } = normalizeAll(messy());
    expect(kept).toEqual([1, 2, 3, 4, 5, 6]);
    expect(diagnostics.map((d) => `${d.entryId} ${d.code} ${d.field}`)).toEqual([
      "3 field-wrong-type entry.startedDateTime",
      "3 field-wrong-type entry.time",
      "3 field-wrong-type request.headers",
      "3 field-wrong-type request.cookies",
      "3 field-wrong-type request.headersSize",
      "3 field-wrong-type response.status",
      "3 field-wrong-type response.statusText",
      "3 field-wrong-type response.headers",
      "5 no-response response.status",
      "6 query-string-mismatch request.queryString",
    ]);
  });
});
