import { describe, expect, it } from "vitest";
import { bodyLines, jsonLines, textLines, type Line } from "./jsonLines";

const text = (lines: readonly Line[] | null) =>
  lines === null
    ? null
    : lines.map((l) => " ".repeat(l.indent * 2) + l.tokens.map((t) => t.text).join(""));

describe("jsonLines: lossless pretty-printing by token (A15)", () => {
  it("keeps a 20-digit integer, 1.0, exponents and -0 exactly as written", () => {
    const out = text(jsonLines('{"big":12345678901234567890,"f":1.0,"e":1E+2,"z":-0}'));
    expect(out).toEqual([
      "{",
      '  "big": 12345678901234567890,',
      '  "f": 1.0,',
      '  "e": 1E+2,',
      '  "z": -0',
      "}",
    ]);
  });

  it("keeps string escapes and duplicate keys as captured", () => {
    expect(text(jsonLines('{"a":"x\\"y\\u00e9","a":2}'))).toEqual([
      "{",
      '  "a": "x\\"y\\u00e9",',
      '  "a": 2',
      "}",
    ]);
  });

  it("indents nested containers and keeps empty ones inline", () => {
    expect(text(jsonLines('[{"a":[]},{},[1,[2]],true,null]'))).toEqual([
      "[",
      "  {",
      '    "a": []',
      "  },",
      "  {},",
      "  [",
      "    1,",
      "    [",
      "      2",
      "    ]",
      "  ],",
      "  true,",
      "  null",
      "]",
    ]);
  });

  it("labels tokens: keys, strings, numbers, literals, punctuation; withheld strings apart", () => {
    const lines = jsonLines('{"k":"v","n":1,"t":true,"s":"[REDACTED]"}');
    expect(lines?.[1]?.tokens.map((t) => t.kind)).toEqual([
      "key",
      "punct",
      "space",
      "string",
      "punct",
    ]);
    expect(lines?.[2]?.tokens[3]?.kind).toBe("number");
    expect(lines?.[3]?.tokens[3]?.kind).toBe("literal");
    expect(lines?.[4]?.tokens[3]?.kind).toBe("withheld");
  });

  it("returns null for malformed JSON, so the caller shows the text as captured", () => {
    for (const bad of [
      '{"a":',
      '{"a" 1}',
      "[1,,2]",
      "{'a':1}",
      '"open',
      "01",
      "1.",
      "tru",
      "[1] 2",
      "",
    ])
      expect(jsonLines(bad), bad).toBeNull();
  });

  it("is linear on a long flat array and a deep nest within the engine's depth limit", () => {
    const flat = `[${Array.from({ length: 50_000 }, (_, i) => String(i)).join(",")}]`;
    expect(jsonLines(flat)?.length).toBe(50_002);
    const deep = "[".repeat(64) + "]".repeat(64);
    expect(jsonLines(deep)?.length).toBe(127);
  });
});

describe("textLines and bodyLines", () => {
  it("splits text on any line break and marks [REDACTED] as withheld inside a line", () => {
    const lines = textLines("a=1\r\nkey=[REDACTED]&b=2\nlast");
    expect(text(lines)).toEqual(["a=1", "key=[REDACTED]&b=2", "last"]);
    expect(lines[1]?.tokens.map((t) => t.kind)).toEqual(["text", "withheld", "text"]);
  });

  it("formats JSON media types by token and falls back to the captured text when malformed", () => {
    expect(bodyLines('{"a":1}', "application/json").formatted).toBe(true);
    const bad = bodyLines('{"a":1', "application/json");
    expect(bad.formatted).toBe(false);
    expect(text(bad.lines)).toEqual(['{"a":1']);
    expect(bodyLines("<p>hi</p>", "text/html").formatted).toBe(false);
  });

  it("shows control and bidi characters as visible marks, never raw", () => {
    const lines = textLines("a‮b\u0007c");
    expect(text(lines)).toEqual(["a�b�c"]);
  });
});
