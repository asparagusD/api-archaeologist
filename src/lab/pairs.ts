// The foreground/background token pairs Stratum actually uses, with the WCAG minimum each must
// meet in both themes (C8.2). Read by the contrast test and shown live in the lab.
// Exempt by WCAG and therefore not listed: --ink-3 (disabled text only, 1.4.3 exemption) and
// --rule (decorative hairlines, never grammar).

export interface Pair {
  fg: string;
  bg: string;
  /** 4.5 for text, 3 for non-text (borders, focus ring, grammar strokes, glyphs). */
  min: 4.5 | 3;
  use: string;
}

const TEXT_GROUNDS = ["ground", "surface", "sunken", "accent-wash"];
const pairsOn = (fg: string, grounds: string[], min: 4.5 | 3, use: string): Pair[] =>
  grounds.map((bg) => ({ fg, bg, min, use }));

export const PAIRS: readonly Pair[] = [
  ...pairsOn("ink", TEXT_GROUNDS, 4.5, "text and every grammar stroke"),
  ...pairsOn("ink", ["warn-wash", "error-wash", "info-wash"], 4.5, "text on a defined wash"),
  ...pairsOn("ink-2", TEXT_GROUNDS, 4.5, "secondary text"),
  ...pairsOn("accent", ["ground", "surface"], 4.5, "current tab number"),
  { fg: "accent-ink", bg: "accent", min: 4.5, use: "primary button label" },
  { fg: "accent-ink", bg: "accent-hover", min: 4.5, use: "primary button label, hover" },
  ...["s2", "s3", "s4", "s5"].flatMap((s) =>
    pairsOn(s, ["ground", "surface", "accent-wash"], 4.5, "status digits"),
  ),
  ...["method-tint-post", "method-tint-del"].flatMap((m) =>
    pairsOn(m, ["ground", "surface", "accent-wash"], 4.5, "method word, tinted"),
  ),
  ...pairsOn("ink-border", ["ground", "surface"], 3, "control border"),
  ...pairsOn("accent", ["ground", "surface", "accent-wash", "sunken"], 3, "focus ring"),
  ...pairsOn("ink-2", ["ground", "surface"], 3, "corner marks"),
  { fg: "chrome-close-ink", bg: "chrome-close-hover", min: 3, use: "close glyph, hover" },
];
