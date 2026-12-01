import { describe, expect, it } from "vitest";
import { evidenceLevel, type NonEmpty } from "../model/claim.ts";
import { entryIdFromPosition, type EntryId } from "../model/ids.ts";
import { policy } from "../policy.ts";
import { inferScalarType, scalarKind, type ObservedValue } from "./inferScalarType.ts";

const e = (n: number): EntryId => entryIdFromPosition(n - 1);

/** Each value observed once, in entries 1, 2, 3, ... */
function once(...values: [string, ...string[]]): NonEmpty<ObservedValue> {
  const [first, ...rest] = values.map((value, i) => ({ value, entryIds: [e(i + 1)] as const }));
  return [first as ObservedValue, ...rest];
}

function infer(values: NonEmpty<ObservedValue>) {
  const claim = inferScalarType(values);
  const p = claim.provenance;
  if (p.kind !== "inferred") throw new Error("expected an inferred claim");
  return { type: claim.value, p, level: evidenceLevel(p) };
}

describe("scalarKind (A16 grammar, per value)", () => {
  it.each([
    ["0", "integer"],
    ["42", "integer"],
    ["-7", "integer"],
    ["007", "string"],
    ["-01", "string"],
    ["+1", "string"],
    [" 1", "string"],
    ["1 ", "string"],
    ["", "string"],
    ["-", "string"],
    ["1.5", "number"],
    ["-0.25", "number"],
    ["1e3", "number"],
    ["2E-4", "number"],
    ["1.", "string"],
    [".5", "string"],
    ["1e", "string"],
    ["01.5", "string"],
    ["true", "boolean"],
    ["FALSE", "boolean"],
    ["tRuE", "boolean"],
    ["yes", "string"],
    ["truee", "string"],
    ["__proto__", "string"],
  ])("%j is %s", (value, kind) => {
    expect(scalarKind(value)).toBe(kind);
  });

  it("scans a 1 MB value in one pass and widens it on the final character", () => {
    const digits = "1".repeat(1_000_000);
    expect(scalarKind(digits)).toBe("integer");
    expect(scalarKind(`${digits}!`)).toBe("string");
  });
});

describe("inferScalarType (F4-type, A16, minimum observations)", () => {
  it("infers integer when every value is an integer, with n of n support", () => {
    const { type, p, level } = infer(once("1", "42", "-7", "0"));
    expect(type).toBe("integer");
    expect(p).toMatchObject({ rule: "F4-type", support: 4, outOf: 4, conflict: false });
    expect(p.entryIds).toEqual([1, 2, 3, 4]);
    expect(level).toBe("Inferred from multiple samples");
  });

  it("widens to string with a conflict when one stray word joins integers", () => {
    const { type, p, level } = infer(once("1", "2", "abc"));
    expect(type).toBe("string");
    expect(p).toMatchObject({ support: 3, outOf: 3, conflict: true });
    expect(level).toBe("Uncertain");
  });

  it("treats leading zeros as text: string, a conflict only beside real integers", () => {
    expect(infer(once("007", "12"))).toMatchObject({ type: "string", p: { conflict: true } });
    expect(infer(once("007", "008"))).toMatchObject({
      type: "string",
      p: { conflict: false },
      level: "Inferred from multiple samples",
    });
  });

  it("infers boolean from true and false in any case", () => {
    expect(infer(once("true", "false", "TRUE")).type).toBe("boolean");
    expect(infer(once("true", "1")).type).toBe("string");
  });

  it("infers number when values are numeric and one is not an integer", () => {
    expect(infer(once("1.5", "2"))).toMatchObject({ type: "number", p: { conflict: false } });
    expect(infer(once("1.5", "2.25")).type).toBe("number");
    expect(infer(once("1.5", "x")).type).toBe("string");
  });

  it("keeps a single observation as string, marked as a withheld narrower type", () => {
    expect(policy.params.minSamplesForType).toBe(2);
    const { type, p, level } = infer(once("2"));
    expect(type).toBe("string");
    expect(p).toMatchObject({ support: 1, outOf: 1, conflict: false, entryIds: [1] });
    expect(p.limits).toEqual(["limit-type-samples"]);
    expect(level).toBe("Uncertain");
    expect(infer(once("x")).p.limits).toEqual([]); // genuine text is not withheld
  });

  it("counts distinct entries: one value seen in two entries narrows", () => {
    const { type, p } = infer([{ value: "2", entryIds: [e(1), e(5)] }]);
    expect(type).toBe("integer");
    expect(p).toMatchObject({ support: 2, outOf: 2, entryIds: [1, 5], limits: [] });
  });

  it("counts a repeated key in one request as one sample (?id=1&id=2)", () => {
    const { type, p } = infer([
      { value: "1", entryIds: [e(3)] },
      { value: "2", entryIds: [e(3)] },
    ]);
    expect(type).toBe("string");
    expect(p).toMatchObject({ support: 1, outOf: 1, limits: ["limit-type-samples"] });
  });

  it("refuses an empty list: a parameter exists only because a value was observed", () => {
    // @ts-expect-error: the list is non-empty by type
    expect(() => inferScalarType([])).toThrow(RangeError);
  });

  it("types empty values as string, a conflict beside numbers", () => {
    expect(infer(once("", "x"))).toMatchObject({ type: "string", p: { conflict: false } });
    expect(infer(once("", "5", "6"))).toMatchObject({ type: "string", p: { conflict: true } });
  });

  it("carries the caller's limits, which make the claim Uncertain", () => {
    const claim = inferScalarType(once("1", "2"), { limits: ["limit-values"] });
    expect(claim.value).toBe("integer");
    expect(evidenceLevel(claim.provenance)).toBe("Uncertain");
  });

  it("is independent of value order", () => {
    const values = once("1", "x", "2");
    const reversed = [...values].reverse() as unknown as NonEmpty<ObservedValue>;
    expect(inferScalarType(values)).toEqual(inferScalarType(reversed));
  });
});
