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
