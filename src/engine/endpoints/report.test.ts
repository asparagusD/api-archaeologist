import { describe, expect, it } from "vitest";
import { isOpaque, visible, Withheld } from "./report.ts";

describe("report: value-free display", () => {
  it("withholds the opaque shapes of ADR-0009 and keeps words, numbers and slugs", () => {
    const opaque = [
      "507f1f77bcf86cd799439011",
      "01ARZ3NDEKTSV4RRFFQ69G5FAV",
      "Ab1".repeat(11),
      "eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxIn0.c2ln",
    ];
    for (const s of opaque) expect(isOpaque(s), s).toBe(true);
    const shown = [
      "users",
      "12345",
      "v2",
      "a-long-lower-case-slug-without-digits-here",
      "xy1".repeat(11),
    ];
    for (const s of shown) expect(isOpaque(s), s).toBe(false);
  });

  // Shapes seen in a real capture (C4.G), with synthetic values (ADR-0014).
  it("withholds padded tokens and keeps the padding rule bounded", () => {
    const body = "AGSKWxSynthetic0Token1Value2Body3Shape4OfAdTracking5Path6Seg7Ment8x";
    expect(isOpaque(`${body}==`)).toBe(true);
    expect(isOpaque(`${body}=`)).toBe(true);
    expect(isOpaque(`${body}===`)).toBe(false);
    expect(isOpaque(`${body.slice(0, 20)}==`)).toBe(false);
    expect(isOpaque("=".repeat(40))).toBe(false);
    expect(isOpaque(`${body}%3D%3D`)).toBe(true); // padding as captured, never decoded
    expect(isOpaque(`${body}%3d`)).toBe(true);
    expect(isOpaque(`${body}+x`)).toBe(false); // no + (standard base64 would also split on /)
    const w = new Withheld();
    expect(
      w.template([
        { kind: "literal", text: "el" },
        { kind: "literal", text: `${body}==` },
      ]),
    ).toBe("/el/REDACTED-1");
  });

  it("withholds an opaque file stem and keeps its extension visible (ADR-0014)", () => {
    const stem = "mLS674SyntheticStemOfMixedCase9Token0x";
    expect(isOpaque(`${stem}.js`)).toBe(true);
    expect(isOpaque("report.pdf")).toBe(false);
    const w = new Withheld();
    expect(w.segment(`${stem}.js`)).toBe("REDACTED-1.js");
    expect(w.segment(`${stem}.map`)).toBe("REDACTED-1.map");
    // The whole segment is tested first: a JWT has dots but is withheld whole.
    expect(w.segment("eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxIn0.c2ln")).toBe("REDACTED-2");
  });

  it("numbers withheld values by distinct value and encodes braces", () => {
    const w = new Withheld();
    const hex = ["507f1f77bcf86cd799439011", "507f191e810c19729de860ea"];
    expect(w.segment(hex[0] as string)).toBe("REDACTED-1");
    expect(w.segment(hex[1] as string)).toBe("REDACTED-2");
    expect(w.segment(hex[0] as string)).toBe("REDACTED-1");
    expect(w.segment("{x}")).toBe("%7Bx%7D");
  });

  it("makes control, bidirectional and zero-width characters visible", () => {
    expect(visible("a\u001b[31mb‮c​d\u007f")).toBe("a\\u{1b}[31mb\\u{202e}c\\u{200b}d\\u{7f}");
    expect(visible("ümlaut ok")).toBe("ümlaut ok");
  });
});
