import { describe, expect, it } from "vitest";
import { TRAFFIC_RULES } from "./classify/trafficClass.ts";
import { policy } from "./policy.ts";

describe("policy", () => {
  it("holds the ingest rows of the DATA_MODEL policy table", () => {
    expect(policy.limits).toEqual({
      fileRefuseBytes: 500_000_000,
      supportedFileBytes: 100_000_000,
      maxHarDepth: 64,
      maxBodyBytes: 10_000_000,
      maxBodyJsonDepth: 64,
    });
    expect(policy.ingest).toEqual({ normalizeProgressStep: 1_000, findNumbersPerGroup: 5 });
    expect(policy.version).toMatch(/^\d+\.\d+\.\d+$/);
  });

  it("holds the ADR-0006 schema limits", () => {
    expect(policy.schema).toEqual({
      maxDepth: 32,
      maxArrayElements: 1_000,
      maxProperties: 1_000,
      minSamplesForRequired: 2,
      maxSamples: 100,
    });
    expect(Object.isFrozen(policy.schema)).toBe(true);
  });

  it("holds the C6.1 body-kind rows (SPEC F5, A4)", () => {
    expect(policy.bodies).toEqual({
      binaryMediaPrefixes: ["image/", "audio/", "video/", "font/"],
      binaryMediaTypes: ["application/octet-stream"],
      htmlMediaTypes: ["text/html", "application/xhtml+xml"],
      formMediaTypes: ["application/x-www-form-urlencoded", "multipart/form-data"],
      textMediaPrefixes: ["text/"],
      textMediaTypes: [
        "application/x-www-form-urlencoded",
        "application/xml",
        "application/javascript",
        "application/xhtml+xml",
      ],
      textMediaSuffixes: ["+xml"],
      sniffMediaTypes: ["text/plain"],
    });
    expect(Object.isFrozen(policy.bodies)).toBe(true);
  });

  it("holds the C7.1 export rows (SPEC F8)", () => {
    expect(policy.export).toEqual({
      findNumbersPerClaim: 20,
      placeholderVersion: "0.0.0-observed",
      maxOriginalPathsListed: 20,
      maxValuesPerParameter: 5,
      maxValueChars: 80,
      maxExampleBodyChars: 2_000,
      maxFileNameChars: 100,
    });
    expect(Object.isFrozen(policy.export)).toBe(true);
  });

  it("is frozen at every level, so no code can change a threshold at run time", () => {
    expect(Object.isFrozen(policy)).toBe(true);
    expect(Object.isFrozen(policy.limits)).toBe(true);
    expect(Object.isFrozen(policy.ingest)).toBe(true);
    expect(() => {
      (policy.limits as { maxHarDepth: number }).maxHarDepth = 1_000;
    }).toThrow(TypeError);
  });

  it("holds the ADR-0005 normalization rows and the C4.3 never-a-parameter bounds", () => {
    expect(policy.normalize).toEqual({
      n1Uuid: "^[0-9A-Fa-f]{8}(-[0-9A-Fa-f]{4}){3}-[0-9A-Fa-f]{12}$",
      n2MinDigits: 5,
      n3MinDistinct: 2,
      n4Ulid: "^[0-7][0-9A-HJKMNP-TV-Z]{25}$",
      n4HexMinLength: 24,
      n4HexMaxLength: 128,
      n4MinDistinct: 2,
      versionMaxParts: 3,
      versionPartMaxDigits: 4,
      extensionMaxLength: 8,
    });
    expect(Object.isFrozen(policy.normalize)).toBe(true);
    for (const pattern of [policy.normalize.n1Uuid, policy.normalize.n4Ulid]) {
      expect(pattern.startsWith("^") && pattern.endsWith("$")).toBe(true);
    }
  });

  it("holds the parameter rows (ADR-0015, ADR-0006)", () => {
    expect(policy.params).toEqual({ minSamplesForType: 2, maxDistinctValues: 100 });
    expect(Object.isFrozen(policy.params)).toBe(true);
  });

  it("holds the redact rows the CLI report uses (ADR-0007, ADR-0009)", () => {
    expect(policy.redact.opaqueBase64urlMinLength).toBe(32);
    expect(policy.redact.opaqueBase64urlMaxLength).toBe(512);
    expect(policy.redact.opaqueMaxPadding).toBe(2);
    expect(policy.redact.opaqueTestFileStem).toBe(true);
    expect(policy.redact.headerNames).toEqual([
      "authorization",
      "proxy-authorization",
      "cookie",
      "set-cookie",
    ]);
    for (const name of [
      "token",
      "accesstoken",
      "refreshtoken",
      "apikey",
      "password",
      "secret",
      "session",
    ]) {
      expect(policy.redact.nameTerms).toContain(name); // SPEC §5.2, normalized
    }
    for (const term of policy.redact.nameTerms) expect(term).toMatch(/^[a-z0-9]+$/);
    expect(policy.redact.maxNameLength).toBe(256);
    expect(policy.redact.allCookies).toBe(true);
    expect(new RegExp(policy.redact.jwt).test("eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxIn0.c2ln")).toBe(
      true,
    );
    expect(new RegExp(policy.redact.jwt).test("eyJa.b")).toBe(false);
    expect(Object.isFrozen(policy.redact)).toBe(true);
  });

  it("orders every traffic class rule once, with other as the fallback (A3, C4.2)", () => {
    const order = policy.classify.ruleOrder;
    expect(new Set(order).size).toBe(order.length);
    expect([...order].sort()).toEqual(
      Object.keys(TRAFFIC_RULES)
        .filter((r) => r !== "A3-default")
        .sort(),
    );
    const firstStatic = order.findIndex((r) => TRAFFIC_RULES[r].class === "static-asset");
    const lastApi = Math.max(...order.map((r, i) => (TRAFFIC_RULES[r].class === "api" ? i : -1)));
    expect(lastApi).toBeLessThan(firstStatic);
    expect(policy.view.hiddenTrafficClasses).toEqual(["static-asset", "preflight"]);
    expect(policy.classify.browserManagedHeaderPrefixes).toEqual(["sec-"]);
    for (const name of policy.classify.browserManagedHeaders) expect(name).toMatch(/^[a-z-]+$/);
    for (const value of Object.values(policy.classify)) expect(Object.isFrozen(value)).toBe(true);
    for (const ext of policy.classify.staticExtensions) expect(ext).toMatch(/^[a-z0-9]+$/);
  });

  it("keeps the supported size at or below the refusal size", () => {
    expect(policy.limits.supportedFileBytes).toBeLessThanOrEqual(policy.limits.fileRefuseBytes);
    expect(policy.limits.maxBodyBytes).toBeLessThan(policy.limits.fileRefuseBytes);
  });
});
