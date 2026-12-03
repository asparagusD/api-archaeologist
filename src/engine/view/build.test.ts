import { describe, expect, it } from "vitest";
import { har } from "../../../tools/fixtures/harBuilder.ts";
import { analyze } from "../analyze.ts";
import { templateText } from "../endpoints/normalizePaths.ts";
import { policy } from "../policy.ts";
import { buildDetail, buildEvidence, buildRow, buildSessionView, claimView } from "./build.ts";
import { ViewContext } from "./safe.ts";

const R = policy.redact.placeholder;
const A = "https://api.example.test";
const TOKEN = "xY7".repeat(14); // an opaque path token (synthetic)
const CANARIES = ["CANARY-auth", "CANARY-key", "CANARY-cookie", "CANARY-pw", "CANARY-tok", TOKEN];

/** A small capture with a secret in every place the builders read (synthetic values only). */
function capture() {
  const text = har({ seed: 55 })
    .entry((e) =>
      e
        .get(`${A}/users/12345?api_key=CANARY-key&page=1`)
        .header("Authorization", "Bearer CANARY-auth")
        .header("Accept", "application/json")
        .set("request.cookies", [{ name: "sid", value: "CANARY-cookie" }])
        .responseJson({ id: 12345, token: "CANARY-tok" }),
    )
    .entry((e) =>
      e
        .get(`${A}/users/67890?api_key=CANARY-key&page=2`)
        .header("Authorization", "Bearer CANARY-auth")
        .responseJson({ id: 67890 }),
    )
    .entry((e) =>
      e.post(`${A}/login`).jsonBody({ user: "ada", password: "CANARY-pw" }).responseJson({}),
    )
    .entry((e) => e.get(`${A}/reset/${TOKEN}`).responseJson({}))
    .text();
  const r = analyze(text, text.length);
  if (!r.ok) throw new Error("fixture must open");
  const find = (method: string, template: string) => {
    const c = r.endpoints.find(
      (x) => x.method.value === method && templateText(x.template.value.segments) === template,
    );
    if (c === undefined) throw new Error("endpoint not found");
    return c;
  };
  return { r, find };
}

const leaks = (view: unknown) => CANARIES.filter((c) => JSON.stringify(view).includes(c));

describe("view builders on a capture with secrets", () => {
  it("rows and the session view carry no secret", () => {
    const { r } = capture();
    const ctx = new ViewContext();
    const rows = r.endpoints.map((c) => buildRow(c, ctx));
    expect(leaks(rows)).toEqual([]);
    expect(rows.map((x) => x.template)).toContain("/reset/REDACTED-1");
    const session = buildSessionView(r.summary, r.endpoints, ctx);
    expect(session).toMatchObject({
      endpoints: r.endpoints.length,
      hidden: 0,
      origins: ["https://api.example.test:443"],
    });
  });

  it("detail shows parameters with Safe values, claims and reveal references", () => {
    const { r, find } = capture();
    const detail = buildDetail(find("GET", "/users/{id}"), r.store, new ViewContext());
    expect(leaks(detail)).toEqual([]);
    const byName = (n: string) => detail.parameters.find((p) => p.name === n);
    expect(byName("id")).toMatchObject({ location: "path", type: "integer", seenIn: 2, of: 2 });
    expect(byName("id")?.typeClaim).toMatchObject({
      kind: "inferred",
      rule: "F4-type",
      level: "Inferred from multiple samples",
    });
    expect(byName("api_key")?.values).toEqual([
      {
        text: R,
        count: 2,
        redacted: true,
        reveal: { entryId: 1, field: { location: "request.query", index: 0 } },
      },
    ]);
    expect(byName("page")?.values.map((v) => [v.text, v.redacted])).toEqual([
      ["1", false],
      ["2", false],
    ]);
    expect(byName("Authorization")?.values[0]).toMatchObject({ text: R, redacted: true });
    expect(detail.auth).toEqual({ authorizationSeen: 2, cookieSeen: 1, of: 2 });
    expect(detail.cookieNames).toEqual([{ name: "sid", seenIn: 1, of: 2 }]);
    expect(detail.originalCount).toBe(2);
  });

  it("evidence shows one entry's request and response redacted, fields with references", () => {
    const { r } = capture();
    const ctx = new ViewContext();
    const one = r.store.entry(r.store.ids()[0] as never);
    const three = r.store.entry(r.store.ids()[2] as never);
    if (one === undefined || three === undefined) throw new Error("entries must exist");
    const origin = "https://api.example.test:443";
    const ev1 = buildEvidence(one, origin, ctx);
    const ev3 = buildEvidence(three, origin, ctx);
    expect(leaks([ev1, ev3])).toEqual([]);
    expect(ev1.request.url).toBe(`${A}/users/12345?api_key=${R}&page=1`);
    expect(ev1.request.headers.find((h) => h.name === "Authorization")).toMatchObject({
      value: R,
      redacted: true,
      field: { location: "request.header" },
    });
    expect(ev1.response?.body).toMatchObject({
      state: "shown",
      text: `{"id":12345,"token":"${R}"}`,
    });
    expect(ev3.request.body).toMatchObject({
      state: "shown",
      text: `{"user":"ada","password":"${R}"}`,
    });
  });

  it("claimView caps find numbers and keeps the total", () => {
    const ids = Array.from({ length: policy.view.maxEntryIdsPerView + 5 }, (_, i) => i + 1);
    const view = claimView({ value: 1, provenance: { kind: "observed", entryIds: ids as never } });
    expect(view.entryIds).toHaveLength(policy.view.maxEntryIdsPerView);
    expect(view.entryCount).toBe(ids.length);
    expect(view.level).toBe("Observed multiple times");
  });
});

