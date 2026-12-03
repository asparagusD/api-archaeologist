import { describe, expect, it } from "vitest";
import { har } from "../../../tools/fixtures/harBuilder.ts";
import { analyze } from "../analyze.ts";
import { policy } from "../policy.ts";
import { ViewContext } from "../view/safe.ts";
import { buildOpenApi, type OpenApiExport } from "./openapi.ts";

const A = "https://api.example.test";
const B = "http://api.example.test:8080";
const SOURCE = "capture.har";

type Obj = Record<string, unknown>;
const obj = (v: unknown): Obj => v as Obj;

/** Synthetic capture: two origins, an error-only endpoint, hidden classes, status 0, WebDAV. */
function capture(extra: (h: ReturnType<typeof har>) => unknown = () => undefined) {
  const h = har({ seed: 71 })
    .entry((e) =>
      e
        .get(`${A}/users/12345`)
        .header("Authorization", "Bearer CANARY-auth-1")
        .responseJson({ id: 12345, name: "x" }),
    )
    .entry((e) => e.get(`${A}/users/67890`).responseJson({ id: 67890, name: "y" }))
    .entry((e) => e.get(`${A}/users/11111`).status(404).responseJson({ error: "no" }))
    .entry((e) => e.get(`${A}/users/33333`).status(0))
    .entry((e) => e.get(`${A}/missing`).status(404).responseText("gone", "text/plain"))
    .entry((e) => e.get(`${A}/app.js`).responseText("var a;", "application/javascript"))
    .entry((e) =>
      e
        .request("OPTIONS", `${A}/users/12345`)
        .header("Access-Control-Request-Method", "GET")
        .status(204),
    )
    .entry((e) => e.get(`${A}/pending`).status(0))
    .entry((e) => e.request("PROPFIND", `${A}/dav`).status(207))
    .entry((e) => e.get(`${B}/health`).responseJson({ ok: true }));
  extra(h);
  const text = h.text();
  const r = analyze(text, text.length);
  if (!r.ok) throw new Error("fixture must open");
  return { ...r, sourceName: SOURCE };
}

function build(options = {}, extra?: (h: ReturnType<typeof har>) => unknown): OpenApiExport[] {
  return buildOpenApi(capture(extra), new ViewContext(), options);
}

const docFor = (exports: OpenApiExport[], origin: string) => {
  const found = exports.find((x) => x.origin === origin);
  if (found === undefined) throw new Error(`no document for ${origin}`);
  return found;
};

/** Every own key anywhere in a JSON-like tree. */
function keysDeep(v: unknown, out = new Set<string>()): Set<string> {
  if (Array.isArray(v)) v.forEach((x) => keysDeep(x, out));
  else if (v !== null && typeof v === "object")
    for (const [k, x] of Object.entries(v)) {
      out.add(k);
      keysDeep(x, out);
    }
  return out;
}

/** Every string under a prose key (title, summary, description). */
function prose(v: unknown, out: string[] = []): string[] {
  if (Array.isArray(v)) v.forEach((x) => prose(x, out));
  else if (v !== null && typeof v === "object")
    for (const [k, x] of Object.entries(v)) {
      if (["title", "summary", "description"].includes(k) && typeof x === "string") out.push(x);
      else prose(x, out);
    }
  return out;
}

const paths = (x: OpenApiExport) => obj(x.document.paths);
const op = (x: OpenApiExport, path: string, method: string) => obj(obj(paths(x)[path])[method]);

describe("buildOpenApi: document frame (SPEC F8 Contents)", () => {
  it("builds one document per observed origin, sorted, each with that origin as its only server", () => {
    const exports = build();
    expect(exports.map((x) => x.origin)).toEqual([`${B}`, `${A}`].sort());
    expect(docFor(exports, A).document.servers).toEqual([{ url: A }]);
    expect(docFor(exports, B).document.servers).toEqual([{ url: B }]);
    expect(Object.keys(paths(docFor(exports, B)))).toEqual(["/health"]);
  });

  it("writes openapi 3.1.0, a placeholder version and how to read the evidence", () => {
    const { document } = docFor(build(), A);
    expect(document.openapi).toBe("3.1.0");
    const info = obj(document.info);
    expect(info.version).toBe(policy.export.placeholderVersion);
    expect(info.title).toBe(`${A} (generated from observed traffic)`);
    const description = info.description as string;
    expect(description).toContain(SOURCE);
    expect(description).toContain("10 entries");
    expect(description).toContain("x-archaeologist");
    expect(description).toContain(`${policy.export.placeholderVersion} is a placeholder`);
    expect(obj(info["x-archaeologist"])).toMatchObject({ policyVersion: policy.version });
  });

  it("is deterministic and keeps a fixed key order", () => {
    const one = build();
    const two = build();
    expect(JSON.stringify(one)).toBe(JSON.stringify(two));
    const { document } = docFor(one, A);
    expect(Object.keys(document)).toEqual(["openapi", "info", "servers", "paths"]);
    expect(Object.keys(paths(docFor(one, A)))).toEqual(["/missing", "/users/{id}"]);
    expect(Object.keys(op(docFor(one, A), "/users/{id}", "get"))).toEqual([
      "summary",
      "description",
      "parameters",
      "responses",
      "x-archaeologist",
    ]);
  });
});

