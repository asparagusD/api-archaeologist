import { describe, expect, it } from "vitest";
import { har, type HarBuilder } from "../../../tools/fixtures/harBuilder.ts";
import { analyze } from "../analyze.ts";
import { evidenceLevel } from "../model/claim.ts";
import { policy } from "../policy.ts";
import { endpointSchemas, sampleEvenly, type SchemaGroup } from "./endpointSchemas.ts";
import { toJsonSchema } from "./emit.ts";

const A = "https://api.example.test";

function groupsOf(build: (h: HarBuilder) => HarBuilder): SchemaGroup[] {
  const text = build(har({ seed: 64 })).text();
  const r = analyze(text, text.length);
  if (!r.ok) throw new Error("fixture must open");
  const [c] = r.endpoints;
  if (c === undefined || r.endpoints.length !== 1) throw new Error("one endpoint expected");
  return endpointSchemas(c, r.store);
}
const keyOf = (g: SchemaGroup) => `${g.direction} ${g.status ?? "-"} ${g.mediaType ?? "-"}`;
const schemaText = (g: SchemaGroup | undefined) =>
  g?.schema === undefined ? undefined : JSON.stringify(toJsonSchema(g.schema));

describe("endpointSchemas (A2)", () => {
  it("two statuses give two response schemas; the request body gets its own", () => {
    const gs = groupsOf((h) =>
      h
        .entry((e) => e.post(`${A}/items`).jsonBody({ name: "a" }).responseJson({ id: 1 }))
        .entry((e) =>
          e.post(`${A}/items`).jsonBody({ name: "b" }).status(400).responseJson({ error: "x" }),
        ),
    );
    expect(gs.map(keyOf)).toEqual([
      "request - application/json",
      "response 200 application/json",
      "response 400 application/json",
    ]);
    expect(schemaText(gs[1])).toBe('{"type":"object","properties":{"id":{"type":"integer"}}}');
    expect(schemaText(gs[2])).toBe('{"type":"object","properties":{"error":{"type":"string"}}}');
    expect(gs[0]?.entryIds).toEqual([1, 2]);
  });

  it("two content types under one status stay separate; non-JSON keeps its type and the note", () => {
    const gs = groupsOf((h) =>
      h
        .entry((e) => e.get(`${A}/doc`).responseJson({ ok: true }))
        .entry((e) => e.get(`${A}/doc`).responseText("<p>hi</p>", "text/html; charset=utf-8"))
        .entry((e) => e.get(`${A}/doc`).responseJson({ ok: false }, "application/problem+json")),
    );
    expect(gs.map(keyOf)).toEqual([
      "response 200 application/json",
      "response 200 application/problem+json",
      "response 200 text/html",
    ]);
    const html = gs[2];
    expect([html?.state, html?.note, html?.schema, html?.bodies]).toEqual([
      "unavailable",
      "automatic schema inference unavailable",
      undefined,
      1,
    ]);
  });

  it("malformed JSON bodies are counted, never inferred from", () => {
    const gs = groupsOf((h) =>
      h
        .entry((e) => e.get(`${A}/x`).responseJson({ a: 1 }))
        .entry((e) => e.get(`${A}/x`).responseText('{"a":', "application/json")),
    );
    expect(gs[0]?.sampled).toEqual({ parsed: 1, chosen: 2, observed: 2 });
    expect(gs[0]?.schema?.evidence).toMatchObject({ support: 1, outOf: 1, entryIds: [1] });
  });

  it("no body is no group: nothing is said about bodies that were not sent", () => {
    expect(
      groupsOf((h) => h.entry((e) => e.get(`${A}/x`).responseText("", "application/json"))),
    ).toEqual([]);
  });
});

