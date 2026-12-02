// Motion rules (C8.4, ADR-0029, docs/design/MOTION.md): the CSS motion tokens equal
// src/motion/tokens.ts; the reduced-motion values are the same for the OS setting and the
// preview toggle; stylesheets animate transform and opacity only, never with ease-in or
// `all`; hover motion is gated to fine pointers; only src/motion calls element.animate.
import { describe, expect, it } from "vitest";
import {
  DISTANCE,
  DURATION,
  EASE,
  LIFT,
  SCALE_ENTER,
  STAGGER_ROW_MS,
} from "../../src/motion/tokens";
import { policy } from "../../src/engine/policy";
import { listFiles, readText } from "./read";

const TOKENS = readText("src/styles/tokens.css");
const ROOT = TOKENS.slice(0, TOKENS.indexOf("@media (prefers-reduced-motion"));

function declared(name: string, css = ROOT): string {
  const m = new RegExp(`--${name}:\\s*([^;]+);`).exec(css);
  if (m?.[1] === undefined) throw new Error(`--${name} is not declared`);
  return m[1].trim();
}

describe("motion tokens", () => {
  it.each(Object.entries(DURATION))("--dur-%s is %i ms in CSS and JS", (name, ms) => {
    expect(declared(`dur-${name}`)).toBe(`${ms}ms`);
  });

  it("curves, distances and the stagger match", () => {
    expect(declared("ease-out")).toBe(EASE.out);
    expect(declared("ease-in-out")).toBe(EASE.inOut);
    expect(declared("ease-time")).toBe(EASE.time);
    expect(declared("rise")).toBe(`${DISTANCE.rise}px`);
    expect(declared("toast-rise")).toBe(`${DISTANCE.toastRise}px`);
    expect(declared("press-travel")).toBe(`${DISTANCE.pressTravel}px`);
    expect(declared("scale-enter")).toBe(String(SCALE_ENTER));
    expect(declared("stagger-row")).toBe(`${STAGGER_ROW_MS}ms`);
    expect(declared("lift")).toBe(LIFT);
  });

  it("CSS and JS declare the same durations, no more", () => {
    const css = [...ROOT.matchAll(/--dur-([a-z-]+):/g)].map((m) => m[1]).sort();
    expect(css).toEqual(Object.keys(DURATION).sort());
  });
});

describe("reduced motion", () => {
  const body = (re: RegExp) => re.exec(TOKENS)?.[1]?.replace(/\s+/g, " ").trim();
  const media = body(/@media \(prefers-reduced-motion: reduce\) \{\s*:root \{([^}]*)\}/);
  const toggle = body(/:root\[data-motion="reduce"\] \{([^}]*)\}/);

  it("the OS setting and the preview toggle set the same values", () => {
    expect(media).toBeDefined();
    expect(toggle).toBe(media);
  });

  it("removes every distance and keeps the hold timer", () => {
    for (const d of ["rise", "toast-rise", "press-travel"]) {
      expect(declared(d, media ?? "")).toBe("0px");
    }
    expect(declared("scale-enter", media ?? "")).toBe("1");
    expect(declared("lift", media ?? "")).toBe("0%");
    expect(declared("dur-fill", media ?? "")).toBe("0ms");
    expect(media).not.toMatch(/--dur-hold/);
  });
});

