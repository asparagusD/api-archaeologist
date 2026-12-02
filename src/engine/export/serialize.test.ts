import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { parse } from "yaml";
import { toJson, toYaml } from "./serialize.ts";

/** What a reader gets after the text is written as UTF-8 and read back. */
const throughBytes = (text: string) => new TextDecoder().decode(new TextEncoder().encode(text));
const fromJson = (text: string): unknown => JSON.parse(throughBytes(text));
const fromYaml12 = (text: string): unknown =>
  parse(throughBytes(text), { version: "1.2", uniqueKeys: true, maxAliasCount: 0 });
const fromYaml11 = (text: string): unknown =>
  parse(throughBytes(text), { version: "1.1", uniqueKeys: true, maxAliasCount: 0 });

/** A null-prototype map, as the builders make for capture keys. */
function keyed(entries: Iterable<readonly [string, unknown]>): Record<string, unknown> {
  const out = Object.create(null) as Record<string, unknown>;
  for (const [k, v] of entries) out[k] = v;
  return out;
}

/** Names that are YAML or JSON syntax, YAML 1.1 or 1.2 scalars, or awkward Unicode. */
const HOSTILE = [
  "yes",
  "no",
  "on",
  "off",
  "y",
  "n",
  "true",
  "False",
  "null",
  "Null",
  "~",
  "",
  "1",
  "0",
  "-1",
  "01",
  "0x1F",
  "0o17",
  "1e3",
  "1_000",
  ".inf",
  "-.Inf",
  ".nan",
  "12:30",
  "2026-12-02",
  "-",
  "- a",
  "? x",
  "a: b",
  "a #b",
  "#x",
  "&a",
  "*a",
  "!x",
  "!!str",
  "|",
  ">",
  "---",
  "...",
  "%YAML",
  "@x",
  "`x",
  "'q",
  '"q',
  "{a}",
  "[a]",
  "a,b",
  "<<",
  "=",
  "__proto__",
  "constructor",
  " lead",
  "trail ",
  "\\",
  "a\\nb",
  "\ud800",
  "x\udfffy",
  "é",
  "漢字",
  "🙂",
  "אב",
  "\u{1f468}‍\u{1f469}",
];

describe("toJson", () => {
  it("parses back to the same object, two-space indented with a final newline", () => {
    const doc = { openapi: "3.1.0", info: { title: "t", version: "0" }, paths: keyed([]) };
    const text = toJson(doc);
    expect(fromJson(text)).toEqual(doc);
    expect(text.endsWith("}\n")).toBe(true);
    expect(text.split("\n")[1]).toBe('  "openapi": "3.1.0",');
  });

  it("keeps the builder's key order, so the same document gives the same bytes", () => {
    const a = toJson({ z: 1, a: { y: 2, b: 3 } });
    expect(a).toBe(toJson({ z: 1, a: { y: 2, b: 3 } }));
    expect(Object.keys(JSON.parse(a) as object)).toEqual(["z", "a"]);
  });
});

describe("toYaml", () => {
  it("parses back to an object deeply equal to the JSON one", () => {
    const doc = { openapi: "3.1.0", paths: keyed([["/a/{id}", { get: { responses: {} } }]]) };
    expect(fromYaml12(toYaml(doc))).toEqual(fromJson(toJson(doc)));
  });

  it("writes no anchors or aliases, even for an object used twice", () => {
    const shared = { type: "string" };
    const doc = { a: shared, b: [shared, shared] };
    const text = toYaml(doc);
    expect(text).not.toMatch(/[&*]a\d/);
    expect(fromYaml12(text)).toEqual({ a: shared, b: [shared, shared] });
  });
});

describe("hostile names and values survive both formats (SPEC §5.4, T2, T7)", () => {
  const doc = {
    names: keyed(HOSTILE.map((k) => [k, k])),
    list: HOSTILE,
    parameters: HOSTILE.map((name) => ({ name, in: "query" })),
  };
  const expected = fromJson(toJson(doc));

  it("JSON keeps every name and value", () => {
    expect(Object.keys(expected as object)).toEqual(["names", "list", "parameters"]);
    expect((expected as { list: unknown }).list).toEqual(HOSTILE);
  });

  it("YAML read as 1.2 equals the JSON", () => {
    expect(fromYaml12(toYaml(doc))).toEqual(expected);
  });

  it("YAML read as 1.1 (older tools) equals the JSON too", () => {
    expect(fromYaml11(toYaml(doc))).toEqual(expected);
  });

  it("keeps __proto__ as a literal key and the prototype clean", () => {
    const back = fromYaml12(toYaml(doc)) as { names: Record<string, unknown> };
    expect(Object.prototype.hasOwnProperty.call(back.names, "__proto__")).toBe(true);
    expect(({} as Record<string, unknown>)["x"]).toBeUndefined();
  });

  it("keeps very long strings whole, unfolded", () => {
    const long = "ab ".repeat(400_000) + "🙂";
    const text = toYaml({ long });
    expect(fromYaml12(text)).toEqual({ long });
    expect(text.split("\n").length).toBe(2);
    expect(fromJson(toJson({ long }))).toEqual({ long });
  });

  it("round-trips any string as a key and a value (property)", () => {
    fc.assert(
      fc.property(
        fc.array(fc.tuple(fc.string({ unit: "binary" }), fc.string({ unit: "binary" })), {
          maxLength: 8,
        }),
        (pairs) => {
          const d = { m: keyed(pairs), l: pairs.map(([k, v]) => ({ k, v })) };
          const want = fromJson(toJson(d));
          expect(fromYaml12(toYaml(d))).toEqual(want);
          expect(fromYaml11(toYaml(d))).toEqual(want);
        },
      ),
      { numRuns: 300 },
    );
  });
});

describe("encoder failures carry no content (untrusted-input rule 7)", () => {
  it("throws a fixed message when the document cannot be written", () => {
    const cyclic: Record<string, unknown> = { secret: "CANARY-encode" };
    cyclic.self = cyclic;
    for (const encode of [toJson, toYaml]) {
      let message = "";
      try {
        encode(cyclic);
      } catch (e) {
        message = String((e as Error).message) + String((e as Error).stack);
      }
      expect(message).toMatch(/^(json|yaml)-encode-failed/);
      expect(message).not.toContain("CANARY");
    }
  });
});
