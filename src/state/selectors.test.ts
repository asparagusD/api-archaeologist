import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { safeText } from "../../tests/support/viewModels.ts";
import type { EndpointRow } from "../engine/view/types";
import { DEFAULT_FILTERS, filterAndSort, listCounts, type Filters } from "./selectors";

function row(id: string, over: Partial<Omit<EndpointRow, "id">> = {}): EndpointRow {
  return {
    id,
    method: safeText("GET"),
    template: safeText(`/${id}`),
    origin: safeText("https://api.example.test"),
    requestCount: 1,
    statuses: [200],
    normalized: false,
    templateLevel: "Observed once",
    trafficClass: "api",
    hidden: false,
    searchText: [],
    searchTruncated: false,
    ...over,
  };
}

const f = (over: Partial<Filters>): Filters => ({ ...DEFAULT_FILTERS, ...over });
const ids = (rows: readonly EndpointRow[]) => rows.map((r) => r.id);

const users = row("users", {
  template: safeText("/users/{id}"),
  searchText: [safeText("/users/1042"), safeText("/Users/7")],
  requestCount: 14,
  normalized: true,
});
const orders = row("orders", {
  method: safeText("POST"),
  template: safeText("/orders"),
  origin: safeText("https://shop.example.test"),
  requestCount: 6,
});
const products = row("products", { template: safeText("/products"), requestCount: 5 });
const asset = row("asset", {
  template: safeText("/app.js"),
  requestCount: 40,
  trafficClass: "static-asset",
  hidden: true,
});
const all = [products, asset, orders, users];

describe("filterAndSort (SPEC F3)", () => {
  it("defaults to request count descending, hidden rows left out", () => {
    expect(ids(filterAndSort(all, DEFAULT_FILTERS, "requests-desc"))).toEqual([
      "users",
      "orders",
      "products",
    ]);
  });

  it("sorts ascending, and shows hidden rows only when asked", () => {
    expect(ids(filterAndSort(all, f({ showHidden: true }), "requests-asc"))).toEqual([
      "products",
      "orders",
      "users",
      "asset",
    ]);
  });

  it("matches search text case-insensitively against the template and the original paths", () => {
    expect(ids(filterAndSort(all, f({ text: "USERS/{" }), "requests-desc"))).toEqual(["users"]);
    expect(ids(filterAndSort(all, f({ text: "users/7" }), "requests-desc"))).toEqual(["users"]);
    expect(ids(filterAndSort(all, f({ text: "  1042 " }), "requests-desc"))).toEqual(["users"]);
    expect(ids(filterAndSort(all, f({ text: "nothing" }), "requests-desc"))).toEqual([]);
  });

  it("filters by one or more methods and one or more origins, combined with search", () => {
    const post = [safeText("POST")];
    expect(ids(filterAndSort(all, f({ methods: post }), "requests-desc"))).toEqual(["orders"]);
    const both = [safeText("POST"), safeText("GET")];
    expect(ids(filterAndSort(all, f({ methods: both }), "requests-desc"))).toHaveLength(3);
    const shop = [safeText("https://shop.example.test")];
    expect(ids(filterAndSort(all, f({ origins: shop }), "requests-desc"))).toEqual(["orders"]);
    expect(
      ids(filterAndSort(all, f({ origins: shop, methods: [safeText("GET")] }), "requests-desc")),
    ).toEqual([]);
    expect(
      ids(filterAndSort(all, f({ text: "/p", methods: [safeText("GET")] }), "requests-asc")),
    ).toEqual(["products"]);
  });

  it("keeps the worker's order between equal counts (stable, deterministic)", () => {
    const a = row("a", { requestCount: 2 });
    const b = row("b", { requestCount: 2 });
    expect(ids(filterAndSort([a, b], DEFAULT_FILTERS, "requests-desc"))).toEqual(["a", "b"]);
    expect(ids(filterAndSort([a, b], DEFAULT_FILTERS, "requests-asc"))).toEqual(["a", "b"]);
  });

  it("does not change its input", () => {
    const input = [products, users];
    filterAndSort(input, DEFAULT_FILTERS, "requests-desc");
    expect(ids(input)).toEqual(["products", "users"]);
  });

  it("returns a subset, ordered by count, for any rows and filters", () => {
    const arbRow = fc
      .record({
        n: fc.nat(1000),
        method: fc.constantFrom("GET", "POST"),
        hidden: fc.boolean(),
        path: fc.stringMatching(/^\/[a-z]{0,6}$/),
      })
      .map((r) =>
        row(`r-${r.path}`, {
          requestCount: r.n,
          method: safeText(r.method),
          hidden: r.hidden,
          template: safeText(r.path),
        }),
      );
    fc.assert(
      fc.property(
        fc.array(arbRow, { maxLength: 30 }),
        fc.stringMatching(/^[a-z]{0,2}$/),
        fc.boolean(),
        fc.constantFrom("requests-desc" as const, "requests-asc" as const),
        (rows, text, showHidden, sort) => {
          const out = filterAndSort(rows, f({ text, showHidden }), sort);
          for (const r of out) {
            expect(rows).toContain(r);
            expect(r.template.toLowerCase()).toContain(text);
            if (!showHidden) expect(r.hidden).toBe(false);
          }
          for (let i = 1; i < out.length; i++) {
            const [prev, cur] = [out[i - 1]?.requestCount ?? 0, out[i]?.requestCount ?? 0];
            expect(sort === "requests-desc" ? prev >= cur : prev <= cur).toBe(true);
          }
        },
      ),
    );
  });
});

describe("listCounts", () => {
  it("counts matches out of the rows in scope, and the hidden rows", () => {
    expect(listCounts(all, f({ text: "o" }), "requests-desc")).toEqual({
      matching: 2,
      total: 3,
      hidden: 1,
    });
    expect(listCounts(all, f({ showHidden: true }), "requests-desc")).toEqual({
      matching: 4,
      total: 4,
      hidden: 1,
    });
  });
});
