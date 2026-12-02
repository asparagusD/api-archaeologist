// Stratum tokens (C8.2, ADR-0026): every colour in src/styles/tokens.css is the handoff's hex
// written in OKLCH (round-tripped at 8 bits), every used pair meets WCAG AA in both themes, the
// non-colour tokens equal the handoff, --ink-3 colours text only in disabled-state rules, no CSS
// outside tokens.css hard-codes a value, and no UI script declares a duration or delay literal.
import { describe, expect, it } from "vitest";
import { contrastRatio, oklchToHex, parseOklch } from "../../src/lab/color";
import { PAIRS } from "../../src/lab/pairs";
import { listFiles, readText } from "./read";

/** design/HANDOFF_SUMMARY.md, Tokens / Colour: [light, dark]. */
const HANDOFF: Record<string, [string, string]> = {
  ground: ["#F3F0E8", "#1C1814"],
  surface: ["#FAF8F3", "#241E19"],
  sunken: ["#EAE5DA", "#16120F"],
  ink: ["#1F1A15", "#ECE5D8"],
  "ink-2": ["#5A5046", "#A89C8A"],
  "ink-3": ["#8F8474", "#6E6254"],
  "ink-border": ["#4A4138", "#BDB1A0"],
  rule: ["#CFC7B8", "#3A322A"],
  accent: ["#B4391B", "#E0704F"],
  "accent-hover": ["#982E14", "#EB8868"],
  "accent-ink": ["#FFF8F2", "#1C1814"],
  "accent-wash": ["#F2E0D6", "#3A241B"],
  s2: ["#2A4B26", "#B5D19A"],
  s3: ["#3C5D78", "#8FB3CF"],
  s4: ["#7A540D", "#D9A53F"],
  s5: ["#7A1F2B", "#F8CDD2"],
  "warn-wash": ["#F4E8CC", "#33291A"],
  "error-wash": ["#F2DCDC", "#36201F"],
  "info-wash": ["#E2E6E6", "#222826"],
  "method-tint-post": ["#5E4716", "#E7C98F"],
  "method-tint-del": ["#6E2A1A", "#ECE5D8"],
  "chrome-close-hover": ["#C42B1C", "#C42B1C"],
  "chrome-close-ink": ["#FFFFFF", "#FFFFFF"],
};

/** Handoff Tokens / Space, radius, borders, sizes; Type. */
const PLAIN: Record<string, string> = {
  "sp-1": "2px",
  "sp-2": "4px",
  "sp-3": "6px",
  "sp-4": "8px",
  "sp-5": "12px",
  "sp-6": "16px",
  "sp-7": "24px",
  "sp-8": "32px",
  "sp-9": "48px",
  "r-control": "2px",
  "r-data": "0",
  "r-round": "50%",
  "bw-hair": "1px",
  "bw-focus": "2px",
  "focus-offset": "2px",
  "focus-offset-tab": "4px",
  "focus-inset": "-2px",
  "fs-caption": "11px",
  "fs-find": "11.5px",
  "fs-data": "12px",
  "fs-ui": "13px",
  "fs-title": "15px",
  "fs-display-s": "20px",
  "fs-display": "28px",
  "fs-endpoint": "30px",
  "size-titlebar": "36px",
  "size-row": "30px",
  "size-row-dense": "26px",
  "size-key": "32px",
  "size-sidebar": "320px",
  "size-sidebar-compact": "280px",
  "size-button": "28px",
  "size-button-sm": "24px",
  "size-chip": "20px",
  "size-chip-sidebar": "24px",
  "size-status-bar": "6px",
  "size-corner-mark": "8px",
  "size-redaction-code": "18px",
  "size-hatch-swatch": "40px",
  "size-hatch-swatch-h": "12px",
  "size-pie-sm": "12px",
  "size-pie": "14px",
  "size-pie-lg": "16px",
  "size-swatch": "8px",
  "size-progress": "8px",
  "size-progress-mini": "22px",
  "size-icon": "14px",
  "size-check": "14px",
  "size-switch-w": "30px",
  "size-switch-h": "16px",
  "size-switch-thumb": "10px",
  "size-switch-travel": "14px",
  "size-seg": "26px",
  "bw-mark": "1.5px",
  "line-width": "1px",
  "dash-on": "4px",
  "dash-off": "3px",
  "dot-on": "1px",
  "dot-off": "2px",
  "hatch-angle": "135deg",
  "hatch-period": "4px",
};

const TOKENS = readText("src/styles/tokens.css");

function declared(name: string): string {
  const m = new RegExp(`--${name}:\\s*([^;]+);`).exec(TOKENS);
  if (m?.[1] === undefined) throw new Error(`--${name} is not declared in tokens.css`);
  return m[1].trim();
}

