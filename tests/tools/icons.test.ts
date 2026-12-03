// Tests for the app icon drawing (tools/icons/mark.ts): the mark at 16 units is the title-bar
// AppMark, the icon insets it by a paper margin, lines keep the handoff's width rule at every
// size, edges stay on whole pixels, the colours come from tokens.css, and the .ico holds the
// sizes it names.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  GRID,
  ico,
  iconRects,
  lightToken,
  marginAt,
  markRects,
  png,
  render,
  strokeAt,
} from "../../tools/icons/mark.ts";

const titleBar = readFileSync("src/ui/shell/TitleBar.tsx", "utf8");
const tokens = readFileSync("src/styles/tokens.css", "utf8");

/** The rectangles of the AppMark path (`M x0 y0 H x1 V y1 H x0 Z` each). */
function appMarkRects() {
  const d = /<path d="([^"]+)"/.exec(titleBar)?.[1] ?? "";
  return [...d.matchAll(/M(\d+) (\d+)H(\d+)V(\d+)H\d+Z/g)].map((m) => ({
    x0: Number(m[1]),
    y0: Number(m[2]),
    x1: Number(m[3]),
    y1: Number(m[4]),
  }));
}

describe("app icon", () => {
  it("draws the title-bar mark exactly at 16 px", () => {
    const fromApp = appMarkRects();
    expect(fromApp).toHaveLength(GRID.length);
    expect(markRects(16)).toEqual(fromApp);
  });

  it("keeps lines 1 px up to 32 px and size/32 above", () => {
    expect([16, 24, 32].map(strokeAt)).toEqual([1, 1, 1]);
    expect([48, 64, 128, 256, 1024].map(strokeAt)).toEqual([2, 2, 4, 8, 32]);
    // The top frame is a line: its height is the stroke at every size.
    for (const size of [16, 32, 48, 256]) {
      const top = markRects(size)[0];
      expect(top?.y1).toBe(strokeAt(size));
    }
  });

  it("puts every edge on a whole pixel inside the square", () => {
    for (const size of [16, 24, 30, 32, 44, 48, 50, 64, 71, 89, 107, 128, 150, 256, 310, 1024]) {
      for (const r of markRects(size)) {
        for (const v of [r.x0, r.y0, r.x1, r.y1]) {
          expect(Number.isInteger(v)).toBe(true);
          expect(v).toBeGreaterThanOrEqual(0);
          expect(v).toBeLessThanOrEqual(size);
        }
        expect(r.x1).toBeGreaterThan(r.x0);
        expect(r.y1).toBeGreaterThan(r.y0);
      }
    }
  });

  it("insets the mark by a paper margin so the edge reads on any taskbar", () => {
    expect([16, 20, 24, 32, 40, 48, 64, 256].map(marginAt)).toEqual([1, 1, 1, 2, 2, 3, 4, 16]);
    for (const size of [16, 20, 24, 32, 40, 48, 64, 256]) {
      const m = marginAt(size);
      for (const r of iconRects(size)) {
        expect(Math.min(r.x0, r.y0)).toBeGreaterThanOrEqual(m);
        expect(Math.max(r.x1, r.y1)).toBeLessThanOrEqual(size - m);
      }
      // The frame keeps the icon's line width, not the inner size's.
      const top = iconRects(size)[0];
      expect((top?.y1 ?? 0) - (top?.y0 ?? 0)).toBe(strokeAt(size));
    }
  });

  it("takes paper and ink from the light theme tokens", () => {
    const paper = lightToken(tokens, "ground");
    const ink = lightToken(tokens, "ink");
    const px = render(16, paper, ink);
    const at = (x: number, y: number) => {
      const i = (y * 16 + x) * 4;
      return [px[i], px[i + 1], px[i + 2], px[i + 3]];
    };
    expect(at(0, 0)).toEqual([...paper, 255]); // the margin
    expect(at(1, 1)).toEqual([...ink, 255]); // the frame's corner
    expect(at(8, 3)).toEqual([...paper, 255]); // inside the section
  });

  it("writes a PNG and an .ico whose directory names each size", () => {
    const paper = lightToken(tokens, "ground");
    const ink = lightToken(tokens, "ink");
    const p = png(16, render(16, paper, ink));
    expect([...p.subarray(1, 4)].map((c) => String.fromCharCode(c)).join("")).toBe("PNG");
    const sizes = [16, 32, 48, 256];
    const file = ico(sizes.map((size) => ({ size, px: render(size, paper, ink) })));
    expect(file.readUInt16LE(2)).toBe(1);
    expect(file.readUInt16LE(4)).toBe(sizes.length);
    expect(sizes.map((_, n) => file[6 + 16 * n])).toEqual([16, 32, 48, 0]);
  });
});
