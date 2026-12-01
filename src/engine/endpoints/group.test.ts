import { describe, expect, it } from "vitest";
import { har, type EntryBuilder } from "../../../tools/fixtures/harBuilder.ts";
import { specExamples } from "../../../tests/fixtures/spec-examples.ts";
import { analyze, type AnalyzeResult } from "../analyze.ts";
import { evidenceLevel } from "../model/claim.ts";
import type { EndpointCandidate } from "./group.ts";
import { templateText } from "./normalizePaths.ts";

const A = "https://api.example.test";

function capture(
  ...configure: ((e: EntryBuilder) => unknown)[]
): Extract<AnalyzeResult, { ok: true }> {
  const b = har({ seed: 4 });
  for (const c of configure) b.entry(c);
  const text = b.text();
  const r = analyze(text, text.length);
  if (!r.ok) throw new Error("fixture must open");
  return r;
}

const row = (c: EndpointCandidate) =>
  `${c.id} ${c.method.value} ${templateText(c.template.value.segments)} ${c.origin.value.scheme}://${c.origin.value.host}:${c.origin.value.port} n=${c.entryIds.length}`;

describe("groupEndpoints: grouping key (SPEC F2, §9.2)", () => {
  it("never groups different methods", () => {
    const r = capture(
      (e) => e.get(`${A}/items/1`),
      (e) => e.post(`${A}/items/1`),
    );
    expect(r.endpoints.map(row)).toEqual([
      "ep-1 GET /items/1 https://api.example.test:443 n=1",
      "ep-2 POST /items/1 https://api.example.test:443 n=1",
    ]);
  });

  it("never groups different origins: scheme, port or host", () => {
    const r = capture(
      (e) => e.get("https://a.test/x/12345"),
      (e) => e.get("http://a.test/x/12345"),
      (e) => e.get("https://a.test:8443/x/12345"),
      (e) => e.get("https://b.test/x/12345"),
      (e) => e.get("https://a.test:443/x/67890"),
    );
    expect(r.endpoints.map(row)).toEqual([
      "ep-1 GET /x/{id} http://a.test:80 n=1",
      "ep-2 GET /x/{id} https://a.test:443 n=2",
      "ep-3 GET /x/{id} https://a.test:8443 n=1",
      "ep-4 GET /x/{id} https://b.test:443 n=1",
    ]);
  });

  it("collapses identical requests with the right count; the query string is not part of the key", () => {
    const r = capture(
      (e) => e.get(`${A}/search`).query("q", "a"),
      (e) => e.get(`${A}/search`).query("q", "b"),
      (e) => e.get(`${A}/search`),
    );
    expect(r.endpoints).toHaveLength(1);
    const c = r.endpoints[0] as EndpointCandidate;
    expect([...c.originalPaths]).toEqual([["/search", [1, 2, 3]]]);
    expect(c.entryIds).toEqual([1, 2, 3]);
    expect(c.template.provenance).toEqual({ kind: "observed", entryIds: [1, 2, 3] });
    expect(evidenceLevel(c.method.provenance)).toBe("Observed multiple times");
  });

  it("produces every SPEC Feature 2 example from the spec-examples fixture", () => {
    const text = specExamples();
    const r = analyze(text, text.length);
    if (!r.ok) throw new Error("fixture must open");
    const templates = r.endpoints.map(
      (c) => `${c.method.value} ${templateText(c.template.value.segments)}`,
    );
    for (const t of [
      "GET /users/{id}",
      "GET /products/{id}",
      "GET /api/v2/users",
      "GET /products/2025/special",
    ]) {
      expect(templates).toContain(t);
    }
  });
});

describe("groupEndpoints: observed facts per candidate", () => {
  it("counts statuses, no-response entries, captured bodies and known durations", () => {
    const r = capture(
      (e) =>
        e
          .post(`${A}/orders/12345`)
          .jsonBody({ a: 1 })
          .status(201)
          .responseJson({ ok: true })
          .timings({ wait: 10 }),
      (e) => e.post(`${A}/orders/67890`).status(201).timings({ wait: 30 }),
      (e) => e.post(`${A}/orders/11111`).status(409).responseJson({}).timings({ wait: 20 }),
      (e) => e.post(`${A}/orders/22222`).status(0).set("time", -1),
    );
    expect(r.endpoints).toHaveLength(1);
    const c = r.endpoints[0] as EndpointCandidate;
    // Every observed fact carries the find numbers it was seen in (evidence-integrity rule 1).
    expect(c.statuses).toEqual({
      counts: [
        { status: 201, entryIds: [1, 2] },
        { status: 409, entryIds: [3] },
      ],
      noResponse: [4],
      unknown: [],
    });
    expect(c.bodies).toEqual({ request: [1], response: [1, 3], of: 4 });
    expect(c.durations?.entryIds).toEqual([1, 2, 3]);
    expect(c.durations?.min).toBeLessThanOrEqual(c.durations?.median ?? -1);
    expect(c.durations?.median).toBeLessThanOrEqual(c.durations?.max ?? -1);
  });

  it("labels the candidate's traffic class with k of n support, visible class first", () => {
    const r = capture(
      (e) => e.get(`${A}/files/a.png`).responseText("x", "image/png"),
      (e) => e.get(`${A}/data/x`).responseJson({}),
      (e) => e.get(`${A}/data/x`).responseJson({}),
      (e) => e.get(`${A}/data/x`).responseText("x", "image/png"),
    );
    const [data, png] = r.endpoints;
    expect(png?.trafficClass).toMatchObject({
      value: "static-asset",
      provenance: { rule: "A3-static-media", support: 1, outOf: 1, conflict: false },
    });
    expect(data?.trafficClass).toMatchObject({
      value: "api",
      provenance: { rule: "A3-json-response", support: 2, outOf: 3, conflict: true },
    });
    if (data === undefined) throw new Error("expected two candidates");
    expect(evidenceLevel(data.trafficClass.provenance)).toBe("Uncertain");
  });
});

describe("analyze: every kept entry is accounted for", () => {
  it("sums candidates and excluded entries to the kept total", () => {
    const r = capture(
      (e) => e.get(`${A}/a`),
      (e) => e.get("data:text/plain,x"),
      (e) => e.get("wss://api.example.test/socket"),
      (e) => e.get("https://a.test\\admin"),
      (e) => e.get(`${A}/b/1`),
      (e) => e.get(`${A}/b/2`),
    );
    const grouped = r.endpoints.reduce((n, c) => n + c.entryIds.length, 0);
    expect(r.excluded).toEqual([2, 3, 4]);
    expect(grouped + r.excluded.length).toBe(r.summary.kept);
    const codes = r.summary.diagnostics.map((d) => `${d.code}×${d.count}`);
    expect(codes).toEqual(expect.arrayContaining(["non-http-scheme×2", "ambiguous-url×1"]));
  });

  it("gives the same endpoints, ids included, for the same file every time", () => {
    const text = specExamples();
    const json = () =>
      JSON.stringify(analyze(text, text.length), (k, v: unknown) =>
        k === "store" ? undefined : v instanceof Map ? [...v] : v,
      );
    expect(json()).toBe(json());
    expect(json()).toContain('"originalPaths":[[');
  });
});
