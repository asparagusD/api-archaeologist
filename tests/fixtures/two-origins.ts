// Fixture "two-origins" (TEST_STRATEGY): the same paths on https://a, http://a, https://a:8443
// and https://b (A1: four origins, never merged), for grouping, the export origin choice and
// e2e filters. Two numeric ids per origin so each gets a {id} template from two samples.
import { har } from "../../tools/fixtures/harBuilder.ts";

const ORIGINS = [
  "https://a.example.test",
  "http://a.example.test",
  "https://a.example.test:8443",
  "https://b.example.test",
];

export function twoOrigins(): string {
  const h = har({ seed: 21 });
  ORIGINS.forEach((origin, i) => {
    h.entry((e) =>
      e
        .get(`${origin}/users/1234${i}`)
        .header("Accept", "application/json")
        .responseJson({ id: 12340 + i, name: "Ada" }),
    );
    h.entry((e) =>
      e
        .get(`${origin}/users/5678${i}`)
        .header("Accept", "application/json")
        .responseJson({ id: 56780 + i, name: "Bob" }),
    );
    h.entry((e) => e.get(`${origin}/health`).responseText("ok", "text/plain"));
    h.entry((e) =>
      e
        .post(`${origin}/orders`)
        .jsonBody({ sku: "SKU-1", qty: 2 })
        .status(201, "Created")
        .responseJson({ id: 1 }),
    );
  });
  return h.text();
}
