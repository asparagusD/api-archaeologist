import { describe, expect, it } from "vitest";
import { entryIdFromPosition } from "../model/ids.ts";
import { originKey, parseRequestUrl, type RequestTarget } from "./url.ts";

const id = entryIdFromPosition(4); // find number 5

function target(text: string): RequestTarget {
  const result = parseRequestUrl(text, id);
  if (result.kind !== "http") throw new Error(`expected an HTTP target, got ${result.kind}`);
  return result.target;
}

describe("parseRequestUrl: origins (A1)", () => {
  it("makes default ports explicit, so the same origin compares equal", () => {
    expect(target("https://api.example.test/a").origin).toEqual({
      scheme: "https",
      host: "api.example.test",
      port: 443,
    });
    expect(originKey(target("https://api.example.test/a").origin)).toBe(
      originKey(target("https://api.example.test:443/a").origin),
    );
    expect(target("http://api.example.test/a").origin.port).toBe(80);
    expect(target("http://[::1]:8080/a").origin).toEqual({
      scheme: "http",
      host: "[::1]",
      port: 8080,
    });
  });

  it("gives different origins for a different scheme or port", () => {
    const keys = [
      "https://a.test/x",
      "http://a.test/x",
      "https://a.test:8443/x",
      "https://b.test/x",
    ].map((u) => originKey(target(u).origin));
    expect(new Set(keys).size).toBe(4);
    expect(keys).toEqual([
      "https://a.test:443",
      "http://a.test:80",
      "https://a.test:8443",
      "https://b.test:443",
    ]);
  });
});

describe("parseRequestUrl: raw path and segments (ADR-0012)", () => {
  it("keeps a trailing slash and empty segments", () => {
    expect(target("https://a.test/users").segments).toEqual(["users"]);
    expect(target("https://a.test/users/").segments).toEqual(["users", ""]);
    expect(target("https://a.test/a//b").segments).toEqual(["a", "", "b"]);
    expect(target("https://a.test/").segments).toEqual([""]);
  });

  it("reports an empty path as /, the request target HTTP sends", () => {
    const t = target("https://a.test?x=1");
    expect(t.path).toBe("/");
    expect(t.segments).toEqual([""]);
  });

  it("never decodes, re-encodes or resolves the observed path", () => {
    const cases: [string, string, string[]][] = [
      ["https://a.test/a%2Fb/c", "/a%2Fb/c", ["a%2Fb", "c"]],
      ["https://a.test/%31%32345", "/%31%32345", ["%31%32345"]],
      ["https://a.test/a/../b", "/a/../b", ["a", "..", "b"]],
      ["https://a.test/%2e%2e/x", "/%2e%2e/x", ["%2e%2e", "x"]],
      ["https://a.test/a b/é", "/a b/é", ["a b", "é"]],
      ["https://a.test/a/{x}", "/a/{x}", ["a", "{x}"]],
      ["HTTPS://A.TEST:443/Users/X", "/Users/X", ["Users", "X"]],
      ["https://u:p@a.test/p", "/p", ["p"]],
    ];
    for (const [url, path, segments] of cases) {
      const t = target(url);
      expect(t.path, JSON.stringify(url)).toBe(path);
      expect(t.segments, JSON.stringify(url)).toEqual(segments);
    }
  });

  it("excludes the query and the fragment from the path", () => {
    expect(target("https://a.test/p/q?x=1#frag").path).toBe("/p/q");
    expect(target("https://a.test/p#frag?x").path).toBe("/p");
  });

  it("ignores leading and trailing spaces and controls, as the URL Standard does", () => {
    expect(target(" \u0001https://a.test/p \n").path).toBe("/p");
  });
});

describe("parseRequestUrl: raw query pairs", () => {
  it("splits on & and the first =, without decoding, keeping order and repeats", () => {
    expect(target("https://a.test/p?b=2&a=%41+x&b=3&flag&e=&x=a=b#f").query).toEqual([
      { name: "b", value: "2" },
      { name: "a", value: "%41+x" },
      { name: "b", value: "3" },
      { name: "flag" },
      { name: "e", value: "" },
      { name: "x", value: "a=b" },
    ]);
  });

  it("skips empty pieces and gives no pairs without a query", () => {
    expect(target("https://a.test/p?&&a=1&").query).toEqual([{ name: "a", value: "1" }]);
    expect(target("https://a.test/p?").query).toEqual([]);
    expect(target("https://a.test/p").query).toEqual([]);
  });
});

describe("parseRequestUrl: credentials flag", () => {
  it("flags userinfo without keeping it", () => {
    const t = target("https://user:CANARY-PW-URL@a.test/p");
    expect(t.hasCredentials).toBe(true);
    expect(JSON.stringify(t)).not.toContain("CANARY");
    expect(target("https://user@a.test/p").hasCredentials).toBe(true);
    expect(target("https://a.test/p@x").hasCredentials).toBe(false);
  });
});

describe("parseRequestUrl: excluded and unparseable URLs", () => {
  it("excludes every non-HTTP scheme with a value-free info diagnostic", () => {
    const excluded = [
      "data:text/plain,CANARY-DATA",
      "blob:https://a.test/0b8e9c2a-0000-4000-8000-000000000000",
      "chrome-extension://abcdefghijklmnop/page.js",
      "moz-extension://0b8e9c2a-0000-4000-8000-000000000000/x.js",
      "ws://a.test/socket",
      "wss://a.test/socket",
      "about:blank",
      "ftp://a.test/file",
      "file:///C:/x",
    ];
    for (const url of excluded) {
      const result = parseRequestUrl(url, id);
      expect(result, url).toEqual({
        kind: "excluded",
        diagnostic: { code: "non-http-scheme", severity: "info", entryId: 5, field: "request.url" },
      });
    }
  });

  it("excludes URLs whose raw text the parser reads differently (ADR-0012)", () => {
    const ambiguous = [
      "https:a.test/x",
      "https:/a.test/x",
      "https:///a.test/x",
      "https:\\\\a.test\\x",
      "https://a.test\\admin",
      "https://a.test/a\\b",
      "ht\ttps://a.test/x",
      "https://a.te\nst/x",
      "https://a.test/p\tq",
      "https://a.test/p\rq",
      "https://u@v@a.test/x",
      "https://bücher.example/x",
      "https://a.test:0443/x",
    ];
    for (const url of ambiguous) {
      expect(parseRequestUrl(url, id), JSON.stringify(url)).toEqual({
        kind: "excluded",
        diagnostic: {
          code: "ambiguous-url",
          severity: "warning",
          entryId: 5,
          field: "request.url",
        },
      });
    }
  });

  it("gives an unparseable URL a value-free diagnostic and no target", () => {
    for (const url of ["/relative/path", "", "https://exa mple.test/CANARY", "https://"]) {
      const result = parseRequestUrl(url, id);
      expect(result, JSON.stringify(url)).toEqual({
        kind: "unparseable",
        diagnostic: {
          code: "unparseable-url",
          severity: "skipped",
          entryId: 5,
          field: "request.url",
        },
      });
    }
  });

  it("finishes in linear time on a 1 MB hostile URL", () => {
    const hostile = `https://a.test/${"/".repeat(500_000)}?${"&=".repeat(250_000)}`;
    const started = performance.now();
    const t = target(hostile);
    expect(performance.now() - started).toBeLessThan(500);
    expect(t.segments.length).toBe(500_001);
  });
});
