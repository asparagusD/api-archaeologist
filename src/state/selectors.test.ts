import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { safeText } from "../../tests/support/viewModels.ts";
import type { EndpointRow } from "../engine/view/types";
import {
  classCounts,
  DEFAULT_FILTERS,
  filterAndSort,
  listCounts,
  methodsOf,
  originsOf,
  type Filters,
} from "./selectors";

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
    dynamicSegments: [],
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

  it("sorts ascending, and shows a default-hidden traffic class only when it is switched on", () => {
    expect(
      ids(filterAndSort(all, f({ traffic: { "static-asset": true } }), "requests-asc")),
    ).toEqual(["products", "orders", "users", "asset"]);
  });

  it("switches a shown traffic class off, and leaves the others as they were", () => {
    expect(ids(filterAndSort(all, f({ traffic: { api: false } }), "requests-desc"))).toEqual([]);
    const both = f({ traffic: { api: false, "static-asset": true } });
    expect(ids(filterAndSort(all, both, "requests-desc"))).toEqual(["asset"]);
  });

  it("searches methods, paths, original paths and origins; every word must match", () => {
    expect(ids(filterAndSort(all, f({ text: "post" }), "requests-desc"))).toEqual(["orders"]);
    expect(ids(filterAndSort(all, f({ text: "shop.example" }), "requests-desc"))).toEqual([
      "orders",
    ]);
    expect(ids(filterAndSort(all, f({ text: "get users" }), "requests-desc"))).toEqual(["users"]);
    expect(ids(filterAndSort(all, f({ text: "post users" }), "requests-desc"))).toEqual([]);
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

  it("sorts by path, then method; and by method, then path; ties keep the worker's order", () => {
    const rows = [
      row("p2", { template: safeText("/b"), method: safeText("POST") }),
      row("g1", { template: safeText("/b") }),
      row("g2", { template: safeText("/a") }),
      row("g3", { template: safeText("/a") }),
    ];
    expect(ids(filterAndSort(rows, DEFAULT_FILTERS, "path"))).toEqual(["g2", "g3", "g1", "p2"]);
    expect(ids(filterAndSort(rows, DEFAULT_FILTERS, "method"))).toEqual(["g2", "g3", "g1", "p2"]);
    const methods = [row("d", { method: safeText("DELETE") }), row("g")];
    expect(ids(filterAndSort(methods, DEFAULT_FILTERS, "method"))).toEqual(["g", "d"]);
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
          const traffic = showHidden ? { "static-asset": true } : {};
          const out = filterAndSort(rows, f({ text, traffic }), sort);
          for (const r of out) {
            expect(rows).toContain(r);
            expect([r.method, r.template, r.origin].join(" ").toLowerCase()).toContain(text);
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
    expect(listCounts(all, f({ traffic: { "static-asset": true } }), "requests-desc")).toEqual({
      matching: 4,
      total: 4,
      hidden: 1,
    });
  });
});

describe("facets", () => {
  it("lists the methods and origins present, in a fixed order", () => {
    expect(methodsOf(all)).toEqual(["GET", "POST"]);
    expect(originsOf(all)).toEqual(["https://api.example.test", "https://shop.example.test"]);
    const odd = [
      row("x", { method: safeText("PROPFIND") }),
      row("d", { method: safeText("DELETE") }),
    ];
    expect(methodsOf(odd)).toEqual(["DELETE", "PROPFIND"]);
  });

  it("counts every traffic class and says whether it is shown", () => {
    expect(classCounts(all, DEFAULT_FILTERS.traffic)).toEqual([
      { cls: "api", count: 3, shown: true },
      { cls: "static-asset", count: 1, shown: false },
    ]);
    expect(classCounts(all, { api: false, "static-asset": true })).toEqual([
      { cls: "api", count: 3, shown: false },
      { cls: "static-asset", count: 1, shown: true },
    ]);
  });
});

describe("performance (ARCHITECTURE: keystroke to list ≤ 50 ms at 2,000 endpoints)", () => {
  it("filters and sorts 2,000 generated rows well inside the budget", () => {
    const rows = Array.from({ length: 2000 }, (_, i) =>
      row(`r${String(i)}`, {
        method: safeText(["GET", "POST", "PUT", "DELETE"][i % 4] ?? "GET"),
        template: safeText(`/svc${String(i % 37)}/items/{id}/part${String(i)}`),
        origin: safeText(`https://h${String(i % 5)}.example.test`),
        requestCount: (i * 7919) % 1000,
        searchText: Array.from({ length: 20 }, (_, k) =>
          safeText(`/svc/${String(i)}/x${String(k)}`),
        ),
        trafficClass: i % 10 === 0 ? "static-asset" : "api",
        hidden: i % 10 === 0,
      }),
    );
    const keystrokes = ["s", "sv", "svc", "svc1", "svc12", "svc12 part"];
    const times: number[] = [];
    for (let run = 0; run < 5; run++)
      for (const text of keystrokes) {
        const t0 = performance.now();
        filterAndSort(rows, f({ text }), "requests-desc");
        times.push(performance.now() - t0);
      }
    times.sort((a, b) => a - b);
    const median = times[Math.floor(times.length / 2)] ?? Infinity;
    expect(median).toBeLessThan(50);
  });
});

describe("filterAndSort: deep matches from the worker (ADR-0043)", () => {
  const capped = row("capped", {
    template: safeText("/orders/{id}"),
    searchText: [safeText("/orders/1")],
    searchTruncated: true,
  });
  const plain = row("plain", { template: safeText("/plain"), searchTruncated: false });

  it("adds a capped row the worker matched, for the same text only", () => {
    const deep = { text: "orders 99", status: "ready" as const, ids: new Set(["capped", "plain"]) };
    expect(ids(filterAndSort([capped, plain], f({ text: "orders 99" }), "path", deep))).toEqual([
      "capped",
    ]);
    expect(ids(filterAndSort([capped, plain], f({ text: "orders 9" }), "path", deep))).toEqual([]);
    expect(ids(filterAndSort([capped, plain], f({ text: "orders 99" }), "path", null))).toEqual([]);
    const pending = { text: "orders 99", status: "pending" as const };
    expect(ids(filterAndSort([capped], f({ text: "orders 99" }), "path", pending))).toEqual([]);
  });

  it("never lets a deep match bypass the method, origin or traffic filters", () => {
    const deep = { text: "99", status: "ready" as const, ids: new Set(["capped"]) };
    const other = f({ text: "99", methods: [safeText("POST")] });
    expect(ids(filterAndSort([capped], other, "path", deep))).toEqual([]);
  });
});
