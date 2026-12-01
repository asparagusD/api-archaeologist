// Fixture "spec-examples" (TEST_STRATEGY): every example in SPEC §4 as observed traffic. Each
// example gets its own host where needed so its expected result stays exactly as SPEC states it
// (grouping keys include the host, Feature 2). The fixture records traffic only; the expected
// results are asserted by the engine tests of C4–C7, which cite the example ids below.
import { har, type EntryBuilder } from "../../tools/fixtures/harBuilder.ts";

export interface SpecExample {
  id: string;
  /** Where SPEC states it. */
  source: string;
  /** "METHOD url" of every entry the example needs, in fixture order. */
  requests: string[];
}

const PATHS = "https://paths.example.com";
const API = "https://api.example.com";
const SHOP = "https://shop.example.com";
const SCHEMAS = "https://schemas.example.com";
const UUID = "3f2b1c9e-8a7d-4e6f-9b0a-1c2d3e4f5a6b";

export const SPEC_EXAMPLES: readonly SpecExample[] = [
  { id: "f2-n2-users", source: "§4 Feature 2, N2", requests: [`GET ${PATHS}/users/12345`] },
  { id: "f2-n1-users", source: "§4 Feature 2, N1", requests: [`GET ${PATHS}/users/${UUID}`] },
  { id: "f2-n2-products", source: "§4 Feature 2, N2", requests: [`GET ${PATHS}/products/987654`] },
  {
    id: "f2-n3-products",
    source: "§4 Feature 2, N3",
    requests: [`GET ${PATHS}/products/100`, `GET ${PATHS}/products/200`],
  },
  {
    id: "f2-literal-v2",
    source: "§4 Feature 2, not normalized",
    requests: [`GET ${PATHS}/api/v2/users`],
  },
  {
    id: "f2-literal-year",
    source: "§4 Feature 2, not normalized",
    requests: [`GET ${PATHS}/products/2025/special`],
  },
  {
    id: "f4-path-and-f8-fragment",
    source: "§4 Feature 4 path parameter example; Feature 8 illustrative fragment",
    requests: [`GET ${API}/users/123`, `GET ${API}/users/456`],
  },
  {
    id: "f4-query",
    source: "§4 Feature 4 query parameter example",
    requests: [`GET ${SHOP}/products?category=electronics&page=2`],
  },
  {
    id: "f6-one-object",
    source: "§4 Feature 6 one-object example",
    requests: [`GET ${SCHEMAS}/team/lead`],
  },
  {
    id: "f6-two-sample",
    source: "§4 Feature 6 two-sample merge example (A5 form)",
    requests: [`GET ${SCHEMAS}/people/1`, `GET ${SCHEMAS}/people/2`],
  },
];

const json = (e: EntryBuilder) =>
  e.status(200, "OK").responseHeader("Content-Type", "application/json");

export function specExamples(): string {
  return har({ seed: 4 })
    .entry((e) => json(e.get(`${PATHS}/users/12345`)).responseJson({}))
    .entry((e) => json(e.get(`${PATHS}/users/${UUID}`)).responseJson({}))
    .entry((e) => json(e.get(`${PATHS}/products/987654`)).responseJson({}))
    .entry((e) => json(e.get(`${PATHS}/products/100`)).responseJson({}))
    .entry((e) => json(e.get(`${PATHS}/products/200`)).responseJson({}))
    .entry((e) => json(e.get(`${PATHS}/api/v2/users`)).responseJson([]))
    .entry((e) => json(e.get(`${PATHS}/products/2025/special`)).responseJson([]))
    .entry((e) => json(e.get(`${API}/users/123`)).responseJson({ id: 123, name: "Ada" }))
    .entry((e) => json(e.get(`${API}/users/456`)).responseJson({ id: 456, name: "Grace" }))
    .entry((e) =>
      json(
        e.get(`${SHOP}/products`).query("category", "electronics").query("page", "2"),
      ).responseJson([]),
    )
    .entry((e) =>
      json(e.get(`${SCHEMAS}/team/lead`)).responseJson({
        id: 42,
        name: "Ada",
        active: true,
        score: 9.5,
        manager: null,
      }),
    )
    .entry((e) =>
      json(e.get(`${SCHEMAS}/people/1`)).responseJson({ id: 1, name: "Ada", active: true }),
    )
    .entry((e) => json(e.get(`${SCHEMAS}/people/2`)).responseJson({ id: 2, name: "Grace" }))
    .text();
}
