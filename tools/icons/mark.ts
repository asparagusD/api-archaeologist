// The app icon (C11.6b; handoff "App icon for the executable and installer: drawn from the app
// mark"): the title-bar section mark (src/ui/shell/TitleBar.tsx, a 16-unit grid) drawn exactly
// at each icon size instead of resampled. Lines stay 1 px up to 32 px and are size/32 above
// (docs/design/SYSTEM.md, "Section mark"), rounded to whole pixels so every edge is crisp
// (48 px rounds 1.5 up to 2 on purpose); lengths and fills scale with the size. The icon is a
// light paper square with the mark inset by a paper margin: on a dark taskbar the paper edge
// carries the square, on a light one the ink frame just inside it does. One version serves both
// OS themes, as an exe icon cannot follow the theme. Colours come from tokens.css. Pure: no file
// access.
import { deflateSync, crc32 } from "node:zlib";

export interface Rect {
  readonly x0: number;
  readonly y0: number;
  readonly x1: number;
  readonly y1: number;
}

/** The mark's rectangles on the 16-unit grid, as TitleBar.tsx draws them. */
export const GRID: readonly Rect[] = [
  { x0: 0, y0: 0, x1: 16, y1: 1 }, // top frame
  { x0: 0, y0: 0, x1: 1, y1: 16 }, // left frame
  { x0: 15, y0: 0, x1: 16, y1: 10 }, // right frame, above the cut
  { x0: 1, y0: 6, x1: 7, y1: 7 }, // upper stratum boundary
  { x0: 6, y0: 6, x1: 7, y1: 10 }, // the step
  { x0: 6, y0: 9, x1: 15, y1: 10 }, // lower stratum boundary
  { x0: 9, y0: 11, x1: 16, y1: 12 }, // raised block (fill)
  { x0: 0, y0: 12, x1: 16, y1: 16 }, // base layer (fill)
];

/** Line width in pixels at a size: 1 up to 32 px, size/32 above, whole pixels. */
export function strokeAt(size: number): number {
  return size <= 32 ? 1 : Math.max(1, Math.round(size / 32));
}

/**
 * The mark's rectangles in pixels at a size. A grid value that is the far edge of a 1-unit line
 * becomes that line's start plus the stroke, so lines keep their width while fills and lengths
 * scale. At 16 px this is the grid itself.
 */
export function markRects(size: number, stroke = strokeAt(size)): Rect[] {
  const s = stroke;
  const g = (v: number) => Math.round((v * size) / 16);
  const x: Record<number, number> = {
    0: 0,
    1: s,
    6: g(6),
    7: g(6) + s,
    9: g(9),
    15: size - s,
    16: size,
  };
  const y: Record<number, number> = {
    0: 0,
    1: s,
    6: g(6),
    7: g(6) + s,
    9: g(9),
    10: g(9) + s,
    11: g(11),
    12: g(12),
    16: size,
  };
  const at = (map: Record<number, number>, v: number) => {
    const p = map[v];
    if (p === undefined) throw new Error(`no mapping for grid value ${String(v)}`);
    return p;
  };
  return GRID.map((r) => ({
    x0: at(x, r.x0),
    y0: at(y, r.y0),
    x1: at(x, r.x1),
    y1: at(y, r.y1),
  }));
}

/** Paper margin around the mark in an icon: 1 px up to 31 px, then size/16, whole pixels. */
export function marginAt(size: number): number {
  return Math.max(1, Math.floor(size / 16));
}

/** The mark's rectangles inside an icon of a size: inset by the margin, lines at the icon's
 *  stroke width. */
export function iconRects(size: number): Rect[] {
  const m = marginAt(size);
  return markRects(size - 2 * m, strokeAt(size)).map((r) => ({
    x0: r.x0 + m,
    y0: r.y0 + m,
    x1: r.x1 + m,
    y1: r.y1 + m,
  }));
}

export type Rgb = readonly [number, number, number];

/** sRGB of an `oklch(L% C h)` value (CSS Color 4 conversion). */
export function oklchToRgb(l: number, c: number, h: number): Rgb {
  const L = l / 100;
  const a = c * Math.cos((h * Math.PI) / 180);
  const b = c * Math.sin((h * Math.PI) / 180);
  const l3 = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m3 = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s3 = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  const lin = [
    4.0767416621 * l3 - 3.3077115913 * m3 + 0.2309699292 * s3,
    -1.2684380046 * l3 + 2.6097574011 * m3 - 0.3413193965 * s3,
    -0.0041960863 * l3 - 0.7034186147 * m3 + 1.707614701 * s3,
  ];
  const enc = (v: number) => {
    const x = Math.min(1, Math.max(0, v));
    return Math.round(255 * (x <= 0.0031308 ? 12.92 * x : 1.055 * x ** (1 / 2.4) - 0.055));
  };
  return [enc(lin[0] ?? 0), enc(lin[1] ?? 0), enc(lin[2] ?? 0)];
}

