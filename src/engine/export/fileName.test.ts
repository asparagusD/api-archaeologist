import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { policy } from "../policy.ts";
import { exportFileName, FILE_SUFFIX } from "./fileName.ts";

const RESERVED = /^(con|prn|aux|nul|com[0-9¹²³]|lpt[0-9¹²³])$/i;

/** True when a Windows, macOS and Linux file system would all take the name as one plain file. */
function isPortable(name: string): boolean {
  const stem = name.split(".")[0] ?? "";
  return (
    /^[a-z0-9][a-z0-9.-]*$/.test(name) &&
    !name.includes("..") &&
    !/[. ]$/.test(name) &&
    !RESERVED.test(stem) &&
    name.length <= policy.export.maxFileNameChars
  );
}

describe("exportFileName (THREAT_MODEL T8)", () => {
  it("names an origin's files from its host, port and scheme", () => {
    const taken = new Set<string>();
    expect(exportFileName("https://api.example.test", "openapi-json", taken)).toBe(
      "api.example.test.openapi.json",
    );
    expect(exportFileName("https://api.example.test", "openapi-yaml", taken)).toBe(
      "api.example.test.openapi.yaml",
    );
    expect(exportFileName("https://api.example.test", "markdown", taken)).toBe(
      "api.example.test.md",
    );
    expect(exportFileName("http://api.example.test:8080", "markdown", taken)).toBe(
      "http-api.example.test-8080.md",
    );
  });

  it.each([
    ["path separators and dots", "https://../../etc/passwd", "etc-passwd"],
    ["backslashes", "https://a\\..\\b", "a-b"],
    ["Windows device name", "https://CON", "host-con"],
    ["device name with a dot", "https://nul.example", "host-nul.example"],
    ["COM superscript", "https://com¹", "com"],
    ["LPT digit", "https://LPT1", "host-lpt1"],
    ["IPv6", "https://[::1]:8443", "1-8443"],
    ["control and bidi characters as escaped by visible()", "https://a\\u{202e}b", "a-u-202e-b"],
    ["redacted userinfo", "https://[REDACTED]@a.test", "redacted-a.test"],
    ["trailing dots and spaces", "https://a.test. ", "a.test"],
    ["nothing usable", "https://////", "export"],
    ["punycode", "https://xn--bcher-kva.example", "xn--bcher-kva.example"],
    ["upper case", "https://API.Example.TEST", "api.example.test"],
  ])("makes a portable name from %s", (_what, origin, stem) => {
    const name = exportFileName(origin, "markdown", new Set());
    expect(name).toBe(`${stem}${FILE_SUFFIX.markdown}`);
    expect(isPortable(name)).toBe(true);
  });

  it("caps the length and keeps the suffix", () => {
    const name = exportFileName(`https://${"a".repeat(300)}.test`, "openapi-yaml", new Set());
    expect(name.length).toBeLessThanOrEqual(policy.export.maxFileNameChars);
    expect(name.endsWith(".openapi.yaml")).toBe(true);
    expect(isPortable(name)).toBe(true);
  });

  it("stays linear on hostile hosts (untrusted-input rule 5, C7 close)", () => {
    // A quadratic trim took 14 s for 160,000 dashes; linear work takes milliseconds.
    const host = `https://a${"-".repeat(400_000)}.${".-".repeat(200_000)}b`;
    const start = performance.now();
    const name = exportFileName(host, "markdown", new Set());
    expect(performance.now() - start).toBeLessThan(500);
    expect(name.length).toBeLessThanOrEqual(policy.export.maxFileNameChars);
    expect(isPortable(name)).toBe(true);
  });

  it("resolves collisions with a counter, in call order", () => {
    const taken = new Set<string>();
    const names = ["https://a.test", "https://A.TEST", "https://a.test/"].map((o) =>
      exportFileName(o, "openapi-json", taken),
    );
    expect(names).toEqual([
      "a.test.openapi.json",
      "a.test-2.openapi.json",
      "a.test-3.openapi.json",
    ]);
  });

  it("is portable and unique for any input (property)", () => {
    fc.assert(
      fc.property(fc.array(fc.string({ unit: "binary" }), { maxLength: 6 }), (origins) => {
        const taken = new Set<string>();
        const names = origins.map((o) => exportFileName(o, "markdown", taken));
        for (const n of names) expect(isPortable(n), JSON.stringify(n)).toBe(true);
        expect(new Set(names).size).toBe(names.length);
      }),
      { numRuns: 300 },
    );
  });
});