/** [light, dark] hex of a `light-dark(oklch(...), oklch(...))` token. */
function themed(name: string): [string, string] {
  const m = /^light-dark\(\s*(oklch\([^)]*\))\s*,\s*(oklch\([^)]*\))\s*\)$/.exec(declared(name));
  if (m?.[1] === undefined || m[2] === undefined) throw new Error(`--${name} is not light-dark()`);
  return [oklchToHex(parseOklch(m[1])), oklchToHex(parseOklch(m[2]))];
}

describe("colour tokens", () => {
  it.each(Object.entries(HANDOFF))("--%s is the handoff colour in both themes", (name, hex) => {
    expect(themed(name)).toEqual(hex);
  });

  it.each(PAIRS.map((p) => [`${p.fg} on ${p.bg} (${p.use})`, p] as const))(
    "%s meets WCAG AA in both themes",
    (_label, pair) => {
      const [fgL, fgD] = themed(pair.fg);
      const [bgL, bgD] = themed(pair.bg);
      expect(contrastRatio(fgL, bgL)).toBeGreaterThanOrEqual(pair.min);
      expect(contrastRatio(fgD, bgD)).toBeGreaterThanOrEqual(pair.min);
    },
  );
});

describe("--ink-3 is for disabled text only (WCAG 1.4.3 exemption, src/lab/pairs.ts)", () => {
  // C11.1: axe found line numbers, a Key example word and a loading row set in --ink-3 at about
  // 3:1. Text colour in --ink-3 is allowed only in a rule whose selector names a disabled state.
  const css = listFiles("src")
    .filter((f) => f.endsWith(".css") && !f.startsWith("src/lab/") && f !== "src/styles/tokens.css")
    .map((f) => [f, readText(f)] as const);

  it.each(css)("%s", (_file, text) => {
    const offenders: string[] = [];
    for (const m of text.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
      const selector = (m[1] ?? "").trim();
      if (/(^|[\s;])color:\s*var\(--ink-3\)/.test(m[2] ?? "") && !/disabled/.test(selector))
        offenders.push(selector);
    }
    expect(offenders).toEqual([]);
  });
});

describe("plain tokens", () => {
  it.each(Object.entries(PLAIN))("--%s is %s", (name, value) => {
    expect(declared(name)).toBe(value);
  });

  it("draws the line grammar from the dash, dot and hatch tokens, never CSS dashed/dotted", () => {
    for (const p of ["pattern-dash-x", "pattern-dash-y", "pattern-dot-x", "pattern-dot-y"]) {
      expect(declared(p)).toMatch(/var\(--(dash|dot)-on\)/);
    }
    expect(declared("pattern-hatch")).toMatch(
      /^repeating-linear-gradient\(\s*var\(--hatch-angle\)/,
    );
  });
});

describe("tokens only", () => {
  const css = listFiles("src")
    .filter((f) => f.endsWith(".css") && !f.endsWith("styles/tokens.css"))
    .map((f) => [f, readText(f)] as const);

  it("finds the stylesheets", () => {
    expect(css.map(([f]) => f)).toContain("src/styles/index.css");
  });

  it.each(css)("%s has no colour literal, px, ms, % radius or dashed/dotted border", (_f, text) => {
    const code = text.replace(/\/\*[\s\S]*?\*\//g, "");
    expect(code).not.toMatch(/#[0-9a-f]{3,8}\b|\b(rgba?|hsla?|oklch|oklab|lab|lch)\(/i);
    expect(code).not.toMatch(/\d(px|ms)\b|\d\s*s\b/);
    expect(code).not.toMatch(/border-radius:\s*[\d.]+%/);
    expect(code).not.toMatch(/\b(dashed|dotted)\b/);
  });

  // Gate G6: durations and delays the UI waits for live in src/motion (timing.ts, tokens.ts);
  // the engine's policy owns its own thresholds. The download revoke delay is browser plumbing.
  const PLUMBING = ["src/platform/browser.ts"];
  const scripts = listFiles("src").filter(
    (f) =>
      /\.(ts|tsx)$/.test(f) &&
      !/\.(test|fake)\.tsx?$/.test(f) &&
      !f.startsWith("src/motion/") &&
      !f.startsWith("src/engine/") &&
      !PLUMBING.includes(f),
  );

  it.each(scripts)("%s declares no duration or delay literal", (f) => {
    const code = readText(f);
    expect(code).not.toMatch(/_MS\s*=\s*\d/);
    expect(code).not.toMatch(/setTimeout\([^;]*,\s*\d[\d_]*\s*\)/);
    expect(code).not.toMatch(/\bstep\([^;]*,\s*\d{2,}\)/);
  });
});