/** The light-theme value of a `--name: light-dark(oklch(…), oklch(…))` token in tokens.css. */
export function lightToken(css: string, name: string): Rgb {
  const re = new RegExp(
    `--${name}:\\s*light-dark\\(oklch\\(([\\d.]+)%\\s+([\\d.]+)\\s+([\\d.]+)\\)`,
  );
  const m = re.exec(css);
  if (m === null) throw new Error(`token --${name} not found as light-dark(oklch(...))`);
  return oklchToRgb(Number(m[1]), Number(m[2]), Number(m[3]));
}

/** RGBA pixels of the icon at a size: paper square, ink mark inset by the margin. */
export function render(size: number, paper: Rgb, ink: Rgb): Uint8Array {
  const px = new Uint8Array(size * size * 4);
  const fill = (r: Rect, c: Rgb) => {
    for (let yy = r.y0; yy < r.y1; yy++)
      for (let xx = r.x0; xx < r.x1; xx++) {
        const i = (yy * size + xx) * 4;
        px[i] = c[0];
        px[i + 1] = c[1];
        px[i + 2] = c[2];
        px[i + 3] = 255;
      }
  };
  fill({ x0: 0, y0: 0, x1: size, y1: size }, paper);
  for (const r of iconRects(size)) fill(r, ink);
  return px;
}

/** A PNG (8-bit RGBA, no filter) of RGBA pixels. */
export function png(size: number, px: Uint8Array): Buffer {
  const chunk = (type: string, data: Buffer) => {
    const len = Buffer.alloc(4);
    len.writeUInt32BE(data.length);
    const td = Buffer.concat([Buffer.from(type, "ascii"), data]);
    const crc = Buffer.alloc(4);
    crc.writeUInt32BE(crc32(td));
    return Buffer.concat([len, td, crc]);
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  const raw = Buffer.alloc(size * (size * 4 + 1));
  for (let y = 0; y < size; y++) {
    raw[y * (size * 4 + 1)] = 0;
    Buffer.from(px.buffer, px.byteOffset + y * size * 4, size * 4).copy(
      raw,
      y * (size * 4 + 1) + 1,
    );
  }
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", ihdr),
    chunk("IDAT", deflateSync(raw, { level: 9 })),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

/** A 32-bit BMP icon image (bottom-up BGRA plus an all-zero AND mask) for sizes below 256. */
function dib(size: number, px: Uint8Array): Buffer {
  const head = Buffer.alloc(40);
  head.writeUInt32LE(40, 0);
  head.writeInt32LE(size, 4);
  head.writeInt32LE(size * 2, 8); // XOR and AND masks
  head.writeUInt16LE(1, 12);
  head.writeUInt16LE(32, 14);
  const xor = Buffer.alloc(size * size * 4);
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const s = (y * size + x) * 4;
      const d = ((size - 1 - y) * size + x) * 4;
      xor[d] = px[s + 2] ?? 0;
      xor[d + 1] = px[s + 1] ?? 0;
      xor[d + 2] = px[s] ?? 0;
      xor[d + 3] = px[s + 3] ?? 0;
    }
  const and = Buffer.alloc(Math.ceil(size / 32) * 4 * size);
  return Buffer.concat([head, xor, and]);
}

/** A Windows .ico holding each size: BMP entries below 256, PNG at 256. */
export function ico(images: readonly { size: number; px: Uint8Array }[]): Buffer {
  const data = images.map((i) => (i.size >= 256 ? png(i.size, i.px) : dib(i.size, i.px)));
  const head = Buffer.alloc(6);
  head.writeUInt16LE(1, 2);
  head.writeUInt16LE(images.length, 4);
  let offset = 6 + 16 * images.length;
  const dir = images.map((img, n) => {
    const e = Buffer.alloc(16);
    const d = data[n] ?? Buffer.alloc(0);
    e[0] = img.size >= 256 ? 0 : img.size;
    e[1] = img.size >= 256 ? 0 : img.size;
    e.writeUInt16LE(1, 4);
    e.writeUInt16LE(32, 6);
    e.writeUInt32LE(d.length, 8);
    e.writeUInt32LE(offset, 12);
    offset += d.length;
    return e;
  });
  return Buffer.concat([head, ...dir, ...data]);
}
