// Contract tests for the export request (C7.4, DATA_MODEL "Worker protocol" and "Export bundle"):
// the worker answers with exactly the bundle the engine builds for the same capture and options,
// the reply passes the strict validator and carries no canary, and the validators reject
// options and bundles that could carry text where only codes, counts and portable names belong.
import { describe, expect, it } from "vitest";
import { analyze } from "../../src/engine/analyze";
import { exportBundle } from "../../src/engine/export/bundle";
import { createWorkerSession } from "../../src/worker/handler";
import {
  isWorkerRequest,
  isWorkerResponse,
  type WorkerRequest,
  type WorkerResponse,
} from "../../src/worker/protocol";
import { har } from "../../tools/fixtures/harBuilder.ts";

const A = "https://api.example.test";
const text = har({ seed: 75 })
  .entry((e) =>
    e
      .get(`${A}/users/12345?api_key=CANARY-export-key`)
      .header("Authorization", "Bearer CANARY-export-auth")
      .responseJson({ id: 1 }),
  )
  .entry((e) => e.get(`${A}/users/67890`).responseJson({ id: 2 }))
  .text();
const file = new File([text], "capture.har", { type: "application/json" });
const env = { sessionId: 2, requestId: 1 };

async function exported(options: Record<string, unknown>) {
  const session = createWorkerSession();
  await session.handle({ type: "import", ...env, file }, () => undefined);
  const posted: WorkerResponse[] = [];
  const request = { ...env, requestId: 2, type: "export", options };
  expect(isWorkerRequest(request)).toBe(true);
  await session.handle(request as WorkerRequest, (m) => posted.push(m));
  expect(posted).toHaveLength(1);
  const reply = posted[0];
  expect(isWorkerResponse(reply)).toBe(true);
  return reply;
}

describe("export request", () => {
  for (const includeObservedValues of [false, true]) {
    it(`answers with the engine's bundle for the same options (values ${includeObservedValues})`, async () => {
      const options = {
        formats: ["openapi-json", "openapi-yaml", "markdown"],
        includeObservedValues,
      } as const;
      const reply = await exported(options);
      if (reply?.type !== "exported") throw new Error(`expected exported, got ${reply?.type}`);
      const r = analyze(text, text.length);
      if (!r.ok) throw new Error("capture must open");
      expect(reply.bundle).toEqual(exportBundle({ ...r, sourceName: "capture.har" }, options));
      expect(JSON.stringify(reply)).not.toMatch(/CANARY/);
      expect(reply.bundle.files.map((f) => f.name)).toEqual([
        "api.example.test.openapi.json",
        "api.example.test.openapi.yaml",
        "api.example.test.md",
      ]);
    });
  }

  it("refuses before a capture is open", async () => {
    const posted: WorkerResponse[] = [];
    await createWorkerSession().handle(
      { ...env, type: "export", options: { formats: ["markdown"] } },
      (m) => posted.push(m),
    );
    expect(posted).toEqual([{ ...env, type: "refused", reason: "no-capture" }]);
  });
});

describe("export validators", () => {
  const options = { formats: ["markdown"] };

  it("accept known options only", () => {
    const ok = { ...env, type: "export", options };
    expect(isWorkerRequest(ok)).toBe(true);
    expect(
      isWorkerRequest({ ...ok, options: { ...options, origins: ["https://a.test:443"] } }),
    ).toBe(true);
    for (const bad of [
      { formats: ["pdf"] },
      { formats: "markdown" },
      { ...options, includeObservedValues: "yes" },
      { ...options, includeOriginals: true },
      { ...options, path: "C:\\out" },
    ])
      expect(isWorkerRequest({ ...ok, options: bad })).toBe(false);
  });

  it("reject a bundle that could carry text outside the files", async () => {
    const reply = await exported({ formats: ["openapi-json"] });
    if (reply?.type !== "exported") throw new Error("expected exported");
    const { bundle } = reply;
    const file0 = bundle.files[0];
    if (file0 === undefined) throw new Error("expected a file");
    const withFile = (patch: Record<string, unknown>) => ({
      ...reply,
      bundle: { ...bundle, files: [{ ...file0, ...patch }] },
    });
    const withReport = (patch: Record<string, unknown>) => ({
      ...reply,
      bundle: { ...bundle, report: { ...bundle.report, ...patch } },
    });
    for (const name of ["../x.md", "a/b.md", "A.md", "x..md", "con.md ", "x".repeat(101)])
      expect(isWorkerResponse(withFile({ name })), name).toBe(false);
    expect(isWorkerResponse(withFile({ mediaType: "text/html" }))).toBe(false);
    expect(isWorkerResponse(withFile({ path: "C:\\x" }))).toBe(false);
    expect(
      isWorkerResponse(
        withReport({ redacted: [{ location: "url", rule: "a secret value", count: 1 }] }),
      ),
    ).toBe(false);
    expect(
      isWorkerResponse(withReport({ sampled: [{ endpointId: "/users", used: 1, observed: 2 }] })),
    ).toBe(false);
    expect(isWorkerResponse(withReport({ omitted: [{ what: "anything", count: 1 }] }))).toBe(false);
  });
});
