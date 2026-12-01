// Property test (TEST_STRATEGY "Property", gate G4, C6.3): schemas are sound and well-formed.
// For generated JSON samples, every emitted schema is valid JSON Schema 2020-12 under Ajv's strict
// mode, and every sample used validates against the schema emitted from the summary of all of
// them; the order of the samples changes nothing. Scope (plan review D3): elements past
// maxArrayElements are never examined, so the test cuts each array itself before validating;
// depth-cut values meet `{}`, and dropped or withheld properties stay unconstrained (SPEC F6 bans
// additionalProperties: false), so those samples stay whole. Bodies past schema.maxSamples are
// C6.4's sampling and outside this property.
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { entryIdFromPosition } from "../../src/engine/model/ids.ts";
import { emitSchema, toJsonSchema } from "../../src/engine/schema/emit.ts";
import { empty, merge, summarize, type SummaryLimits } from "../../src/engine/schema/summary.ts";
import { ajv, isValidSchema, validatorFor } from "../helpers/jsonSchema.ts";

const SEED = 20_261_207;
const RUNS = 1_000;
const POLICY: SummaryLimits = { maxDepth: 32, maxArrayElements: 1_000, maxProperties: 1_000 };
const TINY: SummaryLimits = { maxDepth: 3, maxArrayElements: 2, maxProperties: 2 };
const SECRET_KEY = "eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxIn0.c2lnbmF0dXJlLXZhbHVl";
const KEYS = ["id", "name", "a", "b", "__proto__", "constructor", "\ud800", "", SECRET_KEY];

const value: fc.Arbitrary<unknown> = fc.letrec<{ v: unknown }>((tie) => ({
  v: fc.oneof(
    { depthSize: "small", withCrossShrink: true },
    fc.constant(null),
    fc.boolean(),
    fc.integer({ min: -5, max: 5 }),
    fc.constantFrom(0.5, -2.25, 1e21, 1.5e-7, -0),
    fc.constantFrom("", "x", "1"),
    fc.array(tie("v"), { maxLength: 4 }),
    fc
      .dictionary(fc.constantFrom(...KEYS), tie("v"), { maxKeys: 4 })
      .map((d) => JSON.parse(JSON.stringify(d)) as unknown),
  ),
})).v;

/** The test's own array cut, written independently of the engine (no engine code reused). */
function cutArrays(v: unknown, keep: number): unknown {
  if (Array.isArray(v)) return v.slice(0, keep).map((x) => cutArrays(x, keep));
  if (v !== null && typeof v === "object") {
    const out = Object.create(null) as Record<string, unknown>;
    for (const k of Object.keys(v)) out[k] = cutArrays((v as Record<string, unknown>)[k], keep);
    return out;
  }
  return v;
}

const schemaFor = (values: readonly unknown[], limits: SummaryLimits) =>
  toJsonSchema(
    emitSchema(
      values.reduce(
        (acc: ReturnType<typeof empty>, v, i) =>
          merge(acc, summarize(v, entryIdFromPosition(i), limits), limits),
        empty(),
      ),
    ),
  );

const params = { seed: SEED, numRuns: RUNS };

describe.each([
  ["policy limits", POLICY],
  ["tiny limits", TINY],
] as const)("emitted schemas with %s", (_name, limits) => {
  it("are valid JSON Schema 2020-12 and accept every sample used", () => {
    fc.assert(
      fc.property(fc.array(value, { minLength: 1, maxLength: 6 }), (values) => {
        const schema = schemaFor(values, limits);
        expect(isValidSchema(schema)).toBe(true);
        const validate = validatorFor(schema);
        for (const v of values) expect(validate(cutArrays(v, limits.maxArrayElements))).toBe(true);
      }),
      params,
    );
  });

  it("do not depend on sample order", () => {
    fc.assert(
      fc.property(
        fc
          .array(value, { minLength: 1, maxLength: 6 })
          .chain((vs) =>
            fc.tuple(fc.constant(vs), fc.shuffledSubarray(vs, { minLength: vs.length })),
          ),
        ([vs, shuffled]) => {
          expect(JSON.stringify(schemaFor(shuffled, limits))).toBe(
            JSON.stringify(schemaFor(vs, limits)),
          );
        },
      ),
      params,
    );
  });
});

describe("fixed cases", () => {
  it("a depth cut beside a string still accepts both samples (plan review D3)", () => {
    const values = [{ a: { b: { c: 1 } } }, { a: "s" }];
    const tight = { maxDepth: 2, maxArrayElements: 10, maxProperties: 10 };
    const schema = schemaFor(values, tight);
    const validate = validatorFor(schema);
    expect(values.every((v) => validate(v))).toBe(true);
  });

  it("__proto__, constructor and empty property names compile and validate", () => {
    const values = [JSON.parse('{"__proto__":{"x":1},"constructor":2,"":null}') as unknown];
    const schema = schemaFor([...values, ...values], POLICY);
    expect(isValidSchema(schema)).toBe(true);
    expect(validatorFor(schema)(values[0])).toBe(true);
    expect(
      validatorFor(schema)(JSON.parse('{"__proto__":{"x":"no"},"constructor":2,"":null}')),
    ).toBe(false);
  });

  it("pins the two Ajv limits the helper renames around (DEBUG_LOG C6.3)", () => {
    const proto = JSON.parse(
      '{"type":"object","properties":{"__proto__":{"type":"integer"}},"required":["__proto__"]}',
    ) as object;
    expect(ajv.compile(proto)(JSON.parse('{"__proto__":"not an integer"}'))).toBe(true);
    const surrogate = JSON.parse(
      '{"type":"object","properties":{"\ud800":{"type":"null"}}}',
    ) as object;
    expect(() => ajv.compile(surrogate)).toThrow(URIError);
  });
});
