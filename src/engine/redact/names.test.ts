import { describe, expect, it } from "vitest";
import { policy } from "../policy.ts";
import { isSensitiveName, splitNameWords, type NameLocation } from "./names.ts";

const PARAM_LOCATIONS: readonly NameLocation[] = ["query", "form", "json", "path", "header"];

/** Lower, UPPER, Capitalised and alternating case variants of a name. */
function caseVariants(name: string): string[] {
  const alternating = [...name].map((c, i) => (i % 2 ? c.toUpperCase() : c.toLowerCase())).join("");
  return [
    name.toLowerCase(),
    name.toUpperCase(),
    name.charAt(0).toUpperCase() + name.slice(1),
    alternating,
  ];
}

describe("splitNameWords (ADR-0007 splitter cases)", () => {
  it.each([
    ["APIKey", ["api", "key"]],
    ["apiKey", ["api", "key"]],
    ["API-Key", ["api", "key"]],
    ["api_key", ["api", "key"]],
    ["authToken", ["auth", "token"]],
    ["x-csrf-token", ["x", "csrf", "token"]],
    ["user_password", ["user", "password"]],
    ["oauth2Token", ["oauth", "2", "token"]],
    ["HTTPServerURL", ["http", "server", "url"]],
    ["user[password]", ["user", "password"]],
    ["data.accessToken", ["data", "access", "token"]],
    ["pässword", ["p", "ssword"]], // ASCII only: other characters separate words
    ["__proto__", ["proto"]],
    ["", []],
  ])("%j → %j", (name, words) => {
    expect(splitNameWords(name)).toEqual(words);
  });
});

describe("isSensitiveName: SPEC §5.2 headers", () => {
  it.each(["Authorization", "Proxy-Authorization", "Cookie", "Set-Cookie"])(
    "%s in every case variant, by the header-name rule",
    (name) => {
      for (const v of caseVariants(name)) {
        expect(isSensitiveName(v, "header")).toEqual({
          rule: "header-name",
          term: name.toLowerCase(),
        });
      }
    },
  );

  it("matches common key and token headers by the name terms", () => {
    for (const name of [
      "X-API-Key",
      "X-Auth-Token",
      "X-CSRF-Token",
      "X-Session-Id",
      "X-Amz-Signature",
    ]) {
      expect(isSensitiveName(name, "header")?.rule).toBe("name-term");
    }
  });

  it("treats Authorization as a name term nowhere else: only headers carry it", () => {
    expect(isSensitiveName("authorization", "query")).toBeUndefined();
  });
});

describe("isSensitiveName: SPEC §5.2 parameter names", () => {
  it.each([
    ["token", "token"],
    ["access_token", "accesstoken"],
    ["refresh_token", "refreshtoken"],
    ["api_key", "apikey"],
    ["apikey", "apikey"],
    ["password", "password"],
    ["secret", "secret"],
    ["session", "session"],
  ])("%s in every case variant and location (term %s)", (name, term) => {
    for (const location of PARAM_LOCATIONS) {
      for (const v of caseVariants(name)) {
        expect(isSensitiveName(v, location)).toEqual({ rule: "name-term", term });
      }
    }
  });

  it("matches separators and camel case alike: API-Key, apiKey, api_key, API_KEY", () => {
    for (const name of ["API-Key", "apiKey", "api_key", "API_KEY", "ApiKey", "api.key"]) {
      expect(isSensitiveName(name, "query")).toEqual({ rule: "name-term", term: "apikey" });
    }
  });

  it("matches nested and bracketed keys by their words", () => {
    for (const name of [
      "user[password]",
      "auth.token",
      "credentials.client_secret",
      "data[0].sid",
    ]) {
      expect(isSensitiveName(name, "form")?.rule).toBe("name-term");
    }
  });

  it("matches the policy's extra terms (ADR-0007)", () => {
    for (const name of [
      "client_secret",
      "id_token",
      "sessionId",
      "private_key",
      "PHPSESSID_sid",
      "passwd",
      "pwd",
      "otp",
      "signature",
      "credentials",
    ]) {
      expect(isSensitiveName(name, "json")?.rule).toBe("name-term");
    }
  });

  it("redacts every cookie value whatever its name (redact.allCookies)", () => {
    expect(policy.redact.allCookies).toBe(true);
    for (const name of ["PHPSESSID", "JSESSIONID", "theme", "_ga"]) {
      expect(isSensitiveName(name, "cookie")).toEqual({ rule: "all-cookies" });
    }
  });

  it("redacts a name longer than redact.maxNameLength outright, without splitting", () => {
    const max = policy.redact.maxNameLength;
    expect(isSensitiveName("a".repeat(max + 1), "query")).toEqual({ rule: "long-name" });
    expect(isSensitiveName("a".repeat(max), "query")).toBeUndefined();
  });

  it("splits a 1 MB hostile name in linear time when it is under no length cap", () => {
    const words = splitNameWords("aB1_".repeat(250_000));
    expect(words.length).toBe(750_000);
  });
});

describe("isSensitiveName: names that must stay visible", () => {
  it.each([
    "tokenizer", // SPEC §9.4
    "passwordless",
    "sessions",
    "secretary",
    "author",
    "keyboard",
    "monkey",
    "key",
    "api",
    "page",
    "user_id",
    "sort",
    "description",
    "otpauth",
    "signatures",
    "XAPIKey", // known miss: the acronym run XAPI never joins to "apikey" (ADR-0007 splitter)
    "__proto__",
    "constructor",
  ])("%s", (name) => {
    for (const location of PARAM_LOCATIONS) expect(isSensitiveName(name, location)).toBeUndefined();
  });

  // Accepted false positives (ADR-0007): the value is not a secret, but a word equals a term.
  // Each is redacted under its rule, and the rule shows in the redaction report.
  it.each([
    ["token_type", "token"], // OAuth: "Bearer"
    ["nextPageToken", "token"], // a pagination cursor
    ["pageToken", "token"],
    ["tokenCount", "token"],
    ["session_timeout", "session"],
    ["signature_version", "signature"], // AWS: "4"
    ["sid", "sid"], // also a station or site id
    ["otp_enabled", "otp"],
    ["password_policy", "password"],
    ["secret_question_id", "secret"],
  ])("accepted false positive: %s (term %s)", (name, term) => {
    expect(isSensitiveName(name, "query")).toEqual({ rule: "name-term", term });
  });
});
