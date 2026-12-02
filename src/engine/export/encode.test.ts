import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { mdCell, mdCellCode, mdCode, mdFence, mdText } from "./encode.ts";

/**
 * Pipes that split a GFM table row: those not directly after a backslash (cmark-gfm rule).
 * Walks UTF-16 code units: indexing code points against `row[i - 1]` misreads rows with astral
 * characters (DEBUG_LOG C7.3a).
 */
function splitting(row: string): number {
  let n = 0;
  for (let i = 0; i < row.length; i++) if (row[i] === "|" && row[i - 1] !== "\\") n++;
  return n;
}

it("counts splitting pipes after astral characters (regression)", () => {
  expect(splitting(`| ${["\u{10000}", "\\", ""].map(mdCell).join(" | ")} |`)).toBe(4);
});

/** The content of a code span as CommonMark reads it: inside the fences, one pad space each side stripped. */
function readSpan(span: string): string {
  const fence = /^`+/.exec(span)?.[0] ?? "";
  expect(span.endsWith(fence)).toBe(true);
  const inner = span.slice(fence.length, span.length - fence.length);
  for (const run of inner.match(/`+/g) ?? []) expect(run.length).not.toBe(fence.length);
  return inner.startsWith(" ") && inner.endsWith(" ") && !/^ *$/.test(inner)
    ? inner.slice(1, -1)
    : inner;
}

const HOSTILE = [
  "<script>alert(1)</script>",
  "<img src=x onerror=alert(1)>",
  "# heading",
  "## Endpoints",
  "1. list",
  "- item",
  "> quote",
  "*em* _em_ **b**",
  "[link](http://x)",
  "![img](x)",
  "a | b",
  "`code`",
  "``` fence",
  "\\",
  "&amp; &#x3c;",
  "a\nb",
  "x\r\n## y",
  "~~~",
  "   indented",
  "<!-- c -->",
];

describe("mdText (inline text)", () => {
  it("makes HTML angle brackets and ampersands entities, so no tag survives", () => {
    for (const s of HOSTILE) expect(mdText(s)).not.toMatch(/[<>]|&(?!(amp|lt|gt);)/);
    expect(mdText("<b>&</b>")).toBe("&lt;b&gt;&amp;&lt;/b&gt;");
  });

  it("escapes Markdown punctuation and joins lines, so no block or inline structure starts", () => {
    expect(mdText("# h")).toBe("\\# h");
    expect(mdText("*a* [b](c) `d` | e")).toBe("\\*a\\* \\[b\\]\\(c\\) \\`d\\` \\| e");
    expect(mdText("a\nb\r\nc")).toBe("a b c");
    expect(mdText("\\")).toBe("\\\\");
  });
});

describe("mdCell (table cell text)", () => {
  it("keeps the number of splitting pipes in a row for any content (property)", () => {
    fc.assert(
      fc.property(
        fc.array(fc.string({ unit: "binary" }), { minLength: 1, maxLength: 4 }),
        (cells) => {
          const row = `| ${cells.map(mdCell).join(" | ")} |`;
          expect(splitting(row)).toBe(cells.length + 1);
          expect(row).not.toContain("\n");
        },
      ),
      { numRuns: 300 },
    );
    for (const s of HOSTILE) expect(splitting(`| ${mdCell(s)} |`)).toBe(2);
  });

  it("writes an empty value visibly", () => {
    expect(mdCell("")).toBe("(empty)");
  });
});

describe("mdCode and mdCellCode (inline code)", () => {
  it("uses a fence longer than any backtick run and reads back unchanged (property)", () => {
    fc.assert(
      fc.property(fc.string({ unit: "binary", minLength: 1 }), (s) => {
        const text = s.replace(/[\r\n]/g, " ");
        fc.pre(text.trim() !== "" || !text.includes("`"));
        const span = mdCode(text);
        expect(readSpan(span)).toBe(text);
        const runs = text.match(/`+/g) ?? [];
        const fence = /^`+/.exec(span)?.[0].length ?? 0;
        for (const r of runs) expect(fence).toBeGreaterThan(r.length);
      }),
      { numRuns: 500 },
    );
    expect(mdCode("a``b")).toBe("```a``b```");
    expect(mdCode("`x")).toBe("`` `x ``");
  });

  it("joins lines and writes an empty value visibly", () => {
    expect(mdCode("a\nb")).toBe("`a b`");
    expect(mdCode("")).toBe("(empty)");
  });

  it("escapes pipes inside a code span in a table cell", () => {
    expect(mdCellCode("a|b")).toBe("`a\\|b`");
    for (const s of HOSTILE) expect(splitting(`| ${mdCellCode(s)} |`)).toBe(2);
  });
});

describe("mdFence (fenced code block)", () => {
  it("uses a fence longer than any backtick run, so the content reads back whole (property)", () => {
    fc.assert(
      fc.property(fc.string({ unit: "binary" }), (s) => {
        const block = mdFence(s, "text");
        const lines = block.split("\n");
        const fence = lines[0]?.replace(/text$/, "") ?? "";
        expect(fence).toMatch(/^`{3,}$/);
        for (const r of s.match(/`+/g) ?? []) expect(fence.length).toBeGreaterThan(r.length);
        const close = lines.indexOf(fence, 1);
        expect(close).toBe(lines.length - 2); // the closing fence, then the final newline
        expect(lines.slice(1, close).join("\n")).toBe(s.replace(/\r\n?/g, "\n"));
      }),
      { numRuns: 500 },
    );
  });

  it("keeps an info string only from the engine's own list", () => {
    expect(mdFence("{}", "json").startsWith("```json\n")).toBe(true);
  });
});