describe("detail overview fields (C9.4)", () => {
  it("explains the template: its claim, segments with rules and distinct values", () => {
    const { r, find } = capture();
    const detail = buildDetail(find("GET", "/users/{id}"), r.store, new ViewContext());
    expect(detail.templateClaim).toMatchObject({
      kind: "inferred",
      level: "Inferred from multiple samples",
      support: 2,
      outOf: 2,
    });
    expect(detail.segments).toEqual([
      { kind: "literal", text: "users" },
      { kind: "param", name: "id", rules: ["N2"], distinct: 2 },
    ]);
  });

  it("lists original paths with counts and find numbers, redacted like any path", () => {
    const { r, find } = capture();
    const users = buildDetail(find("GET", "/users/{id}"), r.store, new ViewContext());
    expect(users.originalPaths).toEqual([
      { path: "/users/12345", count: 1, entryIds: [1] },
      { path: "/users/67890", count: 1, entryIds: [2] },
    ]);
    expect(users.originalPathCount).toBe(2);
    const reset = buildDetail(find("GET", `/reset/${TOKEN}`), r.store, new ViewContext());
    expect(reset.originalPaths.map((p) => p.path)).toEqual(["/reset/REDACTED-1"]);
    expect(leaks(reset)).toEqual([]);
  });

  it("counts statuses, captured bodies and durations from observed entries only", () => {
    const { r, find } = capture();
    const users = buildDetail(find("GET", "/users/{id}"), r.store, new ViewContext());
    expect(users.statusCounts).toEqual([{ status: 200, count: 2 }]);
    expect([users.noResponse, users.unknownStatus]).toEqual([0, 0]);
    expect(users.bodies).toEqual({ request: 0, response: 2, of: 2 });
    const c = find("GET", "/users/{id}");
    expect(users.durations).toEqual({
      count: 2,
      min: c.durations?.min,
      median: c.durations?.median,
      max: c.durations?.max,
    });
    const login = buildDetail(find("POST", "/login"), r.store, new ViewContext());
    expect(login.bodies).toEqual({ request: 1, response: 1, of: 1 });
  });

  it("leaves durations out when no entry has a time", () => {
    const text = har()
      .entry((e) => e.get(`${A}/a`).set("time", -1).responseJson({}))
      .text();
    const r = analyze(text, text.length);
    if (!r.ok || r.endpoints[0] === undefined) throw new Error("fixture must open");
    const detail = buildDetail(r.endpoints[0], r.store, new ViewContext());
    expect(detail.durations).toBeUndefined();
    expect("durations" in detail).toBe(false);
  });

  it("gives the traffic class with its claim and the fixed words of the rule that chose it", () => {
    const { r, find } = capture();
    const users = buildDetail(find("GET", "/users/{id}"), r.store, new ViewContext());
    expect(users.traffic).toMatchObject({
      claim: { kind: "inferred", support: 2, outOf: 2 },
    });
    expect(typeof users.traffic.explanation).toBe("string");
    expect(users.traffic.claim.rule).toMatch(/^A3-/);
  });

  it("flags literal segments that may be dynamic (N3, N4) on the row and in the segments", () => {
    const text = har()
      .entry((e) => e.get(`${A}/jobs/7/status`).responseJson({}))
      .entry((e) => e.get(`${A}/jobs/8/status`).responseJson({}))
      .text();
    const r = analyze(text, text.length);
    if (!r.ok) throw new Error("fixture must open");
    const ctx = new ViewContext();
    const rows = r.endpoints.map((c) => buildRow(c, ctx));
    const flagged = rows.filter((x) => x.dynamicSegments.length > 0);
    expect(flagged.map((x) => [x.template, x.dynamicSegments])).toEqual([
      ["/jobs/7/status", [1]],
      ["/jobs/8/status", [1]],
    ]);
    const c = r.endpoints.find((x) => templateText(x.template.value.segments) === "/jobs/7/status");
    if (c === undefined) throw new Error("endpoint not found");
    expect(buildDetail(c, r.store, ctx).segments).toEqual([
      { kind: "literal", text: "jobs" },
      { kind: "literal", text: "7", possiblyDynamic: "N3" },
      { kind: "literal", text: "status" },
    ]);
  });
});