describe("buildOpenApi: SPEC F8 generation rules", () => {
  it("lists only observed hosts as servers", () => {
    for (const x of build()) expect(x.document.servers).toEqual([{ url: x.origin }]);
  });

  it("does not invent authentication: no securitySchemes or security, the header is noted", () => {
    const x = docFor(build(), A);
    const keys = keysDeep(x.document);
    for (const k of ["components", "securitySchemes", "security"]) expect(keys.has(k)).toBe(false);
    const description = op(x, "/users/{id}", "get").description as string;
    expect(description).toContain("Authorization header observed on 1 of 4 requests");
    expect(description).toContain("value redacted");
    expect(JSON.stringify(x)).not.toContain("CANARY");
  });

  it("does not invent endpoints: only candidates of the origin, one operation per method", () => {
    const x = docFor(build(), A);
    expect(Object.keys(obj(paths(x)["/users/{id}"]))).toEqual(["get"]);
    expect(Object.keys(obj(paths(x)["/missing"]))).toEqual(["get"]);
    expect(op(x, "/users/{id}", "get").summary).toBe("Observed GET /users/{id}");
    expect(keysDeep(x.document).has("operationId")).toBe(false);
  });

  it("does not invent response codes and never adds default", () => {
    const x = docFor(build(), A);
    expect(Object.keys(obj(op(x, "/users/{id}", "get").responses))).toEqual(["200", "404"]);
    expect(keysDeep(x.document).has("default")).toBe(false);
    const ok = obj(obj(op(x, "/users/{id}", "get").responses)["200"]);
    expect(ok.description).toBe("Observed 2 times.");
    expect(obj(ok["x-archaeologist"])).toEqual({
      classification: "observed",
      indicator: "Observed multiple times",
      observations: 2,
      findNumbers: [1, 2],
    });
  });

  it("does not assume success: an operation with only errors lists only those", () => {
    const x = docFor(build(), A);
    expect(Object.keys(obj(op(x, "/missing", "get").responses))).toEqual(["404"]);
  });

  it("marks inferred information through x-archaeologist and in descriptions", () => {
    const x = docFor(build(), A);
    const get = op(x, "/users/{id}", "get");
    expect(get.description).toContain("inferred");
    expect(obj(get["x-archaeologist"])).toMatchObject({
      classification: "inferred",
      rule: "F2-template",
    });
    const [id] = get.parameters as Obj[];
    expect(id).toMatchObject({ name: "id", in: "path", required: true });
    expect(obj(id?.["x-archaeologist"])).toMatchObject({
      classification: "inferred",
      presence: { seenIn: 4, of: 4 },
    });
    expect(obj(id?.schema)).toMatchObject({
      type: "integer",
      "x-archaeologist": {
        classification: "inferred",
        indicator: "Inferred from multiple samples",
        rule: "F4-type",
        support: 4,
        outOf: 4,
      },
    });
  });
});

