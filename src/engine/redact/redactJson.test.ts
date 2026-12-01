import { describe, expect, it } from "vitest";
import { policy } from "../policy.ts";
import { RedactionReport } from "./redact.ts";
import { redactJsonText } from "./redactJson.ts";

// Synthetic canaries and shapes only.
const R = policy.redact.placeholder;
const run = (chars: string, n: number) => chars.repeat(Math.ceil(n / chars.length)).slice(0, n);
const JWT = `eyJ${run("hbGciOi", 20)}.${run("eyJzdWIi", 24)}.${run("c2lnbmF0", 30)}`;
const OPAQUE = run("xY7", 40);
const fresh = () => new RedactionReport();
describe("redactJsonText (A15: captured tokens kept, values replaced)", () => {
  const json = (text: string, report = fresh()) => redactJsonText(text, "request", report);

  it("hides nested sensitive keys in any case, keeping the layout", () => {
    const text = '{\n  "user": {"name": "ada", "PassWord": "CANARY-13"},\n  "n": 1.0\n}';
    expect(json(text)).toEqual({
      kind: "text",
      text: `{\n  "user": {"name": "ada", "PassWord": "${R}"},\n  "n": 1.0\n}`,
    });
  });

  it("hides a sensitive key's whole value: object, array, number, null", () => {
    const text =
      '{"credentials":{"a":"x","b":[1,2]},"tokens":["CANARY-14","CANARY-15"],"pin":1,"secret":12345,"sid":null}';
    expect(json(text)).toEqual({
      kind: "text",
      text: `{"credentials":"${R}","tokens":["CANARY-14","CANARY-15"],"pin":1,"secret":"${R}","sid":"${R}"}`,
    });
  });

  it("hides arrays of secret-shaped strings under innocent keys, and escaped keys", () => {
    const text = `[{"items":["${JWT}","plain","${OPAQUE}"]},{"\\u0070assword":"CANARY-16"}]`;
    expect(json(text)).toEqual({
      kind: "text",
      text: `[{"items":["${R}","plain","${R}"]},{"\\u0070assword":"${R}"}]`,
    });
  });

  it("is tolerant: a truncated body still hides what follows a sensitive key", () => {
    expect(json('{"a":1,"password":"CANARY-1')).toEqual({
      kind: "text",
      text: `{"a":1,"password":"${R}"`,
    });
  });

  it("withholds a body nested deeper than the policy limit whole (5,000 levels)", () => {
    const report = fresh();
    const deep = `${"[".repeat(5_000)}"CANARY-17"${"]".repeat(5_000)}`;
    expect(json(deep, report)).toEqual({ kind: "too-deep" });
    expect(report.entries()).toEqual([
      { location: "request.body", rule: "body-too-deep", count: 1 },
    ]);
    const atLimit = `${"[".repeat(policy.limits.maxBodyJsonDepth)}1${"]".repeat(policy.limits.maxBodyJsonDepth)}`;
    expect(json(atLimit).kind).toBe("text");
  });

  it("keeps hostile keys as text and leaves prototypes alone", () => {
    expect(json('{"__proto__":{"admin":true}}')).toEqual({
      kind: "text",
      text: '{"__proto__":{"admin":true}}',
    });
    expect(({} as Record<string, unknown>)["admin"]).toBeUndefined();
  });
});

describe("redactJsonText: leaks found in review (ADR-0016)", () => {
  const json = (text: string) => redactJsonText(text, "response", fresh());

  it("replaces a secret-shaped key and keeps its value's structure", () => {
    expect(json(`{"sessions":{"${OPAQUE}":{"n":1}}}`)).toEqual({
      kind: "text",
      text: `{"sessions":{"${R}":{"n":1}}}`,
    });
  });

  it("redacts URLs inside string values", () => {
    expect(json('{"next":"https://api.test/items?page=2&api_key=CANARY-18"}')).toEqual({
      kind: "text",
      text: `{"next":"https://api.test/items?page=2&api_key=${R}"}`,
    });
  });

  it("redacts the rest as text from the first syntax error: a bare key", () => {
    expect(json('{"a":1, password: "CANARY-19"}')).toEqual({
      kind: "text",
      text: `{"a":1, password: "${R}"}`,
    });
  });

  it("redacting twice equals redacting once", () => {
    const input = `{"password":"a","list":["${JWT}"],"o":{"secret":{"x":1}},"u":"https://x.test/?token=b"}`;
    const once = json(input);
    const twice = once.kind === "text" ? json(once.text) : once;
    expect(twice).toEqual(once);
  });
});
