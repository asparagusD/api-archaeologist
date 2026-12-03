// Gate G1: every registered ingest fixture, read from its committed .har file, opens through
// openCapture with exactly the counts and diagnostics its prediction states; the hostile fixture
// leaves the built-in prototypes untouched and no canary reaches the summary.
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import type { DiagnosticGroup } from "../../src/engine/har/evidenceStore.ts";
import { openCapture } from "../../src/engine/har/openCapture.ts";
import { HOSTILE_CANARY } from "./hostile.ts";
import { FIXTURES } from "./index.ts";
import { PREDICTIONS } from "./predictions.ts";

const read = (name: string) =>
  readFileSync(fileURLToPath(new URL(`./${name}.har`, import.meta.url)), "utf8");

const line = (g: DiagnosticGroup) =>
  `${g.severity} ${g.code} ${g.field ?? "-"} ${g.count} [${g.entryIds.join(",")}]`;

function open(name: string) {
  const text = read(name);
  const r = openCapture(text, Buffer.byteLength(text));
  if (!r.ok) throw new Error(`${name} did not open`);
  return r;
}

describe("ingest fixtures produce exactly their predicted diagnostics", () => {
  it("has a prediction for every registered fixture", () => {
    expect(Object.keys(PREDICTIONS).sort()).toEqual(Object.keys(FIXTURES).sort());
  });

  for (const [name, prediction] of Object.entries(PREDICTIONS)) {
    it(name, () => {
      const { summary } = open(name);
      expect({ ...summary, diagnostics: summary.diagnostics.map(line) }).toEqual(prediction);
    });
  }
});

describe("hostile", () => {
  /** Every own key and its descriptor on the prototypes a pollution would reach. */
  const shape = () =>
    [Object.prototype, Array.prototype, Function.prototype].map((p) =>
      Object.getOwnPropertyNames(p)
        .sort()
        .map((k) => [k, typeof Object.getOwnPropertyDescriptor(p, k)?.value]),
    );

  it("leaves Object.prototype and its relatives untouched", () => {
    const before = shape();
    const { store, summary } = open("hostile");
    expect(shape()).toEqual(before);
    expect(({} as Record<string, unknown>)["polluted"]).toBeUndefined();
    expect(Object.prototype).not.toHaveProperty("polluted");
    expect({}.constructor).toBe(Object);
    expect(JSON.stringify(summary)).not.toContain(HOSTILE_CANARY);
    // The kept entries hold the hostile names as data, in arrays, not as object keys.
    const [id] = store.ids();
    const first = id === undefined ? undefined : store.entry(id);
    expect(first?.request.headers.map((h) => h.name)).toEqual([
      "__proto__",
      "constructor",
      "prototype",
      "X-Bidi",
    ]);
    expect(first?.request.query.map((q) => q.name)).toEqual(["__proto__", "constructor"]);
    expect(Object.getPrototypeOf(first?.request ?? null)).toBe(Object.prototype);
  });
});

describe("one capture holding every hostile kind at once (SPEC §9.6.1)", () => {
  it("opens, groups, infers and builds every view without throwing, each problem labelled", async () => {
    const { har } = await import("../../tools/fixtures/harBuilder.ts");
    const { analyze } = await import("../../src/engine/analyze.ts");
    const { endpointSchemas } = await import("../../src/engine/schema/endpointSchemas.ts");
    const { buildDetail, buildEvidence, buildRow } = await import("../../src/engine/view/build.ts");
    const { ViewContext } = await import("../../src/engine/view/safe.ts");
    const { policy } = await import("../../src/engine/policy.ts");
    const A = "https://api.example.test";
    const deep = (n: number) => "[".repeat(n) + "]".repeat(n);
    const text = har({ seed: 961 })
      .entry((e) => e.get(`${A}/ok`).responseJson({ id: 1 }))
      .entry((e) => e.get(`${A}/no-request`).drop("request"))
      .entry((e) => e.get(`${A}/no-method`).drop("request.method"))
      .entry((e) => e.set("request.url", "not a url"))
      .entry((e) => e.get(`${A}/malformed`).responseText('{"a": ', "application/json"))
      .entry((e) =>
        e.get(`${A}/binary`).responseBinary(new Uint8Array([137, 80, 78, 71, 0, 255]), "image/png"),
      )
      .entry((e) =>
        e
          .get(`${A}/large`)
          .responseText(`"${"x".repeat(policy.limits.maxBodyBytes)}"`, "application/json"),
      )
      .entry((e) =>
        e
          .get(`${A}/deep`)
          .responseText(deep(policy.limits.maxBodyJsonDepth + 1), "application/json"),
      )
      .entry((e) => e.get(`${A}/very-deep`).responseText(deep(100_000), "application/json"))
      .text();
    const r = analyze(text, Buffer.byteLength(text));
    if (!r.ok) throw new Error("the capture must open");
    expect(r.summary.entries).toBe(9);
    expect(r.summary.skipped).toBe(3);
    const ctx = new ViewContext();
    const shown: string[] = [];
    for (const c of r.endpoints) {
      buildRow(c, ctx);
      buildDetail(c, r.store, ctx);
      for (const g of endpointSchemas(c, r.store))
        shown.push(JSON.stringify(g.kinds), g.note ?? "");
      for (const id of c.entryIds) {
        const e = r.store.entry(id);
        if (e !== undefined) shown.push(JSON.stringify(buildEvidence(e, "", ctx).response));
      }
    }
    const all = shown.join(" ");
    // Body states in the evidence view; a JSON group whose only body is malformed has no schema.
    for (const label of ['"state":"binary"', '"state":"too-large"', '"state":"too-deep"'])
      expect(all).toContain(label);
    expect(all).toContain("no body could be parsed");
  });
});
