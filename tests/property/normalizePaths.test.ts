// Property test (TEST_STRATEGY "Property", evidence-integrity rule 6): path templates do not
// depend on entry order. Random captures are built from a pool of segments covering every rule
// (N1-N4, look-alikes, versions, slugs, empty segments, braces); the same samples in a shuffled
// order give byte-identical results. A shrunk counter-example found here becomes a unit test in
// src/engine/endpoints/normalizePaths.test.ts.
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { normalizePaths, type PathSample } from "../../src/engine/endpoints/normalizePaths.ts";
import { entryIdFromPosition } from "../../src/engine/model/ids.ts";

const SEED = 20_261_204;
const RUNS = 1_000;

const SEGMENTS = [
  "users",
  "orders",
  "items",
  "v2",
  "me",
  "",
  "a{b}",
  "report.pdf",
  "1",
  "7",
  "42",
  "43",
  "2025",
  "12345",
  "67890",
  "3f2b1c9e-8a7d-4e6f-9b0a-1c2d3e4f5a6b",
  "3F2B1C9E-8A7D-4E6F-9B0A-1C2D3E4F5A6C",
  "507f1f77bcf86cd799439011",
  "507f191e810c19729de860ea",
  "5f8d0d55b54764421b7156c9",
  "01ARZ3NDEKTSV4RRFFQ69G5FAV",
  "01BX5ZZKBKACTAV9WEVGEMMVRZ",
  "ABCDEFGHJKMNPQRSTVWXYZ0123",
];

const request = fc.record({
  origin: fc.constantFrom("https://a.test:443", "http://a.test:80"),
  method: fc.constantFrom("GET", "POST"),
  segments: fc.array(fc.constantFrom(...SEGMENTS), { minLength: 1, maxLength: 4 }),
});

/** Results as text, Maps included, so any difference in content or order shows. */
const text = (samples: readonly PathSample[]) =>
  JSON.stringify(normalizePaths(samples), (_k, v: unknown) => (v instanceof Map ? [...v] : v));

describe("normalizePaths: entry order", () => {
  it("gives the same templates for any order of the same entries", () => {
    fc.assert(
      fc.property(
        fc.array(request, { minLength: 1, maxLength: 30 }),
        fc.array(fc.double({ noNaN: true }), { minLength: 30, maxLength: 30 }),
        (requests, keys) => {
          const samples: PathSample[] = requests.map((r, i) => ({
            entryId: entryIdFromPosition(i),
            origin: r.origin,
            method: r.method,
            path: `/${r.segments.join("/")}`,
            segments: r.segments,
          }));
          const shuffled = samples
            .map((s, i) => ({ s, k: keys[i] ?? 0, i }))
            .sort((a, b) => a.k - b.k || b.i - a.i)
            .map(({ s }) => s);
          expect(text(shuffled)).toBe(text(samples));
          expect(text([...samples].reverse())).toBe(text(samples));
        },
      ),
      { seed: SEED, numRuns: RUNS },
    );
  });
});
