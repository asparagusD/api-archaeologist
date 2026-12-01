import { describe, expect, it } from "vitest";
import type { HarField } from "../model/diagnostic.ts";
import type { NormalizedEntry } from "../model/entry.ts";
import { normalizeEntry } from "./normalizeEntry.ts";

const CANARY = "CANARY-normalize-1";

type Raw = Record<string, unknown>;

function valid(): Raw {
  return {
    startedDateTime: "2026-01-01T09:00:00.000Z",
    time: 42.5,
    serverIPAddress: "10.0.0.1",
    pageref: "page_1",
    _resourceType: "xhr",
    request: {
      method: "POST",
      url: "https://api.example.test/a/b?x=1&y=two%20words",
      httpVersion: "HTTP/1.1",
      headers: [{ name: "Content-Type", value: "application/json" }],
      queryString: [
        { name: "x", value: "1" },
        { name: "y", value: "two%20words" },
      ],
      cookies: [{ name: "sid", value: CANARY }],
      postData: {
        mimeType: "multipart/form-data",
        text: "--b",
        params: [{ name: "file", fileName: "a.png", contentType: "image/png" }],
      },
      headersSize: 120,
      bodySize: 3,
    },
    response: {
      status: 201,
      statusText: "Created",
      httpVersion: "HTTP/1.1",
      headers: [{ name: "Set-Cookie", value: CANARY }],
      cookies: [{ name: "sid", value: CANARY }],
      content: { size: 11, mimeType: "application/json", text: '{"ok":true}' },
      redirectURL: "https://api.example.test/next",
      headersSize: 80,
      bodySize: 11,
    },
  };
}

/** A copy of `base` with the value at `path` replaced, or removed when `value` is DROP. */
const DROP = Symbol("drop");
function edit(base: Raw, path: string, value: unknown): Raw {
  const copy = structuredClone(base);
  const keys = path.split(".");
  let node = copy;
  for (const k of keys.slice(0, -1)) node = node[k] as Raw;
  const last = keys[keys.length - 1] ?? "";
  if (value === DROP) delete node[last];
  else node[last] = value;
  return copy;
}

const run = (raw: unknown, position = 0) => normalizeEntry(raw, position);
function entryOf(raw: unknown): NormalizedEntry {
  const r = run(raw);
  if (r.entry === undefined) throw new Error("expected an entry");
  return r.entry;
}

type Row = [HarField, string, unknown, (e: NormalizedEntry) => unknown, unknown];
const ROWS: Row[] = [
  [
    "entry.startedDateTime",
    "startedDateTime",
    5,
    (e) => e.meta.startedDateTime,
    "2026-01-01T09:00:00.000Z",
  ],
  ["entry.time", "time", "42", (e) => e.meta.time, 42.5],
  ["entry.serverIPAddress", "serverIPAddress", [], (e) => e.meta.serverIPAddress, "10.0.0.1"],
  ["entry.pageref", "pageref", {}, (e) => e.meta.pageref, "page_1"],
  ["entry._resourceType", "_resourceType", 1, (e) => e.meta.resourceType, "xhr"],
  ["request.httpVersion", "request.httpVersion", 1.1, (e) => e.request.httpVersion, "HTTP/1.1"],
  ["request.headers", "request.headers", {}, (e) => e.request.headers.length, 1],
  ["request.queryString", "request.queryString", "x=1", (e) => e.request.queryString?.length, 2],
  ["request.cookies", "request.cookies", "sid=1", (e) => e.request.cookies.length, 1],
  ["request.postData", "request.postData", "text", (e) => e.request.postData?.text, "--b"],
  ["request.headersSize", "request.headersSize", "120", (e) => e.request.headersSize, 120],
  ["request.bodySize", "request.bodySize", true, (e) => e.request.bodySize, 3],
  ["response.statusText", "response.statusText", 1, (e) => e.response?.statusText, "Created"],
  ["response.httpVersion", "response.httpVersion", 2, (e) => e.response?.httpVersion, "HTTP/1.1"],
  ["response.headers", "response.headers", "x", (e) => e.response?.headers.length, 1],
  ["response.cookies", "response.cookies", {}, (e) => e.response?.cookies.length, 1],
  ["response.content", "response.content", [], (e) => e.response?.content?.size, 11],
  ["response.content.size", "response.content.size", "11", (e) => e.response?.content?.size, 11],
  [
    "response.content.mimeType",
    "response.content.mimeType",
    5,
    (e) => e.response?.content?.mimeType,
    "application/json",
  ],
  [
    "response.content.text",
    "response.content.text",
    {},
    (e) => e.response?.content?.text,
    '{"ok":true}',
  ],
  [
    "response.redirectURL",
    "response.redirectURL",
    0,
    (e) => e.response?.redirectURL,
    "https://api.example.test/next",
  ],
  ["response.headersSize", "response.headersSize", 1.5, (e) => e.response?.headersSize, 80],
  ["response.bodySize", "response.bodySize", "11", (e) => e.response?.bodySize, 11],
];
const EMPTY: Record<string, unknown> = {
  "request.headers": 0,
  "request.cookies": 0,
  "response.headers": 0,
  "response.cookies": 0,
};

