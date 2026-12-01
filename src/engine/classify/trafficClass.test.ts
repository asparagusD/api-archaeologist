import { describe, expect, it } from "vitest";
import { parseRequestUrl, type RequestTarget } from "../endpoints/url.ts";
import { evidenceLevel } from "../model/claim.ts";
import type { NormalizedEntry, NormalizedResponse } from "../model/entry.ts";
import { entryIdFromPosition } from "../model/ids.ts";
import { policy } from "../policy.ts";
import {
  TRAFFIC_RULES,
  classifyTraffic,
  hiddenByDefault,
  type TrafficRule,
} from "./trafficClass.ts";

const id = entryIdFromPosition(2); // find number 3

interface Shape {
  url?: string;
  method?: string;
  resourceType?: string;
  webSocketMessages?: boolean;
  requestHeaders?: [string, string][];
  postData?: { mimeType?: string; text?: string };
  response?: Partial<NormalizedResponse> | null;
  responseMime?: string;
}

function entry(s: Shape): NormalizedEntry {
  const response: NormalizedResponse | undefined =
    s.response === null
      ? undefined
      : {
          status: 200,
          headers: [],
          cookies: [],
          ...(s.responseMime === undefined
            ? {}
            : { content: { mimeType: s.responseMime, base64: false } }),
          ...s.response,
        };
  return {
    id,
    meta: {
      webSocketMessages: s.webSocketMessages ?? false,
      ...(s.resourceType === undefined ? {} : { resourceType: s.resourceType }),
    },
    request: {
      method: s.method ?? "GET",
      url: s.url ?? "https://api.example.test/page",
      headers: (s.requestHeaders ?? []).map(([name, value]) => ({
        name,
        lname: name.toLowerCase(),
        value,
      })),
      query: [],
      cookies: [],
      ...(s.postData === undefined ? {} : { postData: s.postData }),
    },
    ...(response === undefined ? {} : { response }),
  };
}

function targetOf(e: NormalizedEntry): RequestTarget {
  const r = parseRequestUrl(e.request.url, e.id);
  if (r.kind !== "http") throw new Error("fixture URL must be HTTP");
  return r.target;
}

function classify(s: Shape, rules = policy.classify) {
  const e = entry(s);
  return classifyTraffic(e, targetOf(e), rules);
}

function ruleOf(s: Shape, rules = policy.classify): string {
  const c = classify(s, rules);
  return c.provenance.kind === "inferred" ? `${c.value} ${c.provenance.rule}` : "observed?";
}

const preflight: Shape = {
  method: "OPTIONS",
  requestHeaders: [["Access-Control-Request-Method", "POST"]],
};
const graphqlBody: Shape = {
  method: "POST",
  url: "https://api.example.test/api",
  postData: { mimeType: "application/json", text: '{"query":"{ a }","variables":{}}' },
};

describe("classifyTraffic: one test per rule (A3)", () => {
  const cases: [TrafficRule, Shape, string][] = [
    ["A3-websocket", { webSocketMessages: true }, "unsupported"],
    ["A3-websocket", { response: { status: 101 } }, "unsupported"],
    ["A3-preflight", preflight, "preflight"],
    ["A3-graphql", { url: "https://api.example.test/v1/GraphQL" }, "unsupported"],
    ["A3-graphql", graphqlBody, "unsupported"],
    [
      "A3-graphql",
      { method: "POST", postData: { mimeType: "application/graphql" } },
      "unsupported",
    ],
    ["A3-no-response", { response: null }, "no-response"],
    ["A3-resource-api", { resourceType: "fetch" }, "api"],
    ["A3-resource-api", { resourceType: "xhr" }, "api"],
    ["A3-json-response", { responseMime: "application/problem+json; charset=utf-8" }, "api"],
    [
      "A3-json-request",
      { method: "POST", postData: { mimeType: "Application/JSON", text: "{}" } },
      "api",
    ],
    ["A3-json-request", { requestHeaders: [["Content-Type", "application/json"]] }, "api"],
    ["A3-resource-static", { resourceType: "stylesheet" }, "static-asset"],
    ["A3-static-media", { responseMime: "image/png" }, "static-asset"],
    ["A3-static-media", { responseMime: "text/javascript; charset=utf-8" }, "static-asset"],
    ["A3-static-extension", { url: "https://cdn.example.test/app.min.JS" }, "static-asset"],
    ["A3-default", { responseMime: "text/html" }, "other"],
  ];
  for (const [rule, shape, cls] of cases) {
    it(`${rule} labels ${cls}`, () => {
      expect(ruleOf(shape)).toBe(`${cls} ${rule}`);
    });
  }

  it("labels an entry no rule matches as other", () => {
    expect(ruleOf({ url: "https://api.example.test/download" })).toBe("other A3-default");
  });
});

