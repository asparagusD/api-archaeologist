import { describe, expect, it } from "vitest";
import { evidenceLevel, inferred, observed, type Claim, type Provenance } from "./claim.ts";
import { entryIdFromPosition } from "./ids.ts";

const e1 = entryIdFromPosition(0);
const e2 = entryIdFromPosition(1);
const e3 = entryIdFromPosition(2);

const base = { rule: "N2", support: 2, outOf: 2, entryIds: [e1, e2] } as const;

describe("evidenceLevel (DATA_MODEL derivation table, first match wins)", () => {
  it.each<[string, Provenance, string]>([
    ["observed, one entry", observed(0, [e1]).provenance, "Observed once"],
    ["observed, two entries", observed(0, [e2, e1]).provenance, "Observed multiple times"],
    [
      "inferred, a limit",
      inferred(0, { ...base, limits: ["limit-depth"] }).provenance,
      "Uncertain",
    ],
    ["inferred, conflict", inferred(0, { ...base, conflict: true }).provenance, "Uncertain"],
    ["inferred, support 1", inferred(0, { ...base, support: 1 }).provenance, "Uncertain"],
    ["inferred, otherwise", inferred(0, base).provenance, "Inferred from multiple samples"],
  ])("%s", (_name, provenance, level) => {
    expect(evidenceLevel(provenance)).toBe(level);
  });

  it("puts a limit ahead of large support (first match wins)", () => {
    const p = inferred(0, { ...base, support: 50, outOf: 50, limits: ["limit-samples"] });
    expect(evidenceLevel(p.provenance)).toBe("Uncertain");
  });

  it("counts distinct entries, so a repeated find number is still Observed once", () => {
    expect(evidenceLevel({ kind: "observed", entryIds: [e1, e1] })).toBe("Observed once");
  });
});

describe("claim constructors", () => {
  it("sorts and de-duplicates find numbers and limits so outputs are deterministic", () => {
    expect(observed("x", [e3, e1, e3]).provenance).toEqual({ kind: "observed", entryIds: [1, 3] });
    const p = inferred("x", {
      ...base,
      entryIds: [e2, e1, e2],
      limits: ["limit-values", "limit-depth", "limit-values"],
    }).provenance;
    expect(p).toEqual({
      ...base,
      kind: "inferred",
      conflict: false,
      entryIds: [1, 2],
      limits: ["limit-depth", "limit-values"],
    });
  });

  it("refuses support that is not a count up to outOf", () => {
    for (const bad of [
      { support: 3, outOf: 2 },
      { support: -1, outOf: 2 },
      { support: 1.5, outOf: 2 },
    ]) {
      expect(() => inferred(0, { ...base, ...bad })).toThrow(RangeError);
    }
  });

  it("cannot build a Claim without provenance or an observation without an entry", () => {
    // @ts-expect-error: a Claim needs its provenance
    const bare: Claim<number> = { value: 1 };
    // @ts-expect-error: an observed claim needs at least one find number
    const empty = () => observed(1, []);
    expect([bare.value, typeof empty]).toEqual([1, "function"]);
  });
});
