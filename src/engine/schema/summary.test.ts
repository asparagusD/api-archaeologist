import { describe, expect, it } from "vitest";
import { entryIdFromPosition, type EntryId } from "../model/ids.ts";
import { policy } from "../policy.ts";
import { empty, merge, summarize, type SummaryLimits, type TypeSummary } from "./summary.ts";

const id = (n: number): EntryId => entryIdFromPosition(n - 1);
const fold = (bodies: readonly string[], limits?: SummaryLimits): TypeSummary =>
  bodies.reduce<TypeSummary>(
    (acc, text, i) => merge(acc, summarize(JSON.parse(text), id(i + 1), limits), limits),
    empty(),
  );
const prop = (s: TypeSummary | undefined, ...path: string[]): TypeSummary => {
  let node = s;
  for (const name of path) node = node?.object?.properties.get(name)?.summary;
  if (node === undefined) throw new Error("no such property");
  return node;
};
const small: SummaryLimits = { maxDepth: 3, maxArrayElements: 2, maxProperties: 2 };

describe("summarize and merge (ADR-0006, SPEC F6)", () => {
  it("folds the two-sample example: active present in 1 of 2, from 2 distinct bodies", () => {
    const s = fold(['{"id":1,"name":"Alice","active":true}', '{"id":2,"name":"Bob"}']);
    expect(s.samples).toBe(2);
    expect(s.entryIds).toEqual([1, 2]);
    expect(s.object?.count).toBe(2);
    expect(s.object?.bodies).toEqual([1, 2]);
    expect([...(s.object?.properties.keys() ?? [])]).toEqual(["active", "id", "name"]);
    expect(s.object?.properties.get("active")?.present).toBe(1);
    expect(s.object?.properties.get("id")?.present).toBe(2);
    expect(prop(s, "id").counts.integer).toBe(2);
    expect(prop(s, "active").counts.boolean).toBe(1);
  });

  it("nests objects and arrays; integers and non-integers are counted apart", () => {
    const s = fold(['{"a":{"b":[1,2.5,3]}}']);
    const b = prop(s, "a", "b");
    expect(b.array).toMatchObject({ count: 1, empty: 0, partial: 0 });
    expect(b.array?.items?.counts).toEqual({
      null: 0,
      boolean: 0,
      integer: 2,
      number: 1,
      string: 0,
    });
    expect(b.array?.items?.samples).toBe(3);
  });

  it("counts null as a type and as present", () => {
    const s = fold(['{"manager":null}', '{"manager":"Ada"}']);
    expect(s.object?.properties.get("manager")?.present).toBe(2);
    expect(prop(s, "manager").counts).toMatchObject({ null: 1, string: 1 });
  });

  it("counts mixed top-level types side by side", () => {
    const s = fold(['"x"', "1", "true", "[]", "{}", "null", "1.5"]);
    expect(s.counts).toEqual({ null: 1, boolean: 1, integer: 1, number: 1, string: 1 });
    expect([s.object?.count, s.array?.count, s.samples]).toEqual([1, 1, 7]);
  });

  it("counts empty arrays; items come only from non-empty ones", () => {
    const s = fold(["[]", "[1]", "[]"]);
    expect(s.array).toMatchObject({ count: 3, empty: 2 });
    expect(s.array?.items?.counts.integer).toBe(1);
    expect(fold(["[]"]).array?.items).toBeUndefined();
  });

  it("an array of objects in one body is one body for the object (A5 as changed)", () => {
    const s = fold(['[{"id":1},{"id":2}]']);
    expect(s.array?.items?.object).toMatchObject({ count: 2, bodies: [1] });
  });

  it("empty() is neutral on both sides", () => {
    const s = fold(['{"a":[1,{"b":null}]}', "[]"]);
    expect(merge(empty(), s)).toEqual(s);
    expect(merge(s, empty())).toEqual(s);
  });

  it("__proto__ and constructor are just keys; no prototype changes", () => {
    const s = fold(['{"__proto__":{"x":1},"constructor":2}']);
    expect([...(s.object?.properties.keys() ?? [])]).toEqual(["__proto__", "constructor"]);
    expect(prop(s, "__proto__", "x").counts.integer).toBe(1);
    expect(({} as { x?: number }).x).toBeUndefined();
  });
});

describe("limits", () => {
  it("reads its defaults from policy.schema", () => {
    expect(policy.schema).toMatchObject({
      maxDepth: 32,
      maxArrayElements: 1_000,
      maxProperties: 1_000,
    });
  });

  it("keeps the property names that sort first by code unit and marks the object truncated", () => {
    const s = fold(['{"c":1,"a":1,"b":1}', '{"a":2}'], small);
    expect([...(s.object?.properties.keys() ?? [])]).toEqual(["a", "b"]);
    expect(s.object?.truncated).toBe(true);
    expect(s.object?.properties.get("a")?.present).toBe(2);
    // Lone surrogates sort by code unit too, deterministically.
    const t = fold(['{"\\udc00":1,"\\ud800":1,"z":1}'], small);
    expect([...(t.object?.properties.keys() ?? [])]).toEqual(["z", "\ud800"]);
  });

  it("withholds secret-shaped keys before the cap and counts them (ADR-0016)", () => {
    const jwt = "eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxIn0.c2lnbmF0dXJlLXZhbHVl";
    const s = fold([`{"${jwt}":1,"id":1,"password":"x"}`]);
    expect([...(s.object?.properties.keys() ?? [])]).toEqual(["id", "password"]);
    expect(s.object?.withheld).toBe(1);
    expect(s.object?.truncated).toBe(false);
  });

  it("counts values beyond maxDepth without examining them", () => {
    const s = fold(['{"a":{"b":{"c":{"d":1}}}}'], small);
    const c = prop(s, "a", "b", "c");
    expect(c.deep).toBe(1);
    expect(c.object).toBeUndefined();
    expect(c.counts.integer + c.counts.string).toBe(0);
    // 5,000 levels with the policy limit: no stack growth, the cut is counted once.
    const deep = "[".repeat(5_000) + "]".repeat(5_000);
    let node: TypeSummary | undefined = summarize(JSON.parse(deep), id(1));
    let level = 1;
    while (node?.array?.items !== undefined) {
      node = node.array.items;
      level++;
    }
    expect([level, node?.deep]).toEqual([policy.schema.maxDepth + 1, 1]);
  });

  it("examines maxArrayElements per array and counts the partial array", () => {
    const s = fold(['["a","b",3,4]', "[1]"], small);
    expect(s.array).toMatchObject({ count: 2, partial: 1 });
    expect(s.array?.items?.counts).toMatchObject({ string: 2, integer: 1 });
  });
});
