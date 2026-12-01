import { describe, expect, it } from "vitest";
import { evidenceLevel } from "../model/claim.ts";
import { entryIdFromPosition } from "../model/ids.ts";
import { policy } from "../policy.ts";
import { emitSchema, toJsonSchema, type SchemaNode } from "./emit.ts";
import { empty, merge, summarize, type SummaryLimits, type TypeSummary } from "./summary.ts";

const fold = (bodies: readonly string[], limits?: SummaryLimits): TypeSummary =>
  bodies.reduce<TypeSummary>(
    (acc, t, i) => merge(acc, summarize(JSON.parse(t), entryIdFromPosition(i), limits), limits),
    empty(),
  );
const schemaOf = (bodies: readonly string[], limits?: SummaryLimits) =>
  JSON.parse(JSON.stringify(toJsonSchema(emitSchema(fold(bodies, limits))))) as unknown;
const child = (n: SchemaNode, name: string): SchemaNode => {
  const p = n.properties?.get(name);
  if (p === undefined) throw new Error("no such property");
  return p.node;
};

describe("SPEC F6 rules", () => {
  it("1: a string is a string; no format is inferred", () => {
    expect(schemaOf(['"2024-01-01"', '"a@example.test"'])).toEqual({ type: "string" });
  });
  it("2 and 3: integers and non-integers", () => {
    expect(schemaOf(["1", "2"])).toEqual({ type: "integer" });
    expect(schemaOf(["1.5", "2.5"])).toEqual({ type: "number" });
  });
  it("4 and 5: boolean and null", () => {
    expect(schemaOf(["true", "false"])).toEqual({ type: "boolean" });
    expect(schemaOf(["null"])).toEqual({ type: "null" });
  });
  it("6: an object lists every observed property, sorted by name", () => {
    const s = schemaOf(['{"b":1,"a":"x"}', '{"c":true,"a":"y","b":2}']) as { properties: object };
    expect(Object.keys(s.properties)).toEqual(["a", "b", "c"]);
  });
  it("7: array items are merged from every element", () => {
    expect(schemaOf(["[1,2]", "[3.5]"])).toEqual({ type: "array", items: { type: "number" } });
  });
  it("8: nesting applies the same rules", () => {
    expect(schemaOf(['{"a":{"b":[{"c":null}]}}', '{"a":{"b":[]}}'])).toEqual({
      type: "object",
      properties: {
        a: {
          type: "object",
          properties: {
            b: { type: "array", items: { type: "object", properties: { c: { type: "null" } } } },
          },
          required: ["b"],
        },
      },
      required: ["a"],
    });
  });
  it("9: required when present in every sample (null counts) and in enough bodies", () => {
    expect(schemaOf(['{"m":null}', '{"m":1}'])).toMatchObject({ required: ["m"] });
  });
  it("10: a property missing from any sample is not required", () => {
    expect(schemaOf(['{"m":1}', "{}"])).toEqual({
      type: "object",
      properties: { m: { type: "integer" } },
    });
  });
  it("11: different types give oneOf; integer with number gives number", () => {
    expect(schemaOf(['"x"', "1"])).toEqual({ oneOf: [{ type: "integer" }, { type: "string" }] });
    expect(schemaOf(["1", "1.5"])).toEqual({ type: "number" });
    expect(schemaOf(["null", '{"a":1}', "[]"])).toEqual({
      oneOf: [
        { type: "null" },
        { type: "object", properties: { a: { type: "integer" } } },
        { type: "array" },
      ],
    });
  });
  it("12: an array seen only empty has no items; empty arrays do not constrain items", () => {
    expect(schemaOf(["[]", "[]"])).toEqual({ type: "array" });
    expect(schemaOf(["[]", '["a"]'])).toEqual({ type: "array", items: { type: "string" } });
  });
});

