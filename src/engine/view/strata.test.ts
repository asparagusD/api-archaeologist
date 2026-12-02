import { describe, expect, it } from "vitest";
import { har } from "../../../tools/fixtures/harBuilder.ts";
import { analyze } from "../analyze.ts";
import { policy } from "../policy.ts";
import { ViewContext } from "./safe.ts";
import type { StrataPage } from "./types.ts";
import { buildStrata, strataOrder } from "./strata.ts";

const A = "https://api.example.test";

/** Five GETs of one endpoint, recorded out of time order; one has no usable start time. */
function capture() {
  const text = har({ seed: 9 })
    .entry((e) =>
      e
        .get(`${A}/users/1?api_key=CANARY-key`)
        .set("startedDateTime", "2026-12-01T14:07:51.902Z")
        .set("time", 131),
    )
    .entry((e) =>
      e.get(`${A}/users/2`).set("startedDateTime", "2026-12-01T10:58:30.118Z").status(404),
    )
    .entry((e) => e.get(`${A}/users/3`).set("startedDateTime", "not a time"))
    .entry((e) => e.get(`${A}/users/4`).set("startedDateTime", "2026-12-01T12:20:44Z"))
    .entry((e) =>
      e.get(`${A}/users/5`).set("startedDateTime", "2026-12-01T12:20:44Z").set("time", -1),
    )
    .text();
  const r = analyze(text, text.length);
  if (!r.ok) throw new Error("fixture must open");
  const c = r.endpoints[0];
  if (c === undefined) throw new Error("endpoint expected");
  return { r, c };
}

/** A page that must exist (an offset always gives one). */
function pageAt(...args: Parameters<typeof buildStrata>): StrataPage {
  const page = buildStrata(...args);
  if (page === null) throw new Error("page expected");
  return page;
}

describe("evidence strata", () => {
  it("orders entries newest first, ties by find number, unknown times at the bottom", () => {
    const { r, c } = capture();
    expect(strataOrder(c, r.store).map(Number)).toEqual([1, 5, 4, 2, 3]);
  });

  it("reads the HAR's own clock, status, time and the redacted path of each entry", () => {
    const { r, c } = capture();
    const page = pageAt(c, strataOrder(c, r.store), r.store, new ViewContext(), 0);
    expect(page).toMatchObject({ endpointId: c.id, total: 5, offset: 0 });
    expect(page.rows[0]).toEqual({
      entryId: 1,
      date: "2026-12-01",
      clock: "14:07:51.902",
      status: 200,
      durationMs: 131,
      path: "/users/1?api_key=[REDACTED]",
    });
    expect(page.rows[1]).toMatchObject({ entryId: 5, clock: "12:20:44" });
    expect(page.rows[1]).not.toHaveProperty("durationMs");
    expect(page.rows[3]).toMatchObject({ entryId: 2, status: 404 });
    expect(page.rows[4]).toMatchObject({ entryId: 3, path: "/users/3", status: 200 });
    expect(page.rows[4]).not.toHaveProperty("clock");
    expect(JSON.stringify(page)).not.toContain("CANARY");
  });

  it("pages by the policy's entry cap and finds the page that holds a find number", () => {
    const n = policy.view.maxEntryIdsPerView + 3;
    let b = har({ seed: 3 });
    for (let i = 0; i < n; i++) b = b.entry((e) => e.get(`${A}/poll`));
    const text = b.text();
    const r = analyze(text, text.length);
    if (!r.ok) throw new Error("fixture must open");
    const c = r.endpoints[0];
    if (c === undefined) throw new Error("endpoint expected");
    const order = strataOrder(c, r.store);
    const second = pageAt(c, order, r.store, new ViewContext(), policy.view.maxEntryIdsPerView);
    expect(second.rows).toHaveLength(3);
    expect(second.total).toBe(n);
    const last = order[order.length - 1];
    const found = buildStrata(c, order, r.store, new ViewContext(), { find: Number(last) });
    expect(found).toMatchObject({ offset: policy.view.maxEntryIdsPerView, at: n - 1 });
    expect(buildStrata(c, order, r.store, new ViewContext(), { find: n + 10 })).toBeNull();
  });

  it("carries the value-free diagnostics of this endpoint's entries only", () => {
    const text = har({ seed: 4 })
      .entry((e) => e.get(`${A}/a`).set("response.status", 999))
      .entry((e) => e.get(`${A}/b`).set("response.status", 999))
      .text();
    const r = analyze(text, text.length);
    if (!r.ok) throw new Error("fixture must open");
    for (const c of r.endpoints) {
      const page = pageAt(c, strataOrder(c, r.store), r.store, new ViewContext(), 0);
      expect(page.diagnosticCount).toBe(page.diagnostics.length);
      expect(page.diagnostics.map((d) => d.entryId)).toEqual(c.entryIds.map(Number));
      expect(page.diagnostics.every((d) => d.code === "status-out-of-range")).toBe(true);
    }
  });
});
