import { describe, expect, it } from "vitest";
import { har, type EntryBuilder } from "../../../tools/fixtures/harBuilder.ts";
import { specExamples } from "../../../tests/fixtures/spec-examples.ts";
import { analyze } from "../analyze.ts";
import type { EndpointCandidate } from "../endpoints/group.ts";
import { templateText } from "../endpoints/normalizePaths.ts";
import { evidenceLevel } from "../model/claim.ts";
import { policy } from "../policy.ts";
import { extractParameters, type ParameterClaim } from "./extractParameters.ts";

const A = "https://api.example.test";

function open(text: string) {
  const r = analyze(text, text.length);
  if (!r.ok) throw new Error("fixture must open");
  const find = (method: string, template: string) => {
    const c = r.endpoints.find(
      (e: EndpointCandidate) =>
        e.method.value === method && templateText(e.template.value.segments) === template,
    );
    if (c === undefined) throw new Error("endpoint not found");
    return extractParameters(c, r.store);
  };
  return find;
}

function capture(...configure: ((e: EntryBuilder) => unknown)[]) {
  const b = har({ seed: 5 });
  for (const c of configure) b.entry(c);
  return open(b.text());
}

/** A value-free view of one parameter: values shown as value → find numbers. */
function view(p: ParameterClaim) {
  return {
    location: p.location,
    name: p.name.value,
    values: Object.fromEntries([...p.values].map(([v, ids]) => [v, [...ids]])),
    more: p.moreValues,
    type: p.type.value,
    typeLevel: evidenceLevel(p.type.provenance),
    presence: p.presence,
  };
}

describe("extractParameters: SPEC F4 examples", () => {
  const find = open(specExamples());

  it("GET /users/{id} with 123 and 456: path id, integer, inferred name", () => {
    const params = find("GET", "/users/{id}").parameters.filter((p) => p.location === "path");
    expect(params.map(view)).toEqual([
      {
        location: "path",
        name: "id",
        values: { "123": [expect.any(Number)], "456": [expect.any(Number)] },
        more: 0,
        type: "integer",
        typeLevel: "Inferred from multiple samples",
        presence: { seenIn: 2, of: 2 },
      },
    ]);
    expect(params[0]?.name.provenance.kind).toBe("inferred");
  });

  it("GET /products?category=electronics&page=2: two query parameters, observed names", () => {
    const params = find("GET", "/products").parameters.filter((p) => p.location === "query");
    expect(params.map((p) => [p.name.value, p.type.value, p.presence])).toEqual([
      ["category", "string", { seenIn: 1, of: 1 }],
      ["page", "string", { seenIn: 1, of: 1 }], // A23: one request cannot narrow to integer
    ]);
    expect(params[1]?.type.provenance).toMatchObject({ limits: ["limit-type-samples"] });
    expect(params.every((p) => p.name.provenance.kind === "observed")).toBe(true);
  });
});

describe("extractParameters: query parameters", () => {
  it("counts a repeated key once per request in presence, keeping every value", () => {
    const find = capture(
      (e) => e.get(`${A}/q`).query("id", "1").query("id", "2"),
      (e) => e.get(`${A}/q`).query("id", "3"),
    );
    const [id] = find("GET", "/q").parameters.map(view);
    expect(id).toEqual({
      location: "query",
      name: "id",
      values: { "1": [1], "2": [1], "3": [2] },
      more: 0,
      type: "integer",
      typeLevel: "Inferred from multiple samples",
      presence: { seenIn: 2, of: 2 },
    });
  });

  it("reports a parameter present in some requests only as k of n, an empty value as ''", () => {
    const find = capture(
      (e) => e.get(`${A}/q`).query("page", "1"),
      (e) => e.get(`${A}/q`),
      (e) => e.get(`${A}/q`).query("page", ""),
    );
    const [page] = find("GET", "/q").parameters.map(view);
    expect(page).toMatchObject({
      values: { "1": [1], "": [3] },
      presence: { seenIn: 2, of: 3 },
      type: "string",
    });
  });

  it("keeps the first distinct values up to the policy cap and counts the rest", () => {
    const cap = policy.params.maxDistinctValues;
    const find = capture(
      ...Array.from(
        { length: cap + 3 },
        (_, i) => (e: EntryBuilder) => e.get(`${A}/q`).query("n", String(i + 1)),
      ),
    );
    const [n] = find("GET", "/q").parameters;
    expect(n?.values.size).toBe(cap);
    expect(n?.values.has("1") && !n.values.has(String(cap + 1))).toBe(true);
    expect(n?.moreValues).toBe(3);
    expect(n?.type.value).toBe("integer"); // typed over every value, not only the kept ones
    expect(n?.type.provenance).toMatchObject({ limits: ["limit-values"], outOf: cap + 3 });
    expect(n?.presence).toEqual({ seenIn: cap + 3, of: cap + 3 });
  });

  it("keeps hostile names as data", () => {
    const find = capture((e) => e.get(`${A}/q`).query("__proto__", "x").query("constructor", "y"));
    expect(find("GET", "/q").parameters.map((p) => p.name.value)).toEqual([
      "__proto__",
      "constructor",
    ]);
    expect(({} as Record<string, unknown>)["x"]).toBeUndefined();
  });
});