describe("SPEC F6 examples (A5 form)", () => {
  it("one object: same schema, but required is withheld after one body", () => {
    const n = emitSchema(
      fold(['{ "id": 42, "name": "Ada", "active": true, "score": 9.5, "manager": null }']),
    );
    expect(JSON.parse(JSON.stringify(toJsonSchema(n)))).toEqual({
      type: "object",
      properties: {
        active: { type: "boolean" },
        id: { type: "integer" },
        manager: { type: "null" },
        name: { type: "string" },
        score: { type: "number" },
      },
    });
    const id = n.properties?.get("id");
    expect([id?.present, id?.of, id?.required.value, id?.requiredWithheld]).toEqual([
      1,
      1,
      false,
      true,
    ]);
    expect(evidenceLevel(n.evidence)).toBe("Uncertain");
  });

  it("two samples: active is optional, id and name required", () => {
    expect(
      schemaOf(['{ "id": 1, "name": "Ada", "active": true }', '{ "id": 2, "name": "Grace" }']),
    ).toEqual({
      type: "object",
      properties: {
        active: { type: "boolean" },
        id: { type: "integer" },
        name: { type: "string" },
      },
      required: ["id", "name"],
    });
  });

  it("an array of objects in one body is one sample: nothing required", () => {
    expect(schemaOf(['[{"id":1},{"id":2}]'])).toEqual({
      type: "array",
      items: { type: "object", properties: { id: { type: "integer" } } },
    });
  });
});

describe("evidence per node", () => {
  it("support is the samples at the node; the level follows F7", () => {
    const n = emitSchema(fold(['{"id":1,"e":"x"}', '{"id":2}']));
    expect(n.evidence).toMatchObject({
      kind: "inferred",
      rule: "F6-type",
      support: 2,
      outOf: 2,
      entryIds: [1, 2],
    });
    expect(evidenceLevel(n.evidence)).toBe("Inferred from multiple samples");
    expect(evidenceLevel(child(n, "e").evidence)).toBe("Uncertain");
    const id = n.properties?.get("id");
    expect(id?.required.provenance).toMatchObject({
      rule: "F6-required",
      support: 2,
      outOf: 2,
      entryIds: [1, 2],
    });
  });

  it("oneOf is a conflict, so Uncertain; each branch has its own count", () => {
    const n = emitSchema(fold(['"x"', "1", "2"]));
    expect(n.evidence).toMatchObject({ conflict: true, support: 3, outOf: 3 });
    expect(evidenceLevel(n.evidence)).toBe("Uncertain");
    expect(
      n.branches?.map((b) => [b.type, b.evidence.kind === "inferred" && b.evidence.support]),
    ).toEqual([
      ["integer", 2],
      ["string", 1],
    ]);
  });

  it("each branch names the bodies that had its type (C7.5 traceability)", () => {
    // Bodies 1..6 by find number: "x", 1, 2.5, null, [1], {"a":1}; then 7 holds [] and 8 holds 3.
    const n = emitSchema(fold(['"x"', "1", "2.5", "null", "[1]", '{"a":1}', "[]", "3"]));
    const ids = (b: SchemaNode) => (b.evidence.kind === "inferred" ? [...b.evidence.entryIds] : []);
    expect(n.branches?.map((b) => [b.type, ids(b)])).toEqual([
      ["null", [4]],
      ["number", [2, 3, 8]], // integer with number gives number: both kinds' bodies
      ["string", [1]],
      ["object", [6]],
      ["array", [5, 7]],
    ]);
    const items = n.branches?.find((b) => b.type === "array")?.items;
    expect(items?.evidence.entryIds).toEqual([5]);
  });

  it("a branch of one integer kind keeps only the integer bodies", () => {
    const n = emitSchema(fold(['"x"', "1", '"y"', "2"]));
    const ids = (b: SchemaNode) => (b.evidence.kind === "inferred" ? [...b.evidence.entryIds] : []);
    expect(n.branches?.map((b) => [b.type, ids(b)])).toEqual([
      ["integer", [2, 4]],
      ["string", [1, 3]],
    ]);
  });

  it("a depth cut makes the whole node {} with limit-depth, even beside other types", () => {
    const tiny = { maxDepth: 2, maxArrayElements: 10, maxProperties: 10 };
    const n = emitSchema(fold(['{"a":{"b":1}}', '{"a":"s"}'], tiny));
    expect(JSON.parse(JSON.stringify(toJsonSchema(child(n, "a"))))).toEqual({
      oneOf: [{ type: "string" }, { type: "object", properties: { b: {} } }],
    });
    const b = child(child(n, "a").branches?.[1] ?? n, "b");
    expect(b.kind).toBe("any");
    expect(b.notes).toEqual(["depth limit reached"]);
    expect(b.evidence).toMatchObject({ limits: ["limit-depth"] });
    expect(evidenceLevel(b.evidence)).toBe("Uncertain");
  });

  it("partial arrays and truncated objects are labelled, never closed", () => {
    const tiny = { maxDepth: 10, maxArrayElements: 1, maxProperties: 1 };
    const n = emitSchema(fold(['{"b":[1,"x"],"a":1}', '{"a":2}'], tiny));
    expect(n.notes).toEqual(["properties truncated"]);
    expect(n.evidence).toMatchObject({ limits: ["limit-properties"] });
    const text = JSON.stringify(toJsonSchema(n));
    expect(text).not.toContain("additionalProperties");
    const m = emitSchema(fold(['[1,"x"]'], tiny));
    expect(m.notes).toEqual(["partial array"]);
    expect(m.evidence).toMatchObject({ limits: ["limit-array-elements"] });
  });

  it("withheld secret-shaped keys are noted, not emitted", () => {
    const jwt = "eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxIn0.c2lnbmF0dXJlLXZhbHVl";
    const n = emitSchema(fold([`{"${jwt}":1,"id":1}`]));
    expect(n.withheld).toBe(1);
    expect(n.notes).toEqual(["keys withheld"]);
    expect(JSON.stringify(toJsonSchema(n))).not.toContain(jwt);
  });

  it("an empty summary emits {} with no support", () => {
    const n = emitSchema(empty());
    expect([n.kind, toJsonSchema(n)]).toEqual(["any", {}]);
    expect(n.evidence).toMatchObject({ support: 0, outOf: 0 });
  });
});

