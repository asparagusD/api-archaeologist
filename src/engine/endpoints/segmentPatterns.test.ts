import { describe, expect, it } from "vitest";
import { policy } from "../policy.ts";
import { classifySegment, isStrong, type SegmentKind } from "./segmentPatterns.ts";

const UUID = "3f2b1c9e-8a7d-4e6f-9b0a-1c2d3e4f5a6b";
const ULID = "01ARZ3NDEKTSV4RRFFQ69G5FAV";
const OBJECT_ID = "507f1f77bcf86cd799439011"; // 24 hex characters

// [segment, kind, rule]; rule null means the segment is never replaced by a placeholder.
const TABLE: [string, SegmentKind, string | null][] = [
  // SPEC Feature 2 examples, one segment at a time
  ["users", "literal", null],
  ["12345", "long-integer", "N2"],
  [UUID, "uuid", "N1"],
  ["products", "literal", null],
  ["987654", "long-integer", "N2"],
  ["100", "short-integer", "N3"],
  ["200", "short-integer", "N3"],
  ["api", "literal", null],
  ["v2", "version", null],
  ["2025", "short-integer", "N3"],
  ["special", "literal", null],
  // N1: any case, exact shape only
  [UUID.toUpperCase(), "uuid", "N1"],
  ["3f2b1c9e-8a7d-4e6f-9b0a-1c2d3e4f5a6", "literal", null],
  ["3f2b1c9e8a7d4e6f9b0a1c2d3e4f5a6b", "hex", "N4"], // hyphen-less UUID: N4 (ADR-0005)
  ["{3f2b1c9e-8a7d-4e6f-9b0a-1c2d3e4f5a6b}", "literal", null],
  // N2 boundary and digit rules
  ["1234", "short-integer", "N3"],
  ["0", "short-integer", "N3"],
  ["007", "short-integer", "N3"],
  ["00000", "long-integer", "N2"],
  ["123456789012345678901234567890", "long-integer", "N2"],
  ["-12345", "literal", null],
  ["12345 ", "literal", null],
  ["١٢٣٤٥", "literal", null], // Arabic-Indic digits are not decimal digits here
  ["%31%32%33%34%35", "literal", null], // encoded digits stay literal: nothing is decoded
  // N4 shapes (need sibling evidence, C4.4)
  [ULID, "ulid", "N4"],
  [ULID.toLowerCase(), "literal", null],
  ["81ARZ3NDEKTSV4RRFFQ69G5FAV", "literal", null], // first character above 7
  ["01ARZ3NDEKTSV4RRFFQ69G5FAI", "literal", null], // I is not Crockford base32
  ["ABCDEFGHJKMNPQRSTVWXYZ0123", "literal", null], // ULID-length slug, first character not 0-7
  [OBJECT_ID, "hex", "N4"],
  [OBJECT_ID.toUpperCase(), "hex", "N4"],
  [OBJECT_ID.slice(0, 23), "literal", null],
  ["a".repeat(policy.normalize.n4HexMaxLength), "hex", "N4"],
  ["a".repeat(policy.normalize.n4HexMaxLength + 1), "literal", null],
  // never a parameter
  ["", "empty", null],
  ["V10", "version", null],
  ["v1.2", "version", null],
  ["v1.2.3", "version", null],
  ["v1.2.3.4", "literal", null],
  ["report.pdf", "file", null],
  ["12345.json", "file", null],
  [`${OBJECT_ID}.png`, "file", null],
  ["1.5", "literal", null],
  [".well-known", "literal", null],
  // literals
  ["abc123", "literal", null],
  ["me", "literal", null],
  ["{id}", "literal", null],
  ["__proto__", "literal", null],
];

describe("classifySegment (ADR-0005)", () => {
  it("has a table of at least 30 segments", () => {
    expect(TABLE.length).toBeGreaterThanOrEqual(30);
  });

  for (const [segment, kind, rule] of TABLE) {
    it(`${JSON.stringify(segment.length > 40 ? `${segment.slice(0, 40)}…` : segment)} → ${kind}`, () => {
      expect(classifySegment(segment)).toEqual({ kind, ruleId: rule });
    });
  }

  it("calls only N1 and N2 strong; N3 and N4 need sibling evidence", () => {
    expect(isStrong(classifySegment(UUID))).toBe(true);
    expect(isStrong(classifySegment("12345"))).toBe(true);
    for (const s of [ULID, OBJECT_ID, "100", "users", "v2", ""]) {
      expect(isStrong(classifySegment(s)), s).toBe(false);
    }
  });

  it("reads the digit count from policy", () => {
    const strict = { ...policy.normalize, n2MinDigits: 6 };
    expect(classifySegment("12345", strict)).toEqual({ kind: "short-integer", ruleId: "N3" });
    expect(classifySegment("123456", strict)).toEqual({ kind: "long-integer", ruleId: "N2" });
  });
});

describe("classifySegment: hostile input", () => {
  const big = 100_000;
  const hostile = [
    "1".repeat(big),
    "a".repeat(big),
    "0".repeat(big - 1) + "g",
    "-".repeat(big),
    `${UUID}${"-".repeat(big)}`,
    "v" + "1.".repeat(big / 2),
    ".".repeat(big),
    "a.".repeat(big / 2) + "x",
  ];

  it("classifies 100,000-character segments within a few milliseconds each", () => {
    for (const s of hostile) classifySegment(s); // warm up
    for (const s of hostile) {
      const started = performance.now();
      classifySegment(s);
      expect(performance.now() - started, s.slice(0, 12)).toBeLessThan(5);
    }
  });
});