describe("normalizeEntry: each field present, missing, null and wrong-typed", () => {
  it.each(ROWS)("%s", (field, path, wrong, pick, present) => {
    const base = valid();
    const absent = EMPTY[path] ?? undefined;
    expect(pick(entryOf(base))).toEqual(present);
    for (const value of [DROP, null]) {
      const r = run(edit(base, path, value));
      expect(r.entry && pick(r.entry)).toEqual(absent);
      expect(r.diagnostics).toEqual([]);
    }
    const r = run(edit(base, path, wrong));
    expect(r.entry && pick(r.entry)).toEqual(absent);
    expect(r.diagnostics).toEqual([
      { code: "field-wrong-type", severity: "warning", entryId: 1, field },
    ]);
  });
});

describe("normalizeEntry: request", () => {
  it("keeps the method as observed and the URL as the raw string", () => {
    const e = entryOf(
      edit(edit(valid(), "request.method", "get"), "request.url", "HTTPS://A.test/%7e?"),
    );
    expect([e.request.method, e.request.url]).toEqual(["get", "HTTPS://A.test/%7e?"]);
    expect(e.id).toBe(1);
  });

  it("keeps duplicate headers in order, with an ASCII lower-case name for comparison", () => {
    const headers = [
      { name: "X-Trace", value: "1" },
      { name: "x-trace", value: "2" },
      { name: "ACCEPT", value: "*/*" },
    ];
    expect(entryOf(edit(valid(), "request.headers", headers)).request.headers).toEqual([
      { name: "X-Trace", lname: "x-trace", value: "1" },
      { name: "x-trace", lname: "x-trace", value: "2" },
      { name: "ACCEPT", lname: "accept", value: "*/*" },
    ]);
  });

  it("drops list items that are not name/value strings and counts them", () => {
    const headers = [{ name: "A", value: "1" }, null, { name: 2, value: "x" }, { name: "B" }, "C"];
    const r = run(edit(valid(), "request.headers", headers));
    expect(r.entry?.request.headers).toEqual([{ name: "A", lname: "a", value: "1" }]);
    expect(r.diagnostics).toEqual([
      {
        code: "field-wrong-type",
        severity: "warning",
        entryId: 1,
        field: "request.headers",
        detail: { actual: 4 },
      },
    ]);
  });

  it("reads query pairs from the URL, decoded and in order, beside the HAR queryString", () => {
    const e = entryOf(valid());
    expect(e.request.query).toEqual([
      { name: "x", value: "1" },
      { name: "y", value: "two words" },
    ]);
    expect(e.request.queryString).toEqual([
      { name: "x", value: "1" },
      { name: "y", value: "two%20words" },
    ]);
    const decoded = edit(valid(), "request.queryString", [
      { name: "x", value: "1" },
      { name: "y", value: "two words" },
    ]);
    expect(run(decoded).diagnostics).toEqual([]);
  });

  it("reports a queryString that matches neither form of the URL's query, keeping both", () => {
    const r = run(edit(valid(), "request.queryString", [{ name: "x", value: "2" }]));
    expect(r.entry?.request.query).toHaveLength(2);
    expect(r.entry?.request.queryString).toEqual([{ name: "x", value: "2" }]);
    expect(r.diagnostics).toEqual([
      {
        code: "query-string-mismatch",
        severity: "warning",
        entryId: 1,
        field: "request.queryString",
      },
    ]);
  });

  it("keeps postData fields and params, including file parts without a value", () => {
    expect(entryOf(valid()).request.postData).toEqual({
      mimeType: "multipart/form-data",
      text: "--b",
      params: [{ name: "file", fileName: "a.png", contentType: "image/png" }],
    });
  });

  it("treats a HAR size of -1 as unknown without a diagnostic", () => {
    const r = run(edit(edit(valid(), "request.headersSize", -1), "request.bodySize", -1));
    expect([r.entry?.request.headersSize, r.entry?.request.bodySize, r.diagnostics]).toEqual([
      undefined,
      undefined,
      [],
    ]);
  });

  it("treats a negative total time as unknown without a diagnostic", () => {
    const r = run(edit(valid(), "time", -1));
    expect([r.entry?.meta.time, r.diagnostics]).toEqual([undefined, []]);
  });

  it("flags WebSocket messages without keeping them", () => {
    expect(entryOf(valid()).meta.webSocketMessages).toBe(false);
    const e = entryOf(edit(valid(), "_webSocketMessages", [{ data: CANARY }]));
    expect(e.meta.webSocketMessages).toBe(true);
    expect(JSON.stringify(e)).not.toContain(`"data"`);
  });
});