describe("nothing invented", () => {
  it("names like userId create no reference, format, enum or bound", () => {
    const text = JSON.stringify(
      schemaOf([
        '{"userId":7,"email":"a@example.test","status":"ok","url":"https://x.test/users/7"}',
        '{"userId":8,"email":"b@example.test","status":"ok","url":"https://x.test/users/8"}',
      ]),
    );
    for (const k of [
      "$ref",
      "format",
      "enum",
      "const",
      "pattern",
      "minimum",
      "maximum",
      "minLength",
      "maxLength",
      "default",
      "description",
      "additionalProperties",
    ]) {
      expect(text).not.toContain(`"${k}"`);
    }
  });

  it("__proto__ and constructor survive as property names; no prototype changes", () => {
    const js = toJsonSchema(
      emitSchema(
        fold(['{"__proto__":{"x":1},"constructor":2}', '{"__proto__":{"x":2},"constructor":3}']),
      ),
    );
    // An object literal's __proto__ sets the prototype, so the expected value is parsed JSON.
    const expected: unknown = JSON.parse(
      '{"type":"object","properties":{"__proto__":{"type":"object","properties":{"x":{"type":"integer"}},"required":["x"]},"constructor":{"type":"integer"}},"required":["__proto__","constructor"]}',
    );
    expect(JSON.parse(JSON.stringify(js))).toEqual(expected);
    expect(Object.keys((js as { properties: object }).properties)).toEqual([
      "__proto__",
      "constructor",
    ]);
    expect(({} as { x?: unknown }).x).toBeUndefined();
  });

  it("reads minSamplesForRequired from policy", () => {
    expect(policy.schema.minSamplesForRequired).toBe(2);
  });
});