describe("JSON groups with no parsable body (C7.G)", () => {
  const deep = `${"[".repeat(policy.limits.maxBodyJsonDepth + 6)}${"]".repeat(policy.limits.maxBodyJsonDepth + 6)}`;

  it("get no schema and say no body could be parsed, keeping the counts", () => {
    const [g] = groupsOf((h) =>
      h.entry((e) =>
        e.post(`${A}/deep`).textBody(deep, "application/json").responseText("", "text/plain"),
      ),
    );
    expect(g).toMatchObject({
      direction: "request",
      mediaType: "application/json",
      state: "unavailable",
      note: "no body could be parsed",
      bodies: 1,
      sampled: { observed: 1, chosen: 1, parsed: 0 },
    });
    expect(g?.schema).toBeUndefined();
  });

  it("still infer from the bodies that parsed when only some did", () => {
    const [g] = groupsOf((h) =>
      h
        .entry((e) => e.post(`${A}/deep`).textBody(deep, "application/json"))
        .entry((e) => e.post(`${A}/deep`).jsonBody({ a: 1 })),
    );
    expect(g).toMatchObject({ state: "inferred", sampled: { observed: 2, chosen: 2, parsed: 1 } });
    expect(schemaText(g)).toBe('{"type":"object","properties":{"a":{"type":"integer"}}}');
  });
});

describe("sampling (ADR-0019)", () => {
  it("sampleEvenly takes one item per window, first and last fixed, deterministically", () => {
    const items = Array.from({ length: 10 }, (_, i) => i + 1);
    const picks = sampleEvenly(items, 4);
    expect(picks).toHaveLength(4);
    expect([picks[0], picks.at(-1)]).toEqual([1, 10]);
    // Windows by position: [1,2] [3,4,5] [6,7] [8,9,10]; one pick in each, increasing.
    const windows = [
      [1, 2],
      [3, 4, 5],
      [6, 7],
      [8, 9, 10],
    ];
    picks.forEach((p, i) => expect(windows[i]).toContain(p));
    expect(sampleEvenly(items, 4)).toEqual(picks);
    expect(sampleEvenly(items, 10)).toEqual(items);
    expect(sampleEvenly(items, 20)).toEqual(items);
    expect(sampleEvenly(items, 1)).toEqual([1]);
    expect(sampleEvenly([], 3)).toEqual([]);
  });

  const cap = policy.schema.maxSamples;
  const polls =
    (n: number, body: (i: number) => Record<string, number | number[]>) => (h: HarBuilder) => {
      for (let i = 0; i < n; i++) h.entry((e) => e.get(`${A}/poll`).responseJson(body(i)));
      return h;
    };

  it("over the cap: chosen by find number, reported, ends included, deterministic", () => {
    const n = cap + 50;
    const [g] = groupsOf(polls(n, (i) => ({ i })));
    expect(g?.sampled).toEqual({ parsed: cap, chosen: cap, observed: n });
    const ids = g?.schema?.evidence.entryIds ?? [];
    expect(ids).toHaveLength(cap);
    expect([ids[0], ids.at(-1)]).toEqual([1, n]);
    expect(groupsOf(polls(n, (i) => ({ i })))[0]?.schema?.evidence.entryIds).toEqual(ids);
  });

  it("alternating shapes at exactly twice the cap are both seen (no stride aliasing)", () => {
    const [g] = groupsOf(polls(2 * cap, (i) => (i % 2 === 0 ? { a: i } : { b: i })));
    expect(schemaText(g)).toBe(
      '{"type":"object","properties":{"a":{"type":"integer"},"b":{"type":"integer"}}}',
    );
  });

  it("every node and every required claim of a sampled group is Uncertain with limit-samples", () => {
    const [g] = groupsOf(polls(cap + 1, (i) => ({ id: i, tags: [i] })));
    const root = g?.schema;
    const id = root?.properties?.get("id");
    const items = root?.properties?.get("tags")?.node.items;
    for (const p of [root?.evidence, id?.node.evidence, id?.required.provenance, items?.evidence]) {
      expect(p).toMatchObject({ limits: expect.arrayContaining(["limit-samples"]) as unknown });
      if (p !== undefined) expect(evidenceLevel(p)).toBe("Uncertain");
    }
    expect(id?.required.value).toBe(true);
  });

  it("under the cap nothing is marked", () => {
    const [g] = groupsOf(polls(3, (i) => ({ i })));
    expect(g?.sampled).toEqual({ parsed: 3, chosen: 3, observed: 3 });
    expect(g?.schema?.evidence).toMatchObject({ limits: [] });
  });
});