describe("extractParameters: headers and cookies", () => {
  it("compares header names case-insensitively and shows the first observed spelling", () => {
    const find = capture(
      (e) => e.get(`${A}/h`).header("X-Trace-Id", "a"),
      (e) => e.get(`${A}/h`).header("x-trace-id", "b"),
    );
    const [h] = find("GET", "/h").parameters.filter((p) => p.location === "header");
    expect(h?.name.value).toBe("X-Trace-Id");
    expect(h?.name.provenance).toEqual({ kind: "observed", entryIds: [1, 2] });
    expect(h?.presence).toEqual({ seenIn: 2, of: 2 });
  });

  it("groups headers as standard (policy list, prefixes) or application-specific", () => {
    const find = capture((e) =>
      e
        .get(`${A}/h`)
        .header("User-Agent", "u")
        .header("Sec-Fetch-Mode", "cors")
        .header("X-Api-Version", "3"),
    );
    const groups = find("GET", "/h")
      .parameters.filter((p) => p.location === "header")
      .map((p) => [p.name.value, p.group?.value, p.group?.provenance.kind]);
    expect(groups).toEqual([
      ["Sec-Fetch-Mode", "standard", "inferred"],
      ["User-Agent", "standard", "inferred"],
      ["X-Api-Version", "application", "inferred"],
    ]);
  });

  it("never reports HTTP/2 pseudo-headers and never marks a parameter required", () => {
    const find = capture((e) => e.get(`${A}/h`).header(":authority", "x").header("Accept", "*/*"));
    const params = find("GET", "/h").parameters;
    expect(params.map((p) => p.name.value)).toEqual(["Accept"]);
    for (const p of params) expect(Object.keys(p)).not.toContain("required");
  });

  it("reports cookie names only, with presence", () => {
    const find = capture(
      (e) => e.get(`${A}/c`).set("request.cookies", [{ name: "theme", value: "dark" }]),
      (e) => e.get(`${A}/c`),
    );
    const { cookies } = find("GET", "/c");
    expect(cookies).toEqual([
      {
        name: { value: "theme", provenance: { kind: "observed", entryIds: [1] } },
        presence: { seenIn: 1, of: 2 },
      },
    ]);
  });
});

describe("extractParameters: ordering", () => {
  it("orders path by position, then query, header and cookie names by code unit", () => {
    const find = capture((e) =>
      e.get(`${A}/a/12345/b/67890?z=1&a=2`).header("X-B", "1").header("Accept", "x"),
    );
    const params = find("GET", "/a/{id}/b/{id2}").parameters;
    expect(params.map((p) => `${p.location}:${p.name.value}`)).toEqual([
      "path:id",
      "path:id2",
      "query:a",
      "query:z",
      "header:Accept",
      "header:X-B",
    ]);
  });

  it("gives the same result whatever the order of entries in the file", () => {
    const configure = [
      (e: EntryBuilder) => e.get(`${A}/q`).query("b", "1").header("X-A", "1"),
      (e: EntryBuilder) => e.get(`${A}/q`).query("a", "x").query("b", "2"),
    ];
    const one = capture(...configure)("GET", "/q").parameters.map(view);
    const two = capture(...[...configure].reverse())("GET", "/q").parameters.map(view);
    const strip = (v: ReturnType<typeof view>[]) =>
      v.map((p) => ({ ...p, values: Object.keys(p.values).sort() }));
    expect(strip(two)).toEqual(strip(one));
  });
});