describe("normalizeEntry: response", () => {
  it.each<[string, unknown]>([
    ["missing", DROP],
    ["null", null],
  ])("labels a %s response as no observed response and keeps the entry", (_name, value) => {
    const r = run(edit(valid(), "response", value));
    expect(r.entry?.response).toBeUndefined();
    expect(r.diagnostics).toEqual([
      { code: "no-response", severity: "info", entryId: 1, field: "response" },
    ]);
  });

  it("labels status 0 as no observed response", () => {
    const r = run(edit(valid(), "response.status", 0));
    expect(r.entry?.request.method).toBe("POST");
    expect(r.entry?.response).toBeUndefined();
    expect(r.diagnostics).toEqual([
      { code: "no-response", severity: "info", entryId: 1, field: "response.status" },
    ]);
  });

  it("names a response of the wrong type and labels it as no observed response", () => {
    const r = run(edit(valid(), "response", "200 OK"));
    expect(r.entry?.response).toBeUndefined();
    expect(r.diagnostics.map((d) => d.code)).toEqual(["field-wrong-type", "no-response"]);
  });

  it.each<[string, unknown, string]>([
    ["out of range", 999, "status-out-of-range"],
    ["below 100", 99, "status-out-of-range"],
    ["not an integer", 200.5, "status-out-of-range"],
    ["missing", DROP, "status-out-of-range"],
    ["a string", "200", "field-wrong-type"],
  ])("keeps a response whose status is %s, without a status", (_name, status, code) => {
    const r = run(edit(valid(), "response.status", status));
    expect(r.entry?.response?.statusText).toBe("Created");
    expect(r.entry?.response?.status).toBeUndefined();
    expect(r.diagnostics).toEqual([
      { code, severity: "warning", entryId: 1, field: "response.status" },
    ]);
  });

  it("keeps the content encoding and notes base64 in any case", () => {
    expect(entryOf(valid()).response?.content?.base64).toBe(false);
    for (const encoding of ["base64", "BASE64"]) {
      const c = entryOf(edit(valid(), "response.content.encoding", encoding)).response?.content;
      expect([c?.encoding, c?.base64]).toEqual([encoding, true]);
    }
  });

  it("treats a content size of -1 as unknown without a diagnostic", () => {
    const r = run(edit(valid(), "response.content.size", -1));
    expect([r.entry?.response?.content?.size, r.diagnostics]).toEqual([undefined, []]);
  });
});

describe("normalizeEntry: skipped entries", () => {
  it.each<[string, unknown, string, HarField]>([
    ["not an object", 5, "entry-not-object", "entry"],
    ["an array", [], "entry-not-object", "entry"],
    ["null", null, "entry-not-object", "entry"],
    ["no request", edit(valid(), "request", DROP), "missing-request", "request"],
    ["request not an object", edit(valid(), "request", "GET /"), "missing-request", "request"],
    ["no method", edit(valid(), "request.method", DROP), "missing-method", "request.method"],
    [
      "method of the wrong type",
      edit(valid(), "request.method", 7),
      "missing-method",
      "request.method",
    ],
    ["empty method", edit(valid(), "request.method", ""), "missing-method", "request.method"],
    ["no URL", edit(valid(), "request.url", DROP), "missing-url", "request.url"],
    ["URL of the wrong type", edit(valid(), "request.url", 5), "missing-url", "request.url"],
    ["relative URL", edit(valid(), "request.url", "/a/b"), "unparseable-url", "request.url"],
    [
      "URL that is not a URL",
      edit(valid(), "request.url", `${CANARY} x`),
      "unparseable-url",
      "request.url",
    ],
  ])("%s", (_name, raw, code, field) => {
    const r = run(raw, 6);
    expect(r.entry).toBeUndefined();
    expect(r.diagnostics).toEqual([{ code, severity: "skipped", entryId: 7, field }]);
    expect(JSON.stringify(r)).not.toContain(CANARY);
  });

  it("reads own properties only, so a prototype key never supplies a request", () => {
    const raw: unknown = JSON.parse(
      `{"__proto__": ${JSON.stringify({ request: valid()["request"] })}}`,
    );
    expect(run(raw).diagnostics[0]?.code).toBe("missing-request");
  });
});
