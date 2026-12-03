// Unit tests for the colour maths the lab and the token tests share: OKLCH parsing, sRGB hex
// round trips and WCAG contrast (C8.2).
import { describe, expect, it } from "vitest";
import { contrastRatio, hexToOklch, oklchToHex, parseOklch, formatOklch } from "./color";

describe("OKLCH and sRGB", () => {
  it("converts known colours both ways", () => {
    expect(oklchToHex({ l: 1, c: 0, h: 0, alpha: 1 })).toBe("#FFFFFF");
    expect(oklchToHex({ l: 0, c: 0, h: 0, alpha: 1 })).toBe("#000000");
    // Reference: oklch(0.6279554 0.2576833 29.2338851) is sRGB red (Ottosson's OKLab).
    expect(oklchToHex({ l: 0.6279554, c: 0.2576833, h: 29.2338851, alpha: 1 })).toBe("#FF0000");
  });

  it("round-trips six sample colours from near-white to near-black", () => {
    for (const hex of ["#F3F0E8", "#1C1814", "#B4391B", "#2A4B26", "#8FB3CF", "#7A1F2B"]) {
      expect(oklchToHex(parseOklch(formatOklch(hexToOklch(hex))))).toBe(hex);
    }
  });

  it("parses alpha and rejects anything that is not oklch()", () => {
    expect(parseOklch("oklch(50% 0.1 120 / 0.78)").alpha).toBeCloseTo(0.78);
    expect(() => parseOklch("#ffffff")).toThrow();
  });
});

describe("WCAG contrast", () => {
  it("matches the published extremes", () => {
    expect(contrastRatio("#000000", "#FFFFFF")).toBeCloseTo(21, 5);
    expect(contrastRatio("#777777", "#FFFFFF")).toBeCloseTo(4.48, 2);
  });
});