describe("buildOpenApi: what is left out is reported", () => {
  it("leaves out hidden classes, status 0 and non-OpenAPI methods, and counts the entries", () => {
    const x = docFor(build(), A);
    expect(Object.keys(paths(x))).not.toContain("/app.js");
    expect(Object.keys(paths(x))).not.toContain("/pending");
    expect(Object.keys(paths(x))).not.toContain("/dav");
    expect(x.omitted).toEqual([
      { what: "hidden-class", count: 2 },
      { what: "no-response", count: 2 },
      { what: "unsupported-method", count: 1 },
    ]);
  });

  it("never exports unsupported traffic (A3, SPEC §10), even with hidden classes, and counts it", () => {
    const extra = (h: ReturnType<typeof har>) =>
      h
        .entry((e) => e.get(`${A}/live`).status(101))
        .entry((e) => e.post(`${A}/graphql`).jsonBody({ query: "{ me { id } }" }).responseJson({}));
    for (const includeHidden of [false, true]) {
      const x = docFor(build({ includeHidden }, extra), A);
      expect(Object.keys(paths(x))).not.toContain("/live");
      expect(Object.keys(paths(x))).not.toContain("/graphql");
      expect(x.omitted.find((o) => o.what === "unsupported-class")).toEqual({
        what: "unsupported-class",
        count: 2,
      });
    }
  });

  it("states what was left out in info.description, with counts", () => {
    const description = String(obj(docFor(build(), A).document.info).description);
    expect(description).toMatch(/Left out: 2 entries of hidden traffic classes/);
    expect(description).toMatch(/2 entries with no recorded response/);
    expect(description).toMatch(/1 entry with a method OpenAPI 3\.1 has no field for/);
    const clean = String(obj(docFor(build(), B).document.info).description);
    expect(clean).not.toMatch(/Left out/);
  });

  it("includes hidden classes when asked", () => {
    const x = docFor(build({ includeHidden: true }), A);
    expect(Object.keys(paths(x))).toContain("/app.js");
    expect(Object.keys(obj(paths(x)["/users/{id}"]))).toEqual(["get", "options"]);
    expect(x.omitted.find((o) => o.what === "hidden-class")).toBeUndefined();
  });
});

describe("buildOpenApi: evidence and hostile input", () => {
  it("caps find numbers per claim by policy and counts the rest", () => {
    const n = policy.export.findNumbersPerClaim + 3;
    const x = docFor(
      build({}, (h) => {
        for (let i = 0; i < n; i++) h.entry((e) => e.get(`${B}/ping`).responseJson({}));
      }),
      B,
    );
    const ok = obj(obj(obj(op(x, "/ping", "get").responses)["200"])["x-archaeologist"]);
    expect((ok.findNumbers as number[]).length).toBe(policy.export.findNumbersPerClaim);
    expect(ok.findNumbersOmitted).toBe(3);
    expect(ok.observations).toBe(n);
  });

  it("keeps a capture path such as /__proto__ as a literal key and the prototype clean", () => {
    const x = docFor(
      build({}, (h) => h.entry((e) => e.get(`${B}/__proto__`).responseJson({}))),
      B,
    );
    expect(Object.keys(paths(x))).toContain("/__proto__");
    expect(({} as Obj).get).toBeUndefined();
  });

  it("never upgrades a claim in its prose (evidence-integrity rule 8)", () => {
    for (const x of build({ includeHidden: true }))
      for (const text of prose(x.document))
        expect(text).not.toMatch(/\b(required|always|must|guarantee\w*|supports|accepts)\b/i);
  });
});

/** Synthetic capture for parameters and bodies (C7.1b). */
function bodies(): OpenApiExport {
  const h = har({ seed: 72 })
    .entry((e) =>
      e
        .post(`${A}/orders`)
        .query("page", "1")
        .header("X-Request-Id", "r-1")
        .header("Accept", "application/json")
        .header("Authorization", "Bearer CANARY-auth-2")
        .header("X-Api-Key", "CANARY-key-2")
        .jsonBody({ sku: "a", qty: 1 })
        .status(201)
        .responseText('{"id":1,"v":1,"__proto__":1}', "application/json"),
    )
    .entry((e) =>
      e
        .post(`${A}/orders`)
        .query("page", "2")
        .header("X-Request-Id", "r-2")
        .jsonBody({ sku: "b", qty: 2 })
        .status(201)
        .responseJson({ id: 2, v: "two" }),
    )
    .entry((e) => e.post(`${A}/orders`).status(400).responseText("<p>bad</p>", "text/html"))
    .entry((e) => e.get(`${A}/orders`).status(204))
    .entry((e) => e.get(`${A}/orders`).status(204));
  const text = h.text();
  const r = analyze(text, text.length);
  if (!r.ok) throw new Error("fixture must open");
  return docFor(buildOpenApi({ ...r, sourceName: SOURCE }, new ViewContext()), A);
}

const param = (o: Obj, where: string, name: string) =>
  (o.parameters as Obj[] | undefined)?.find((p) => p.in === where && p.name === name);