describe("response headers (C9.5)", () => {
  it("lists response header names with presence, values redacted, reveal on the response side", () => {
    const text = har()
      .entry((e) =>
        e
          .get(`${A}/me`)
          .responseHeader("ETag", 'W/"a1"')
          .responseHeader("Set-Cookie", "sid=CANARY-set-cookie; HttpOnly")
          .responseJson({}),
      )
      .entry((e) => e.get(`${A}/me`).responseHeader("ETag", 'W/"b2"').responseJson({}))
      .text();
    const r = analyze(text, text.length);
    if (!r.ok || r.endpoints[0] === undefined) throw new Error("fixture must open");
    const detail = buildDetail(r.endpoints[0], r.store, new ViewContext());
    expect(JSON.stringify(detail)).not.toContain("CANARY-set-cookie");
    const byName = (n: string) => detail.responseHeaders.find((h) => h.name === n);
    expect(byName("ETag")).toMatchObject({ location: "header", seenIn: 2, of: 2 });
    expect(byName("ETag")?.values.map((v) => v.text)).toEqual(['W/"a1"', 'W/"b2"']);
    const cookie = byName("Set-Cookie");
    expect(cookie).toMatchObject({ seenIn: 1, of: 2 });
    expect(cookie?.values[0]).toMatchObject({
      redacted: true,
      reveal: { entryId: 1, field: { location: "response.header" } },
    });
    expect(cookie?.group).toBeUndefined();
    expect(detail.parameters.some((p) => p.name === "ETag")).toBe(false);
  });
});

describe("view caps keep messages bounded and every count exact (policy.view)", () => {
  const v = policy.view;
  function big() {
    const h = har({ seed: 61 });
    // One path requested more often than its find numbers are listed, then more distinct
    // paths than a detail page lists, then more entries than one claim lists.
    for (let i = 0; i < v.findNumbersPerOriginal + 3; i++)
      h.entry((e) => e.get(`${A}/items/100000`).responseJson({ id: 1 }));
    for (let i = 1; i <= v.maxOriginalsPerPage + 5; i++)
      h.entry((e) => e.get(`${A}/items/${String(100000 + i)}`).responseJson({ id: i }));
    const text = h.text();
    const r = analyze(text, text.length);
    if (!r.ok) throw new Error("fixture must open");
    const c = r.endpoints.find((x) => templateText(x.template.value.segments) === "/items/{id}");
    if (c === undefined) throw new Error("no /items/{id}");
    return { c, store: r.store };
  }

  it("lists at most maxOriginalsPerPage originals, with the exact total", () => {
    const { c, store } = big();
    const d = buildDetail(c, store, new ViewContext());
    expect(d.originalPaths).toHaveLength(v.maxOriginalsPerPage);
    expect(d.originalUrls).toHaveLength(v.maxOriginalsPerPage);
    expect(d.originalCount).toBe(v.maxOriginalsPerPage + 6);
  });

  it("lists at most findNumbersPerOriginal find numbers per original, with its exact count", () => {
    const { c, store } = big();
    const top = buildDetail(c, store, new ViewContext()).originalPaths[0];
    expect(top?.count).toBe(v.findNumbersPerOriginal + 3);
    expect(top?.entryIds).toHaveLength(v.findNumbersPerOriginal);
  });

  it("lists at most maxEntryIdsPerView find numbers per claim, with the exact count", () => {
    const { c } = big();
    const view = claimView(c.template);
    expect(view.entryCount).toBe(v.maxOriginalsPerPage + 5 + v.findNumbersPerOriginal + 3);
    expect(view.entryIds).toHaveLength(v.maxEntryIdsPerView);
  });

  it("carries at most maxSearchPathsPerRow search fields per row and says so", () => {
    const { c } = big();
    const row = buildRow(c, new ViewContext());
    expect(row.searchText).toHaveLength(v.maxSearchPathsPerRow);
    expect(row.searchTruncated).toBe(true);
  });
});
