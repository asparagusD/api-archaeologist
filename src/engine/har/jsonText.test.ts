import { describe, expect, it } from "vitest";
import { entries } from "../../../tools/fixtures/harBuilder.ts";
import { firstSyntaxError, lineAndColumn, nestsDeeperThan } from "./jsonText.ts";

const parses = (text: string) => {
  try {
    JSON.parse(text);
    return true;
  } catch {
    return false;
  }
};

const CORPUS = [
  ...["0", "-0", "1.5e+3", "-12E-1", '"a\\u00e9\\n"', "true", "false", "null", "[]", "{}"],
  ...[' { "a" : [ 1 , { "b" : null } ] } ', entries(2).text()],
  ...["01", "1.", ".5", "-", "+1", "1e", "tru", "nul", "[1,]", "{,}", '{"a" 1}', '{"a":}'],
  ...['"\\x"', '"\\u12G4"', '"a\tb"', "[1 2]", "{} {}", "'a'", '{"a":1,}', "[", '"'],
];

describe("firstSyntaxError", () => {
  it("agrees with JSON.parse on which texts are valid", () => {
    for (const text of CORPUS) {
      expect(firstSyntaxError(text) === -1, text).toBe(parses(text));
    }
  });

  it("points at the first offending character, or the end when input runs out", () => {
    expect(firstSyntaxError("[1 2]")).toBe(3);
    expect(firstSyntaxError('{"a": tru}')).toBe(9);
    expect(firstSyntaxError('{"a": [1, ')).toBe(10);
    expect(firstSyntaxError('"abc')).toBe(4);
  });
});

describe("nestsDeeperThan", () => {
  it("counts the root as level 1 and skips brackets in strings and after escapes", () => {
    expect(nestsDeeperThan("[[]]", 2)).toBe(false);
    expect(nestsDeeperThan("[[[]]]", 2)).toBe(true);
    expect(nestsDeeperThan('["\\"[[[["]', 1)).toBe(false);
  });
});

describe("lineAndColumn", () => {
  it("counts \\n, \\r\\n and \\r as line ends", () => {
    expect(lineAndColumn("ab\ncd", 4)).toEqual({ line: 2, column: 2 });
    expect(lineAndColumn("a\r\nb\rc", 5)).toEqual({ line: 3, column: 1 });
    expect(lineAndColumn("abc", 0)).toEqual({ line: 1, column: 1 });
  });
});