describe("buildOpenApi: parameters (SPEC F4, F8, A22)", () => {
  it("types query parameters and never marks them required", () => {
    const page = param(op(bodies(), "/orders", "post"), "query", "page");
    expect(page).toBeDefined();
    expect(page?.required).toBeUndefined();
    expect(obj(page?.schema)).toMatchObject({ type: "integer" });
    expect(obj(page?.["x-archaeologist"])).toMatchObject({
      classification: "observed",
      presence: { seenIn: 2, of: 3 },
    });
  });

  it("exports application headers as optional parameters, the rest under observedHeaders", () => {
    const post = op(bodies(), "/orders", "post");
    const id = param(post, "header", "X-Request-Id");
    expect(id).toBeDefined();
    expect(id?.required).toBeUndefined();
    for (const name of ["Accept", "Authorization"])
      expect(param(post, "header", name)).toBeUndefined();
    const seen = obj(post["x-archaeologist"]).observedHeaders as Obj[];
    expect(seen.map((h) => h.name)).toEqual(expect.arrayContaining(["Accept", "Authorization"]));
    expect(seen.find((h) => h.name === "Accept")).toMatchObject({
      presence: { seenIn: 1, of: 3 },
      type: { value: "string" },
    });
  });

  it("writes no parameter value and no secret", () => {
    const text = JSON.stringify(bodies());
    expect(text).not.toContain("CANARY");
    expect(text).not.toContain("r-1");
  });
});

describe("buildOpenApi: bodies and schemas (SPEC F5, F6, F8)", () => {
  it("adds a request body only when one was observed, never required", () => {
    const x = bodies();
    const post = op(x, "/orders", "post");
    const body = obj(post.requestBody);
    expect(body.required).toBeUndefined();
    const json = obj(obj(body.content)["application/json"]);
    expect(obj(json.schema)).toMatchObject({
      type: "object",
      properties: { qty: { type: "integer" }, sku: { type: "string" } },
      required: ["qty", "sku"],
    });
    expect(op(x, "/orders", "get").requestBody).toBeUndefined();
  });

  it("gives no schema to a non-JSON or absent response body", () => {
    const x = bodies();
    const bad = obj(obj(op(x, "/orders", "post").responses)["400"]);
    const html = obj(obj(bad.content)["text/html"]);
    expect(html.schema).toBeUndefined();
    expect(obj(html["x-archaeologist"])).toMatchObject({
      note: "automatic schema inference unavailable",
    });
    expect(obj(obj(op(x, "/orders", "get").responses)["204"]).content).toBeUndefined();
  });

  it("keeps uncertainty: conflicting types stay oneOf and Uncertain", () => {
    const ok = obj(obj(op(bodies(), "/orders", "post").responses)["201"]);
    const schema = obj(obj(obj(ok.content)["application/json"]).schema);
    const v = obj(obj(schema.properties).v);
    expect((v.oneOf as Obj[]).map((b) => b.type)).toEqual(["integer", "string"]);
    expect(obj(v["x-archaeologist"])).toMatchObject({
      indicator: "Uncertain",
      conflict: true,
      presence: { present: 2, of: 2 },
    });
    expect(schema.required).toEqual(["id", "v"]);
  });

  it("keeps a __proto__ property name literal, withholding required from one body", () => {
    const ok = obj(obj(op(bodies(), "/orders", "post").responses)["201"]);
    const schema = obj(obj(obj(ok.content)["application/json"]).schema);
    const props = obj(schema.properties);
    expect(Object.keys(props)).toContain("__proto__");
    expect(obj(obj(props["__proto__"])["x-archaeologist"])).toMatchObject({
      presence: { present: 1, of: 2 },
    });
    expect(({} as Obj).type).toBeUndefined();
  });
});

describe("buildOpenApi: bodies that could not be parsed (C7.G)", () => {
  it("lists the observed media type with no schema and says no body could be parsed", () => {
    const deep = `${"[".repeat(policy.limits.maxBodyJsonDepth + 6)}${"]".repeat(policy.limits.maxBodyJsonDepth + 6)}`;
    const x = docFor(
      build({}, (h) =>
        h.entry((e) => e.post(`${B}/deep`).textBody(deep, "application/json").responseJson({})),
      ),
      B,
    );
    const media = obj(obj(obj(op(x, "/deep", "post").requestBody).content)["application/json"]);
    expect(media.schema).toBeUndefined();
    expect(obj(media["x-archaeologist"])).toMatchObject({
      note: "no body could be parsed",
      sampled: { observed: 1, chosen: 1, parsed: 0 },
    });
  });
});
