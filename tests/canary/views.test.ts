// Canary leak suite (TEST_STRATEGY "Canary leak", T6, gate G3): every view-model the worker can
// return for the secrets-everywhere fixture carries no canary, keeps every control value
// (over-redaction check) and reveals each revealable canary from exactly its own field. Positive
// controls prove the harness catches a leak: a test-only builder that bypasses the Safe
// constructors, and a text output passed in from outside.
import { describe, expect, it } from "vitest";
import type { SafeText } from "../../src/engine/view/types";
import { createWorkerSession, type WorkerSession } from "../../src/worker/handler";
import { secretsEverywhereFixture } from "../fixtures/secrets-everywhere.ts";
import { runCanaryHarness, scanOutputs } from "../helpers/canary.ts";

const fixture = secretsEverywhereFixture();

/** Test only: a session whose evidence replies carry raw request header values (a broken builder). */
function brokenSession(): WorkerSession {
  const real = createWorkerSession();
  return {
    get store() {
      return real.store;
    },
    idle: () => real.idle(),
    handle: (request, post) =>
      real.handle(request, (m) => {
        const entry = m.type === "evidence" ? real.store?.entry(m.evidence.entryId) : undefined;
        if (m.type !== "evidence" || entry === undefined) return post(m);
        const headers = entry.request.headers.map((h) => ({
          name: h.name as unknown as SafeText,
          value: h.value as unknown as SafeText, // the bypass this suite must catch
          redacted: false,
        }));
        post({ ...m, evidence: { ...m.evidence, request: { ...m.evidence.request, headers } } });
      }),
  };
}

describe("canary harness on secrets-everywhere", () => {
  it("the fixture places canaries and controls in every covered location", () => {
    expect(fixture.canaries.length).toBeGreaterThanOrEqual(30);
    expect(new Set(fixture.canaries.map((c) => c.id)).size).toBe(fixture.canaries.length);
    for (const c of fixture.canaries) {
      // the base64 body's canary is in the file only in its encoded form
      if (c.id !== "base64-body") expect(fixture.text).toContain(c.value);
      for (const other of fixture.canaries) {
        if (other !== c) expect(other.value.toLowerCase()).not.toContain(c.value.toLowerCase());
      }
    }
    for (const k of fixture.controls) expect(fixture.text).toContain(k);
  });

  it("no view-model carries a canary, every control is shown, every reveal is right", async () => {
    const result = await runCanaryHarness(fixture);
    expect(result.leaks).toEqual([]);
    expect(result.missingControls).toEqual([]);
    expect(result.unrevealed).toEqual([]);
    expect(result.wrongReveals).toEqual([]);
    expect(result.messages).toBeGreaterThan(fixture.canaries.length / 4);
    expect(result.reveals).toBeGreaterThan(0);
  });

  it("catches a builder that bypassed the Safe constructors", async () => {
    const result = await runCanaryHarness(fixture, { session: brokenSession });
    expect(result.leaks.map((l) => l.canary)).toEqual(
      expect.arrayContaining(["auth", "apikey-header", "cookie-header", "referer"]),
    );
  });

  it("sends strata requests and catches a strata page that carries the raw URL", async () => {
    const strataSession = (): WorkerSession => {
      const real = createWorkerSession();
      return {
        get store() {
          return real.store;
        },
        idle: () => real.idle(),
        handle: (request, post) =>
          real.handle(request, (m) => {
            if (m.type !== "strata") return post(m);
            const rows = m.page.rows.map((r) => ({
              ...r,
              path: (real.store?.entry(r.entryId)?.request.url ?? "") as unknown as SafeText,
            }));
            post({ ...m, page: { ...m.page, rows } }); // the bypass this suite must catch
          }),
      };
    };
    const result = await runCanaryHarness(fixture, { session: strataSession });
    expect(result.leaks.filter((l) => l.output.startsWith("strata#")).map((l) => l.canary)).toEqual(
      expect.arrayContaining(["query-token", "path-opaque"]),
    );
  });

  it("scans additional text outputs (C7 passes exports through here)", async () => {
    const result = await runCanaryHarness(fixture, {
      extraOutputs: ["openapi: 3.1.0", `x: ${fixture.canaries[0]?.value.toLowerCase() ?? ""}`],
    });
    expect(result.leaks).toEqual([{ canary: fixture.canaries[0]?.id, output: "extra[1]" }]);
  });

  it("reports over-redaction: a control value that is missing", () => {
    const scan = scanOutputs([{ label: "only", text: "nothing here" }], fixture);
    expect(scan.missingControls).toEqual([...fixture.controls]);
    expect(scan.leaks).toEqual([]);
  });
});