describe("stylesheets", () => {
  const sheets = listFiles("src")
    .filter((f) => f.endsWith(".css"))
    .map((f) => [f, readText(f).replace(/\/\*[\s\S]*?\*\//g, "")] as const);

  it.each(sheets)("%s animates transform and opacity only", (_f, css) => {
    for (const m of css.matchAll(/transition(?:-property)?\s*:\s*([^;]+);/g)) {
      for (const part of (m[1] ?? "").split(",")) {
        expect(part.trim().split(/\s+/)[0]).toMatch(/^(transform|opacity|none)$/);
      }
    }
    for (const m of css.matchAll(/@keyframes[^{]+\{([\s\S]*?\})\s*\}/g)) {
      for (const p of (m[1] ?? "").matchAll(/([a-z-]+)\s*:/g)) {
        expect(p[1]).toMatch(/^(transform|opacity)$/);
      }
    }
    expect(css).not.toMatch(/\bease-in\b(?!-out)/);
  });

  it.each(sheets)("%s gates hover motion to fine pointers", (_f, css) => {
    const outside = css.replace(
      /@media \(hover: hover\) and \(pointer: fine\) \{[\s\S]*?\n\}/g,
      "",
    );
    for (const m of outside.matchAll(/:hover[^{]*\{([^}]*)\}/g)) {
      expect(m[1]).not.toMatch(/\btransform\s*:/);
    }
  });
});

describe("micro-interactions (C10.4)", () => {
  const rules = (file: string) =>
    [
      ...readText(file)
        .replace(/\/\*[\s\S]*?\*\//g, "")
        .matchAll(/([^{}]+)\{([^{}]*)\}/g),
    ].map((m) => ({
      selector: (m[1] ?? "").trim(),
      body: m[2] ?? "",
    }));
  /** Transitions here follow a state the user changed; only pointer input animates them. */
  const INPUT_DRIVEN = [
    "src/ui/primitives/controls.css",
    "src/ui/sidebar/sidebar.css",
    "src/ui/detail/tables.css",
  ];
  /** Driven by an event or by time, never by a keystroke: allowed outside the gate. */
  const EVENT_DRIVEN = [/^\.btn-label$/, /^\.btn-load$/];

  it.each(INPUT_DRIVEN)("%s gates its transitions to pointer input", (file) => {
    const animated = rules(file).filter((r) => /transition\s*:/.test(r.body));
    expect(animated.length).toBeGreaterThan(0);
    for (const r of animated) {
      if (EVENT_DRIVEN.some((re) => re.test(r.selector))) continue;
      for (const sel of r.selector.split(","))
        expect(sel.trim(), r.selector).toMatch(/^:root\[data-input="pointer"\] /);
    }
  });

  it("pure movement uses a token reduced motion zeroes; colour changes fade a layer", () => {
    const css = readText("src/ui/primitives/controls.css");
    expect(css).toMatch(/\.switch-thumb \{\s*transition: transform var\(--dur-slide\)/);
    expect(css).toMatch(/\.btn \{\s*transition: transform var\(--dur-press\)/);
    expect(css).not.toMatch(/transition:[^;]*(background|color|border)/);
  });

  it("overlays enter and leave on Base UI's transition attributes (C10.4c)", () => {
    const css = readText("src/ui/primitives/overlays.css");
    for (const cls of ["tip", "pop", 'dialog[role="dialog"]', "scrim", "toast"]) {
      expect(css, cls).toContain(`.${cls}[data-starting-style]`);
      expect(css, cls).toContain(`.${cls}[data-ending-style]`);
    }
    // A tooltip opened by focus or next to an open one shows at once.
    expect(css).toMatch(/\.tip\[data-instant\] \{\s*transition: none;/);
    // The Key popover and the Export dialog open from the keyboard too (Ctrl L, Ctrl E): only
    // pointer input animates them.
    expect(css).toMatch(/:root\[data-input="pointer"\] \.pop \{\s*transition:/);
    expect(css).toMatch(/:root\[data-input="pointer"\] \.dialog\[role="dialog"\],/);
    // Entering content rises by the tokens reduced motion sets to 0.
    expect(css).toMatch(/var\(--toast-rise\)/);
    expect(css).toMatch(/var\(--scale-enter\)/);
  });

  it("the Key popover scales from its trigger, never rising away from it (C10.6f)", () => {
    const css = readText("src/ui/primitives/overlays.css");
    expect(css).toMatch(/\.pop \{\s*transform-origin: var\(--transform-origin\);/);
    const from = /\.pop\[data-starting-style\],\s*\.pop\[data-ending-style\] \{([^}]*)\}/.exec(
      css,
    )?.[1];
    expect(from).toMatch(/transform: scale\(var\(--scale-enter\)\);/);
  });

  it("strata lift away on ease-out: an exit answering a worker event starts at once (C10.6g)", () => {
    const css = readText("src/ui/import/import.css");
    const cover =
      [...css.matchAll(/\.phase-cover \{([^}]*)\}/g)]
        .map((m) => m[1] ?? "")
        .find((body) => body.includes("transition")) ?? "";
    expect(cover).toMatch(/transform var\(--dur-lift\) var\(--ease-out\)/);
    expect(cover).not.toMatch(/ease-in-out/);
    expect(css).toMatch(/animation: excavation-lift var\(--dur-lift\) var\(--ease-out\) forwards;/);
  });

  it("dialogs hang from a fixed top, so content growing inside never moves them (C10.6d)", () => {
    const css = readText("src/ui/primitives/overlays.css");
    const rest = /\.dialog\[role="dialog"\] \{([^}]*)\}/.exec(css)?.[1] ?? "";
    expect(rest).toMatch(/top: var\(--dialog-top\);/);
    expect(rest).toMatch(/transform: translateX\(-50%\);/);
    expect(css).not.toMatch(/translate\(-50%, -50%\)/);
    expect(css).toMatch(/transform: translate\(-50%, var\(--rise\)\);/);
  });

  it("the table sort arrow turns on a token reduced motion zeroes (C10.4d)", () => {
    expect(readText("src/ui/detail/tables.css")).toMatch(
      /\.sort-mark \.icon \{[^}]*transition: transform var\(--dur-slide\)/,
    );
  });

  it("the tab underline slides only after a pointer changed the tab (C10.4b)", () => {
    const css = readText("src/ui/primitives/controls.css");
    expect(css).toMatch(
      /:root\[data-input="pointer"\] \.tabs\[data-slide\] \.tabs-indicator \{\s*transition: transform var\(--dur-slide\)/,
    );
  });
});

it("only src/motion calls element.animate", () => {
  const outside = listFiles("src").filter(
    (f) => /\.(ts|tsx)$/.test(f) && !f.startsWith("src/motion/"),
  );
  for (const f of outside) expect(readText(f), f).not.toMatch(/\.animate\(/);
});

it("the reveal hold in the policy is the --dur-hold token (C9.7b, ADR-0023)", () => {
  expect(policy.reveal.holdMs).toBe(DURATION.hold);
});
