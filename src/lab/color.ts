// Colour maths for the development lab and the token tests (C8.2): OKLCH <-> sRGB hex (Björn
// Ottosson's OKLab matrices, CSS Color 4) and WCAG 2 contrast. Pure functions, no DOM.

export interface Oklch {
  /** Lightness 0..1. */
  l: number;
  c: number;
  /** Hue in degrees. */
  h: number;
  alpha: number;
}

const OKLCH_RE =
  /^oklch\(\s*([\d.]+)(%?)\s+([\d.]+)\s+([\d.]+)(?:deg)?\s*(?:\/\s*([\d.]+)(%?))?\s*\)$/;

/** Parse `oklch(L% C H [/ A])`; throws on anything else. */
export function parseOklch(text: string): Oklch {
  const m = OKLCH_RE.exec(text.trim());
  if (m === null) throw new Error(`not an oklch() colour: ${text}`);
  const [, l, lPct, c, h, a, aPct] = m;
  const lightness = Number(l) / (lPct === "%" ? 100 : 1);
  const alpha = a === undefined ? 1 : Number(a) / (aPct === "%" ? 100 : 1);
  return { l: lightness, c: Number(c), h: Number(h), alpha };
}

/** `oklch(L% C H [/ A])` with enough precision to round-trip an 8-bit sRGB colour. */
export function formatOklch({ l, c, h, alpha }: Oklch): string {
  const base = `${(l * 100).toFixed(2)}% ${c.toFixed(4)} ${(c < 0.0001 ? 0 : h).toFixed(2)}`;
  return alpha < 1 ? `oklch(${base} / ${alpha})` : `oklch(${base})`;
}

const toLinear = (v: number): number => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
const toGamma = (v: number): number =>
  v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055;

function hexToRgb(hex: string): [number, number, number] {
  const m = /^#([0-9a-f]{6})$/i.exec(hex);
  if (m?.[1] === undefined) throw new Error(`not a #RRGGBB colour: ${hex}`);
  const n = Number.parseInt(m[1], 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => v / 255) as [number, number, number];
}

export function hexToOklch(hex: string): Oklch {
  const [r, g, b] = hexToRgb(hex).map(toLinear) as [number, number, number];
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  const L = 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s;
  const A = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s;
  const B = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
  const h = (Math.atan2(B, A) * 180) / Math.PI;
  return { l: L, c: Math.hypot(A, B), h: h < 0 ? h + 360 : h, alpha: 1 };
}

/** Linear sRGB channels of an OKLCH colour (alpha ignored). */
function oklchToLinear({ l: L, c, h }: Oklch): [number, number, number] {
  const A = c * Math.cos((h * Math.PI) / 180);
  const B = c * Math.sin((h * Math.PI) / 180);
  const l = (L + 0.3963377774 * A + 0.2158037573 * B) ** 3;
  const m = (L - 0.1055613458 * A - 0.0638541728 * B) ** 3;
  const s = (L - 0.0894841775 * A - 1.291485548 * B) ** 3;
  return [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  ];
}

export function oklchToHex(color: Oklch): string {
  const hex = oklchToLinear(color)
    .map((v) => Math.round(Math.min(1, Math.max(0, toGamma(v))) * 255))
    .map((v) => v.toString(16).padStart(2, "0"))
    .join("");
  return `#${hex.toUpperCase()}`;
}

/** WCAG 2 relative luminance of an opaque `#RRGGBB` colour. */
export function luminance(hex: string): number {
  const [r, g, b] = hexToRgb(hex).map(toLinear) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** WCAG 2 contrast ratio between two opaque colours, 1..21. */
export function contrastRatio(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (hi + 0.05) / (lo + 0.05);
}
