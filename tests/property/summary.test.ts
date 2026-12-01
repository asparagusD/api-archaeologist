// Property test (TEST_STRATEGY "Property", ADR-0006): the counting summary is an order-independent
// fold. merge is associative and commutative with empty() as its neutral element, and summarizing
// the same bodies in any order gives the same summary. Run with the policy limits and with tiny
// limits, so the property, array and depth caps are exercised too. Counts are not idempotent
// (merge(a, a) doubles them), so idempotence is not claimed. A shrunk counter-example found here
// becomes a unit test in src/engine/schema/summary.test.ts.
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { entryIdFromPosition } from "../../src/engine/model/ids.ts";
import {
  empty,
  merge,
  summarize,
  type SummaryLimits,
  type TypeSummary,
} from "../../src/engine/schema/summary.ts";

const SEED = 20_261_206;
const RUNS = 1_000;
const TINY: SummaryLimits = { maxDepth: 3, maxArrayElements: 2, maxProperties: 2 };

const KEYS = ["id", "name", "a", "b", "__proto__", "constructor", "toString", "\ud800", ""];
const value: fc.Arbitrary<unknown> = fc.letrec<{ v: unknown }>((tie) => ({
  v: fc.oneof(
    { depthSize: "small", withCrossShrink: true },
    fc.constant(null),
    fc.boolean(),
    fc.integer({ min: -5, max: 5 }),
    fc.constantFrom(0.5, -2.25, 1e21, 1.5e-7),
    fc.constantFrom("", "x", "1"),
    fc.array(tie("v"), { maxLength: 4 }),
    // JSON.parse builds every key as an own data property, "__proto__" included.
    fc
      .dictionary(fc.constantFrom(...KEYS), tie("v"), { maxKeys: 4 })
      .map((d) => JSON.parse(JSON.stringify(d)) as unknown),
  ),
})).v;
// Distinct find numbers per body, as in a capture.
const samples = (limits: SummaryLimits | undefined) =>
  fc
    .array(value, { minLength: 1, maxLength: 6 })
    .map((vs) => vs.map((v, i) => summarize(v, entryIdFromPosition(i), limits)));

const mergeWith = (limits: SummaryLimits | undefined) => (a: TypeSummary, b: TypeSummary) =>
  merge(a, b, limits);
const foldAll = (ss: readonly TypeSummary[], limits: SummaryLimits | undefined) =>
  ss.reduce((acc, s) => merge(acc, s, limits), empty());
const params = { seed: SEED, numRuns: RUNS };

describe.each([
  ["policy limits", undefined],
  ["tiny limits", TINY],
] as const)("summary merge laws with %s", (_name, limits) => {
  const m = mergeWith(limits);
  it("merge is commutative", () => {
    fc.assert(
      fc.property(samples(limits), (ss) => {
        const [a = empty(), b = empty()] = ss;
        expect(m(a, b)).toEqual(m(b, a));
      }),
      params,
    );
  });

  it("merge is associative", () => {
    fc.assert(
      fc.property(samples(limits), (ss) => {
        const [a = empty(), b = empty(), c = empty()] = ss;
        expect(m(m(a, b), c)).toEqual(m(a, m(b, c)));
      }),
      params,
    );
  });

  it("empty() is neutral", () => {
    fc.assert(
      fc.property(samples(limits), (ss) => {
        const s = foldAll(ss, limits);
        expect(m(empty(), s)).toEqual(s);
        expect(m(s, empty())).toEqual(s);
      }),
      params,
    );
  });

  it("any order of the same bodies gives the same summary", () => {
    fc.assert(
      fc.property(
        samples(limits).chain((ss) =>
          fc.tuple(fc.constant(ss), fc.shuffledSubarray(ss, { minLength: ss.length })),
        ),
        ([ss, shuffled]) => {
          expect(foldAll(shuffled, limits)).toEqual(foldAll(ss, limits));
        },
      ),
      params,
    );
  });
});
