import { describe, expect, it } from "vitest";
import { hostIsValid, parseAbsoluteUrl } from "./url.ts";

describe("parseAbsoluteUrl", () => {
  it("parses absolute URLs and refuses relative or broken ones", () => {
    expect(parseAbsoluteUrl("https://api.example.test/a?b=1")?.hostname).toBe("api.example.test");
    expect(parseAbsoluteUrl("http://[::1]:8080/")?.hostname).toBe("[::1]");
    expect(parseAbsoluteUrl("https://bücher.example/")?.hostname).toBe("xn--bcher-kva.example");
    for (const bad of ["/items/1", "", "not a url", "https://exa mple.test/"]) {
      expect(parseAbsoluteUrl(bad), bad).toBeUndefined();
    }
  });
});

describe("hostIsValid", () => {
  // Chromium 158's URL parser turns a space in the host into %20 instead of failing, as the URL
  // Standard requires (forbidden host code point); Node rejects it. This check makes the engine
  // give the Standard's answer in both runtimes (DEBUG_LOG C3.4).
  it("refuses a host that still holds a forbidden host code point after parsing", () => {
    for (const host of ["exa%20mple.test", "a b", "a<b", "a|b", "a^b", "a\u0001b", "a\\b"]) {
      expect(hostIsValid(host), JSON.stringify(host)).toBe(false);
    }
  });

  it("accepts domains, IPv4, IPv6 literals and an empty host", () => {
    for (const host of ["api.example.test", "xn--bcher-kva.example", "10.0.0.1", "[::1]", ""]) {
      expect(hostIsValid(host), host).toBe(true);
    }
  });
});
