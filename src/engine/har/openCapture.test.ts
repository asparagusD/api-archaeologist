import { describe, expect, it } from "vitest";
import { malformedEntries } from "../../../tests/fixtures/malformed-entries.ts";
import { messy } from "../../../tests/fixtures/messy.ts";
import { minimal } from "../../../tests/fixtures/minimal.ts";
import { specExamples } from "../../../tests/fixtures/spec-examples.ts";
import { entryIdFromPosition } from "../model/ids.ts";
import type { DiagnosticGroup } from "./evidenceStore.ts";
import { openCapture, type IngestProgress } from "./openCapture.ts";

const open = (text: string, options = {}) => openCapture(text, text.length, options);

function opened(text: string, options = {}) {
  const r = open(text, options);
  if (!r.ok) throw new Error("expected the capture to open");
  return r;
}

const line = (g: DiagnosticGroup) =>
  `${g.severity} ${g.code} ${g.field ?? "-"} ${g.count} [${g.entryIds.join(",")}]`;

describe("openCapture: summary for each ingest fixture", () => {
  it("minimal: one entry, nothing to report", () => {
    expect(opened(minimal()).summary).toEqual({
      entries: 1,
      kept: 1,
      skipped: 0,
      diagnostics: [],
    });
  });

  it("spec-examples: every entry kept, nothing to report", () => {
    const { summary } = opened(specExamples());
    expect(summary.entries).toBeGreaterThan(10);
    expect([summary.kept, summary.skipped, summary.diagnostics]).toEqual([summary.entries, 0, []]);
  });

  it("malformed-entries: skips grouped by code and field with their find numbers", () => {
    const { summary } = opened(malformedEntries());
    expect([summary.entries, summary.kept, summary.skipped]).toEqual([12, 2, 10]);
    expect(summary.diagnostics.map(line)).toEqual([
      "skipped entry-not-object entry 3 [2,3,4]",
      "skipped missing-method request.method 2 [7,8]",
      "skipped missing-request request 2 [5,6]",
      "skipped missing-url request.url 1 [9]",
      "skipped unparseable-url request.url 2 [10,11]",
    ]);
  });

  it("messy: every entry kept, warnings before notices, sorted by code and field", () => {
    const { summary } = opened(messy());
    expect([summary.entries, summary.kept, summary.skipped]).toEqual([6, 6, 0]);
    expect(summary.diagnostics.map(line)).toEqual([
      "warning field-wrong-type entry.startedDateTime 1 [3]",
      "warning field-wrong-type entry.time 1 [3]",
      "warning field-wrong-type request.cookies 1 [3]",
      "warning field-wrong-type request.headers 1 [3]",
      "warning field-wrong-type request.headersSize 1 [3]",
      "warning field-wrong-type response.headers 1 [3]",
      "warning field-wrong-type response.status 1 [3]",
      "warning field-wrong-type response.statusText 1 [3]",
      "warning query-string-mismatch request.queryString 1 [6]",
      "info no-response response.status 1 [5]",
    ]);
  });

  it("keeps only the first few find numbers of a group but the exact count", () => {
    const { summary } = opened(malformedEntries(), { findNumbersPerGroup: 2 });
    expect(summary.diagnostics[0]).toMatchObject({ count: 3, entryIds: [2, 3] });
  });

  it("puts file-level diagnostics in the summary with their numbers", () => {
    const text = minimal();
    const limits = { fileRefuseBytes: 10_000, supportedFileBytes: 10, maxHarDepth: 64 };
    const { summary } = opened(text, { limits });
    expect(summary.diagnostics).toEqual([
      {
        code: "file-above-supported",
        severity: "warning",
        count: 1,
        entryIds: [],
        detail: { limit: 10, actual: text.length },
      },
    ]);
  });
});

describe("openCapture: store", () => {
  it("holds the normalized entries by find number and none of the raw tree", () => {
    const { store } = opened(malformedEntries());
    expect(store.ids()).toEqual([1, 12]);
    expect(store.entry(entryIdFromPosition(0))?.request.method).toBe("GET");
    expect(store.entry(entryIdFromPosition(1))).toBeUndefined();
    expect(JSON.stringify(store.entry(entryIdFromPosition(11)))).not.toMatch(/"timings"|"cache"/);
    expect(store.header).toEqual({
      version: "1.2",
      creator: { name: "api-archaeologist-fixture-builder", version: "1" },
    });
  });
});

describe("openCapture: progress", () => {
  it("reports parse, then normalize k of n in order, ending at n of n", () => {
    const events: IngestProgress[] = [];
    opened(malformedEntries(), {
      onProgress: (p: IngestProgress) => events.push(p),
      normalizeStep: 5,
    });
    expect(events.map(({ phase, done, total }) => ({ phase, done, total }))).toEqual([
      { phase: "parse", done: 0, total: null },
      { phase: "normalize", done: 0, total: 12 },
      { phase: "normalize", done: 5, total: 12 },
      { phase: "normalize", done: 10, total: 12 },
      { phase: "normalize", done: 12, total: 12 },
    ]);
  });

  it("counts diagnostics so far on every normalize event, ending at the summary's total", () => {
    const events: IngestProgress[] = [];
    const r = opened(malformedEntries(), {
      onProgress: (p: IngestProgress) => events.push(p),
      normalizeStep: 5,
    });
    expect(events[0]?.diagnostics).toBeUndefined();
    const counts = events.slice(1).map((e) => e.diagnostics ?? -1);
    expect(counts.every((n) => n >= 0)).toBe(true);
    expect(counts).toEqual([...counts].sort((a, b) => a - b));
    const total = r.summary.diagnostics.reduce((sum, g) => sum + g.count, 0);
    expect(total).toBeGreaterThan(0);
    expect(counts.at(-1)).toBe(total);
  });

  it("reports only parse when the file does not open, and returns its diagnostic", () => {
    const events: IngestProgress[] = [];
    const r = open('{"log": {}}', { onProgress: (p: IngestProgress) => events.push(p) });
    expect(events).toEqual([{ phase: "parse", done: 0, total: null }]);
    expect(r).toEqual({
      ok: false,
      error: "not-a-har",
      diagnostic: { code: "missing-entries", severity: "fatal", field: "log.entries" },
    });
  });

  it("reports normalize 0 of 0 for an empty capture", () => {
    const events: IngestProgress[] = [];
    opened('{"log": {"version": "1.2", "entries": []}}', {
      onProgress: (p: IngestProgress) => events.push(p),
    });
    expect(events.at(-1)).toEqual({ phase: "normalize", done: 0, total: 0, diagnostics: 0 });
  });
});
