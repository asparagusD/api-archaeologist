import { describe, expect, it } from "vitest";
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

  it("is frozen at every level, so no code can change a threshold at run time", () => {
    expect(Object.isFrozen(policy)).toBe(true);
    expect(Object.isFrozen(policy.limits)).toBe(true);
    expect(Object.isFrozen(policy.ingest)).toBe(true);
    expect(() => {
      (policy.limits as { maxHarDepth: number }).maxHarDepth = 1_000;
    }).toThrow(TypeError);
  });

  it("keeps the supported size at or below the refusal size", () => {
    expect(policy.limits.supportedFileBytes).toBeLessThanOrEqual(policy.limits.fileRefuseBytes);
    expect(policy.limits.maxBodyBytes).toBeLessThan(policy.limits.fileRefuseBytes);
  });
});
