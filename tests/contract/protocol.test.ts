// Contract tests for the worker protocol (DATA_MODEL, ADR-0001): every import request gets
// progress and then exactly one terminal response carrying its session and request ids, every
// message passes the response validator, and no captured text ever crosses (I2).
import { describe, expect, it } from "vitest";
import { handleRequest } from "../../src/worker/handler";
import {
  isWorkerRequest,
  isWorkerResponse,
  type WorkerRequest,
  type WorkerResponse,
} from "../../src/worker/protocol";
import { har } from "../../tools/fixtures/harBuilder.ts";

const CANARY = "CANARY-protocol-url-1";

async function run(file: File, ids = { sessionId: 4, requestId: 9 }) {
  const posted: WorkerResponse[] = [];
  await handleRequest({ type: "import", ...ids, file }, (m) => posted.push(m));
  return posted;
}

const fileOf = (text: string) => new File([text], "capture.har", { type: "application/json" });

function terminal(posted: WorkerResponse[]) {
  const ends = posted.filter((m) => m.type !== "progress");
  expect(ends).toHaveLength(1);
  return ends[0];
}

describe("import request", () => {
  it("answers a valid HAR with progress, then ready and the count", async () => {
    const posted = await run(
      fileOf(
        har()
          .entry((e) => e.get(`https://a.test/${CANARY}`))
          .entry((e) => e.get("https://a.test/2"))
          .text(),
      ),
    );
    expect(posted[0]?.type).toBe("progress");
    expect(terminal(posted)).toEqual({ type: "ready", sessionId: 4, requestId: 9, entryCount: 2 });
  });

  it("answers invalid input with a reason code", async () => {
    expect(terminal(await run(fileOf(`{"x": "${CANARY}"`)))).toMatchObject({
      type: "invalid",
      reason: "not-json",
    });
    expect(terminal(await run(fileOf(`{"x": "${CANARY}"}`)))).toMatchObject({
      type: "invalid",
      reason: "no-log",
    });
  });

  it("refuses a file above the size limit without reading it", async () => {
    const huge = fileOf("{}");
    Object.defineProperty(huge, "size", { value: 500_000_001 });
    Object.defineProperty(huge, "text", {
      value: () => Promise.reject(new Error("must not be read")),
    });
    expect(terminal(await run(huge))).toMatchObject({ type: "invalid", reason: "too-large" });
  });

  it("turns a read failure into a value-free failed response", async () => {
    const broken = fileOf("{}");
    Object.defineProperty(broken, "text", {
      value: () => Promise.reject(new Error(`disk said ${CANARY}`)),
    });
    expect(terminal(await run(broken))).toMatchObject({ type: "failed", reason: "read-error" });
  });

  it("echoes the ids on every message, and every message is a valid, value-free response", async () => {
    for (const text of [
      har()
        .entry((e) => e.get(`https://a.test/${CANARY}`))
        .text(),
      CANARY,
      "[]",
    ]) {
      const posted = await run(fileOf(text), { sessionId: 2, requestId: 31 });
      for (const m of posted) {
        expect(m).toMatchObject({ sessionId: 2, requestId: 31 });
        expect(isWorkerResponse(m)).toBe(true);
        expect(JSON.stringify(m)).not.toContain(CANARY);
      }
    }
  });
});

describe("validators", () => {
  it("accept well-formed requests only", () => {
    const ok: WorkerRequest = { type: "import", sessionId: 1, requestId: 1, file: fileOf("{}") };
    expect(isWorkerRequest(ok)).toBe(true);
    expect(isWorkerRequest({ ...ok, file: "path/to/file" })).toBe(false);
    expect(isWorkerRequest({ ...ok, sessionId: "1" })).toBe(false);
    expect(isWorkerRequest({ ...ok, type: "export" })).toBe(false);
    expect(isWorkerRequest(null)).toBe(false);
  });

  it("reject malformed responses", () => {
    const env = { sessionId: 1, requestId: 1 };
    expect(isWorkerResponse({ ...env, type: "ready", entryCount: 3 })).toBe(true);
    expect(isWorkerResponse({ ...env, type: "ready", entryCount: "3" })).toBe(false);
    expect(isWorkerResponse({ ...env, type: "invalid", reason: "anything" })).toBe(false);
    expect(
      isWorkerResponse({ ...env, type: "progress", phase: "read", done: 1, total: null }),
    ).toBe(true);
    expect(isWorkerResponse({ type: "ready", entryCount: 3 })).toBe(false);
  });
});