describe("classifyTraffic: claims", () => {
  it("is an inferred claim with the rule, 1 of 1 support and the find number", () => {
    const c = classify({ resourceType: "xhr" });
    expect(c).toEqual({
      value: "api",
      provenance: {
        kind: "inferred",
        rule: "A3-resource-api",
        support: 1,
        outOf: 1,
        entryIds: [3],
        conflict: false,
        limits: [],
      },
    });
    // One entry is one sample: the label alone is Uncertain until a candidate aggregates (C4.5).
    expect(evidenceLevel(c.provenance)).toBe("Uncertain");
  });

  it("explains every rule with fixed, value-free words", () => {
    expect(TRAFFIC_RULES["A3-graphql"].explanation).toBe("GraphQL, not analysed per operation");
    for (const rule of Object.keys(TRAFFIC_RULES)) {
      expect(TRAFFIC_RULES[rule as TrafficRule].explanation.length).toBeGreaterThan(0);
    }
  });
});

describe("classifyTraffic: precedence follows policy.classify.ruleOrder", () => {
  it("puts unsupported, preflight and no-response before api and static signals", () => {
    expect(ruleOf({ ...preflight, webSocketMessages: true })).toBe("unsupported A3-websocket");
    expect(ruleOf({ ...preflight, url: "https://api.example.test/graphql" })).toBe(
      "preflight A3-preflight",
    );
    expect(ruleOf({ ...graphqlBody, response: null })).toBe("unsupported A3-graphql");
    expect(ruleOf({ resourceType: "xhr", response: null })).toBe("no-response A3-no-response");
  });

  it("lets any API signal win over a static one, so API calls are never hidden", () => {
    expect(ruleOf({ resourceType: "fetch", responseMime: "image/png" })).toBe(
      "api A3-resource-api",
    );
    expect(ruleOf({ resourceType: "script", responseMime: "application/json" })).toBe(
      "api A3-json-response",
    );
    expect(
      ruleOf({
        url: "https://a.test/data.js",
        requestHeaders: [["content-type", "application/json"]],
      }),
    ).toBe("api A3-json-request");
  });

  it("reads the order from policy, not from code", () => {
    const reversed = { ...policy.classify, ruleOrder: [...policy.classify.ruleOrder].reverse() };
    expect(ruleOf({ resourceType: "fetch", responseMime: "image/png" }, reversed)).toBe(
      "static-asset A3-static-media",
    );
  });
});

describe("classifyTraffic: hostile and bounded input", () => {
  it("does not take a body over the size or depth limit as GraphQL", () => {
    const deep = `${"[".repeat(policy.limits.maxBodyJsonDepth + 1)}${"]".repeat(policy.limits.maxBodyJsonDepth + 1)}`;
    const shape = (text: string): Shape => ({
      method: "POST",
      url: "https://api.example.test/api",
      postData: { text },
    });
    expect(ruleOf(shape(deep))).toBe("other A3-default");
    expect(ruleOf(shape('{"query": 1}'))).toBe("other A3-default");
    expect(ruleOf(shape('{"__proto__":{"query":"x"}}'))).toBe("other A3-default");
    expect(ruleOf(shape("not json"))).toBe("other A3-default");
  });

  it("accepts a GraphQL batch only when every item has a query string", () => {
    const batch = (text: string): Shape => ({ method: "POST", postData: { text } });
    expect(ruleOf(batch('[{"query":"a"},{"query":"b"}]'))).toBe("unsupported A3-graphql");
    expect(ruleOf(batch('[{"query":"a"},{"q":"b"}]'))).toBe("other A3-default");
    expect(ruleOf(batch("[]"))).toBe("other A3-default");
  });
});

describe("hiddenByDefault (view setting; nothing is deleted)", () => {
  it("hides static assets and preflights only", () => {
    expect(hiddenByDefault("static-asset")).toBe(true);
    expect(hiddenByDefault("preflight")).toBe(true);
    for (const c of ["api", "no-response", "unsupported", "other"] as const) {
      expect(hiddenByDefault(c)).toBe(false);
    }
  });
});
