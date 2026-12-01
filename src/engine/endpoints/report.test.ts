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
