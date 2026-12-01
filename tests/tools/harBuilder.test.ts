import { describe, expect, it } from "vitest";
import { har } from "../../tools/fixtures/harBuilder.ts";

type Obj = Record<string, unknown>;
const entryOf = (doc: Obj, i = 0) => ((doc["log"] as Obj)["entries"] as Obj[])[i] as Obj;
const sub = (o: Obj, k: string) => o[k] as Obj;

describe("har builder", () => {
  it("builds a HAR 1.2 document with every required entry field", () => {
    const doc = har()
      .entry((e) => e.get("https://api.example.test/a"))
      .build() as Obj;
    const log = sub(doc, "log");
    expect(log["version"]).toBe("1.2");
    expect(sub(log, "creator")["name"]).toBeTypeOf("string");
    const e = entryOf(doc);
    for (const k of ["startedDateTime", "time", "request", "response", "cache", "timings"]) {
      expect(e, k).toHaveProperty(k);
    }
    const req = sub(e, "request");
    for (const k of ["method", "url", "httpVersion", "cookies", "headers", "queryString"]) {
      expect(req, k).toHaveProperty(k);
    }
    const res = sub(e, "response");
    for (const k of ["status", "statusText", "headers", "content", "redirectURL"]) {
      expect(res, k).toHaveProperty(k);
    }
    expect(req["headersSize"]).toBe(-1);
  });

  it("is deterministic for a seed and varies timings across seeds", () => {
    const make = (seed: number) =>
      har({ seed })
        .entry((e) => e.get("https://a.test/1"))
        .entry((e) => e.get("https://a.test/2"))
        .text();
    expect(make(7)).toBe(make(7));
    expect(make(7)).not.toBe(make(8));
  });

  it("records method, query, headers, JSON request body and status", () => {
    const e = entryOf(
      har()
        .entry((b) =>
          b
            .request("POST", "https://a.test/items")
            .query("page", "2")
            .query("q", "a b")
            .header("Content-Type", "application/json")
            .jsonBody({ name: "x" })
            .status(201, "Created")
            .responseHeader("X-Trace", "t1"),
        )
        .build(),
    );
    const req = sub(e, "request");
    expect(req["method"]).toBe("POST");
    expect(req["url"]).toBe("https://a.test/items?page=2&q=a+b");
    expect(req["queryString"]).toEqual([
      { name: "page", value: "2" },
      { name: "q", value: "a b" },
    ]);
    expect(req["headers"]).toEqual([{ name: "Content-Type", value: "application/json" }]);
    expect(req["postData"]).toEqual({ mimeType: "application/json", text: '{"name":"x"}' });
    expect(req["bodySize"]).toBe(12);
    const res = sub(e, "response");
    expect([res["status"], res["statusText"]]).toEqual([201, "Created"]);
    expect(res["headers"]).toEqual([{ name: "X-Trace", value: "t1" }]);
  });

  it("encodes text, JSON and binary response bodies as a browser HAR does", () => {
    const doc = har()
      .entry((e) => e.get("https://a.test/t").responseText("hello", "text/plain"))
      .entry((e) => e.get("https://a.test/j").responseJson([1, 2]))
      .entry((e) =>
        e.get("https://a.test/b").responseBinary(new Uint8Array([0, 255, 7]), "image/png"),
      )
      .build() as Obj;
    expect(sub(sub(entryOf(doc, 0), "response"), "content")).toEqual({
      size: 5,
      mimeType: "text/plain",
      text: "hello",
    });
    expect(sub(sub(entryOf(doc, 1), "response"), "content")).toEqual({
      size: 5,
      mimeType: "application/json",
      text: "[1,2]",
    });
    expect(sub(sub(entryOf(doc, 2), "response"), "content")).toEqual({
      size: 3,
      mimeType: "image/png",
      text: "AP8H",
      encoding: "base64",
    });
  });

  it("breaks entries and the document on purpose", () => {
    const doc = har()
      .entry((e) => e.get("https://a.test/x").drop("request.method"))
      .entry((e) => e.get("https://a.test/y").set("response.status", "200"))
      .entry((e) => e.get("https://a.test/z").set("request.headers", {}))
      .set("log.version", 12)
      .build() as Obj;
    expect(sub(entryOf(doc, 0), "request")).not.toHaveProperty("method");
    expect(sub(entryOf(doc, 1), "response")["status"]).toBe("200");
    expect(sub(entryOf(doc, 2), "request")["headers"]).toEqual({});
    expect(sub(doc, "log")["version"]).toBe(12);
    expect(har().drop("log.entries").build()).toEqual({
      log: { version: "1.2", creator: expect.anything() as unknown },
    });
  });

  it("refuses prototype paths and missing parents in break helpers", () => {
    expect(() => har().set("__proto__.polluted", true).build()).toThrow(/path/);
    expect(() => har().set("log.nothing.here", 1).build()).toThrow(/path/);
    expect(({} as Obj)["polluted"]).toBeUndefined();
  });
});
