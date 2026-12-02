import { describe, expect, expectTypeOf, it } from "vitest";
import { policy } from "../policy.ts";
import {
  safeBody,
  safeCookieValue,
  safeHeaderValue,
  safeLiteral,
  safeNamedValue,
  safeToken,
  safeUrl,
  ViewContext,
  visible,
  type SafeText,
} from "./safe.ts";

const R = policy.redact.placeholder;
const O = "https://api.test:443";

describe("SafeText (type level)", () => {
  it("cannot be made from a plain string", () => {
    const plain = "captured";
    // @ts-expect-error: a plain string is not SafeText
    const text: SafeText = plain;
    expectTypeOf<string>().not.toMatchTypeOf<SafeText>();
    expectTypeOf<SafeText>().toMatchTypeOf<string>();
    expect(typeof text).toBe("string");
  });

  it("safeLiteral accepts numbers and SafeText, not plain strings", () => {
    const ctx = new ViewContext();
    const name = safeToken("page", ctx, "query");
    expect(safeLiteral`${name} seen in ${2} of ${3}`).toBe("page seen in 2 of 3");
    // @ts-expect-error: an interpolated plain string would bypass redaction
    const bypass = safeLiteral`${"raw"}`;
    expect(typeof bypass).toBe("string");
  });
});

describe("escaping (T9)", () => {
  it("makes control, bidirectional and zero-width characters visible", () => {
    const text = `a\u202Eb\u0007c\u200Bd\u2066e\nf`;
    expect(visible(text)).toBe("a\\u{202e}b\\u{7}c\\u{200b}d\\u{2066}e\\u{a}f");
    expect(safeToken(text, new ViewContext(), "url")).toBe(visible(text));
    // Unicode line and paragraph separators: line breaks to YAML 1.1 readers and to some viewers.
    expect(visible("a\u2028b\u2029c\u0085d")).toBe("a\\u{2028}b\\u{2029}c\\u{85}d");
    expect(safeUrl(`/users/txt\u202E.exe`, O, new ViewContext())).toBe("/users/txt\\u{202e}.exe");
  });
});

describe("constructors redact before escaping", () => {
  it("headers, query, cookies, URLs and bodies show the placeholder and report the rule", () => {
    const ctx = new ViewContext();
    const auth = safeHeaderValue(
      { name: "Authorization", lname: "authorization", value: "CANARY-a" },
      "request",
      O,
      ctx,
    );
    expect(auth).toEqual({ text: R, redacted: true });
    expect(safeNamedValue("api_key", "CANARY-b", "query", O, ctx)).toEqual({
      text: R,
      redacted: true,
    });
    expect(safeNamedValue("user[password]", "CANARY-c", "form", O, ctx)).toEqual({
      text: R,
      redacted: true,
    });
    expect(safeNamedValue("page", "2", "query", O, ctx)).toEqual({ text: "2", redacted: false });
    expect(safeCookieValue("CANARY-d", "response", ctx)).toEqual({ text: R, redacted: true });
    expect(safeUrl("https://u:CANARY-e@api.test/?token=CANARY-f", O, ctx)).toBe(
      `https://REDACTED@api.test/?token=${R}`,
    );
    const json = safeBody('{"password":"CANARY-g"}', "application/json", false, "request", O, ctx);
    expect(json).toEqual({ state: "shown", text: `{"password":"${R}"}` });
    expect(JSON.stringify(ctx.report.entries())).not.toContain("CANARY");
  });

  it("reports body states instead of text when a body cannot be shown", () => {
    const ctx = new ViewContext();
    expect(safeBody("AAAA", "image/png", true, "response", O, ctx)).toEqual({ state: "binary" });
    expect(safeBody(undefined, undefined, false, "request", O, ctx)).toEqual({ state: "empty" });
    expect(safeBody("[".repeat(5_000), "application/json", false, "response", O, ctx)).toEqual({
      state: "too-deep",
    });
  });

  it("numbers withheld path segments per origin", () => {
    const ctx = new ViewContext();
    const token = "xY7".repeat(14);
    expect(safeUrl(`/a/${token}`, O, ctx)).toBe("/a/REDACTED-1");
    expect(safeUrl(`/b/${token}`, O, ctx)).toBe("/b/REDACTED-1");
    expect(safeUrl(`/c/${token}`, "https://other.test:443", ctx)).toBe("/c/REDACTED-1");
    expect(safeUrl(`/d/${token}x`, O, ctx)).toBe("/d/REDACTED-2");
  });
});
