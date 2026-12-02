// Fixture "mixed-types" (TEST_STRATEGY): bodies whose values conflict across samples, for the
// summary, emit and §9.3 (and the C7.5 goldens): string/integer, integer/number, object/null,
// arrays of mixed items, empty arrays, and one body that is an array of objects.
import { har } from "../../tools/fixtures/harBuilder.ts";

const A = "https://types.example.test";

export function mixedTypes(): string {
  return har({ seed: 22 })
    .entry((e) =>
      e.get(`${A}/items/10001`).responseJson({
        v: "x",
        n: 1,
        o: { a: 1 },
        arr: [1, "a", null, { k: 1 }],
        empty: [],
      }),
    )
    .entry((e) =>
      e.get(`${A}/items/10002`).responseJson({
        v: 2,
        n: 1.5,
        o: null,
        arr: [true],
        empty: [],
      }),
    )
    .entry((e) => e.get(`${A}/list`).responseJson([{ a: 1 }, { a: 2, b: "three" }]))
    .text();
}
