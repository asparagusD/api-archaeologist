// Layout invariants from critique round 2 (C10.7) that a screenshot alone would not hold:
// each is a CSS shape the handoff artboards draw and a regression would silently undo.
import { describe, expect, it } from "vitest";
import { readText } from "./read";

const rule = (css: string, selector: string): string => {
  const at = css.indexOf(`\n${selector} {`);
  if (at < 0) return "";
  return css.slice(at, css.indexOf("}", at));
};

describe("critique round 2 layout (C10.7)", () => {
  it("Overview claims share one evidence column and one count column (S03a, G6)", () => {
    // Chips of different widths left the "k of n" counts ragged (G6 sign-off): each gets its own
    // column, chips left-aligned, counts right-aligned.
    const css = readText("src/ui/detail/detail.css");
    expect(rule(css, ".claims")).toMatch(/grid-template-columns: minmax\(0, 1fr\) auto auto;/);
    expect(rule(css, ".claim")).toMatch(/grid-template-columns: subgrid;/);
    expect(rule(css, ".claim-ev")).toMatch(/display: contents;/);
    expect(rule(css, ".claim-ev > .chip")).toMatch(/justify-self: start;/);
    expect(rule(css, ".claim-ev > .claim-support")).toMatch(/justify-self: end;/);
  });

  it("the template's note takes only its own line, centred on its chip (G6)", () => {
    const note = rule(readText("src/ui/detail/detail.css"), ".recon-note");
    expect(note).not.toMatch(/min-block-size/);
    expect(note).toMatch(/align-items: center;/);
  });

  it("the readout's status distribution bar has the artboard's fixed width (S03a)", () => {
    const css = readText("src/ui/detail/detail.css");
    expect(rule(css, ".readout-status-line .status-bar")).toMatch(
      /flex: 0 0 var\(--size-status-dist\);/,
    );
    expect(readText("src/styles/tokens.css")).toMatch(/--size-status-dist: 120px;/);
  });

  it("an open or pressed toggle keeps its ink fill under the pointer (S05a, C10.7j)", () => {
    // .btn:hover:not(:disabled) is (0,3,0): the open state needs the same weight, later.
    const css = readText("src/ui/primitives/controls.css");
    const hover = css.indexOf(".btn:hover:not(:disabled)");
    const open = css.indexOf(".btn.btn-secondary[data-popup-open] {");
    expect(css).toContain('.btn.btn-secondary[aria-pressed="true"],');
    expect(open).toBeGreaterThan(hover);
  });

  it("a header or parameter name stays on one line (row rhythm, C10.7k)", () => {
    expect(rule(readText("src/ui/detail/tables.css"), ".cell-name")).toMatch(
      /white-space: nowrap;/,
    );
  });
});

describe("gate G6 sign-off fixes (C10.8)", () => {
  it("the compact layout drops the FIRST column, so tables fit the detail column (M01)", () => {
    const css = readText("src/ui/detail/tables.css");
    expect(css).toMatch(
      /@container style\(--sidebar-default: var\(--size-sidebar-compact\)\) \{\s*\.data-table \[data-col="first"\] \{\s*display: none;/,
    );
  });

  it("the endpoint title breaks between path segments, never at a hyphen inside one", () => {
    const css = readText("src/ui/detail/detail.css");
    expect(rule(css, ".detail-template .endpoint-path > span")).toMatch(/display: inline-block;/);
  });

  it("corner marks sit inside the frame with a gap, so ink 2 never lies on the ink frame", () => {
    // On the frame (-1 px) the ink-2 mark only lightened the corner: invisible (G6 sign-off).
    const css = readText("src/ui/primitives/overlays.css");
    for (const c of ["tl", "tr", "bl", "br"]) {
      expect(rule(css, `.corner-${c}`)).toMatch(/var\(--corner-inset\)/);
      expect(rule(css, `.corner-${c}`)).not.toMatch(/\* -1\)/);
    }
    expect(readText("src/styles/tokens.css")).toMatch(/--corner-inset: var\(--sp-1\);/);
  });

  it("below 1280 the Key strip drops its Ctrl L hint, so the status line has room (M01, G6)", () => {
    // The title bar's Key button already shows Ctrl L; at 1024 the status cut to "Opened: 6 en…".
    expect(readText("src/ui/shell/shell.css")).toMatch(
      /@container style\(--sidebar-default: var\(--size-sidebar-compact\)\) \{\s*\.shell-key-hint \{\s*display: none;/,
    );
  });
});
