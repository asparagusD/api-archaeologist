// Contract tests for the worker protocol (DATA_MODEL, ADR-0001): every import request gets
// progress for real phases only and then exactly one terminal response carrying its session and
// request ids; every message passes the response validator, and no captured text crosses (I2).
import { describe, expect, it } from "vitest";
import { createWorkerSession } from "../../src/worker/handler";
import {
  isWorkerRequest,
  isWorkerResponse,
  type WorkerRequest,
  type WorkerResponse,
} from "../../src/worker/protocol";
import { policy } from "../../src/engine/policy";
import { har } from "../../tools/fixtures/harBuilder.ts";
import { malformedEntries } from "../fixtures/malformed-entries.ts";

const CANARY = "CANARY-protocol-url-1";

async function run(file: File, ids = { sessionId: 4, requestId: 9 }) {
  const posted: WorkerResponse[] = [];
  await createWorkerSession().handle({ type: "import", ...ids, file }, (m) => posted.push(m));
  return posted;
}

const fileOf = (text: string) => new File([text], "capture.har", { type: "application/json" });

function terminal(posted: WorkerResponse[]) {
  const ends = posted.filter((m) => m.type !== "progress");
  expect(ends).toHaveLength(1);
  expect(posted.at(-1)).toBe(ends[0]);
  return ends[0];
}

describe("import request", () => {
  it("answers a valid HAR with progress, then ready and the session summary", async () => {
    const posted = await run(
      fileOf(
        har()
          .entry((e) => e.get(`https://a.test/${CANARY}`))
          .entry((e) => e.get("https://a.test/2"))
          .text(),
      ),
    );
    expect(terminal(posted)).toEqual({
      type: "ready",
      sessionId: 4,
      requestId: 9,
      summary: {
        entries: 2,
        kept: 2,
        skipped: 0,
        diagnostics: [],
        endpoints: 2,
        hidden: 0,
        origins: ["https://a.test:443"],
      },
    });
  });

  it("reports real phases in order, each adding up: read bytes, parse, normalize k of n, group", async () => {
    const text = malformedEntries();
    const file = fileOf(text);
    const progress = (await run(file)).flatMap((m) =>
      m.type === "progress" ? [[m.phase, m.done, m.total]] : [],
    );
    expect(progress[0]).toEqual(["read", 0, file.size]);
    expect(progress[1]).toEqual(["read", file.size, file.size]);
    expect(progress[2]).toEqual(["parse", 0, null]);
    const normalize = progress.slice(3, -1);
    expect(normalize.every(([phase]) => phase === "normalize")).toBe(true);
    const done = normalize.map(([, d]) => d as number);
    expect(done).toEqual([...done].sort((a, b) => a - b));
    expect(normalize.at(-1)).toEqual(["normalize", 12, 12]);
    // Grouping has no honest partial count: it is reported started, with no total.
    expect(progress.at(-1)).toEqual(["group", 0, null]);
  });

  it("carries a value-free diagnostics count on normalize progress only", async () => {
    const messages = await run(fileOf(malformedEntries()));
    const counts = messages.flatMap((m) =>
      m.type === "progress" && m.phase === "normalize" ? [m.diagnostics] : [],
    );
    expect(counts.length).toBeGreaterThan(0);
    expect(counts.every((n) => typeof n === "number" && n >= 0)).toBe(true);
    expect(
      messages.some((m) => m.type === "progress" && m.phase !== "normalize" && "diagnostics" in m),
    ).toBe(false);
    expect(
      isWorkerResponse({
        sessionId: 1,
        requestId: 1,
        type: "progress",
        phase: "group",
        done: 0,
        total: null,
      }),
    ).toBe(true);
    expect(
      isWorkerResponse({
        sessionId: 1,
        requestId: 1,
        type: "progress",
        phase: "normalize",
        done: 1,
        total: 2,
        diagnostics: -1,
      }),
    ).toBe(false);
    expect(
      isWorkerResponse({
        sessionId: 1,
        requestId: 1,
        type: "progress",
        phase: "read",
        done: 1,
        total: 2,
        diagnostics: 1,
      }),
    ).toBe(false);
  });

  it("answers invalid input with its error kind and value-free diagnostic", async () => {
    expect(terminal(await run(fileOf(`{"x": "${CANARY}"`)))).toMatchObject({
      type: "invalid",
      error: "probably-truncated",
      diagnostic: { code: "probably-truncated", severity: "fatal" },
    });
    expect(terminal(await run(fileOf(`{"x": "${CANARY}"}`)))).toMatchObject({
      type: "invalid",
      error: "not-a-har",
      diagnostic: { code: "missing-log", field: "log" },
    });
  });

  it("refuses a file above the size limit without reading it, naming the limit", async () => {
    const huge = fileOf("{}");
    Object.defineProperty(huge, "size", { value: 500_000_001 });
    Object.defineProperty(huge, "text", {
      value: () => Promise.reject(new Error("must not be read")),
    });
    const posted = await run(huge);
    expect(posted.map((m) => m.type)).toEqual(["progress", "invalid"]);
    expect(terminal(posted)).toMatchObject({
      type: "invalid",
      error: "too-large",
      diagnostic: { code: "file-too-large", detail: { limit: 500_000_000, actual: 500_000_001 } },
    });
  });

  it("turns a read failure into a value-free failed response", async () => {
    const broken = fileOf("{}");
    Object.defineProperty(broken, "text", {
      value: () => Promise.reject(new Error(`disk said ${CANARY}`)),
    });
    expect(terminal(await run(broken))).toEqual({
      type: "failed",
      sessionId: 4,
      requestId: 9,
      diagnostic: { code: "file-read-failed", severity: "fatal" },
    });
  });

  it("echoes the ids on every message, and every message is a valid, value-free response", async () => {
    for (const text of [
      har()
        .entry((e) => e.get(`https://a.test/${CANARY}`))
        .entry((e) => e.set("request.url", `${CANARY} not a url`))
        .text(),
      CANARY,
      "[]",
      malformedEntries(),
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
  const env = { sessionId: 1, requestId: 1 };
  const summary = {
    entries: 3,
    kept: 2,
    skipped: 1,
    diagnostics: [
      { code: "missing-url", severity: "skipped", field: "request.url", count: 1, entryIds: [2] },
    ],
    endpoints: 1,
    hidden: 0,
    origins: ["https://a.test:443"],
  };

  it("accept well-formed requests only", () => {
    const ok: WorkerRequest = { type: "import", sessionId: 1, requestId: 1, file: fileOf("{}") };
    expect(isWorkerRequest(ok)).toBe(true);
    expect(isWorkerRequest({ ...ok, file: "path/to/file" })).toBe(false);
    expect(isWorkerRequest({ ...ok, sessionId: "1" })).toBe(false);
    expect(isWorkerRequest({ ...ok, type: "export" })).toBe(false);
    expect(isWorkerRequest(null)).toBe(false);
  });

  it("accept a well-formed summary and reject anything that could carry text", () => {
    expect(isWorkerResponse({ ...env, type: "ready", summary })).toBe(true);
    const group = summary.diagnostics[0];
    const bad = [
      { ...summary, entries: "3" },
      { ...summary, note: CANARY },
      { ...summary, diagnostics: [{ ...group, code: "anything" }] },
      { ...summary, diagnostics: [{ ...group, severity: "fatal" }] },
      { ...summary, diagnostics: [{ ...group, field: `request.${CANARY} x` }] },
      { ...summary, diagnostics: [{ ...group, entryIds: ["2"] }] },
      { ...summary, diagnostics: [{ ...group, detail: { line: CANARY } }] },
      { ...summary, diagnostics: [{ ...group, extra: 1 }] },
    ];
    for (const s of bad)
      expect(isWorkerResponse({ ...env, type: "ready", summary: s })).toBe(false);
  });

  it("reject malformed progress, invalid and failed responses", () => {
    const fatal = { code: "not-json", severity: "fatal", detail: { line: 1, column: 2 } };
    expect(
      isWorkerResponse({ ...env, type: "invalid", error: "not-json", diagnostic: fatal }),
    ).toBe(true);
    expect(
      isWorkerResponse({ ...env, type: "invalid", error: "anything", diagnostic: fatal }),
    ).toBe(false);
    expect(
      isWorkerResponse({
        ...env,
        type: "failed",
        diagnostic: { code: "missing-url", severity: "skipped" },
      }),
    ).toBe(false);
    expect(
      isWorkerResponse({ ...env, type: "progress", phase: "normalize", done: 1, total: 2 }),
    ).toBe(true);
    expect(isWorkerResponse({ ...env, type: "progress", phase: "guess", done: 1, total: 2 })).toBe(
      false,
    );
    expect(isWorkerResponse({ type: "ready", summary })).toBe(false);
  });
});

describe("search request (ADR-0043)", () => {
  const cap = policy.view.maxSearchPathsPerRow;
  async function opened(ids = { sessionId: 3, requestId: 1 }) {
    const h = har({ seed: 5 });
    // One endpoint with more distinct original paths than its row carries for search.
    for (let i = 0; i < cap + 10; i++)
      h.entry((e) =>
        e.get(`https://api.example.test/users/${String(100000 + i)}`).responseJson({}),
      );
    h.entry((e) => e.get("https://api.example.test/health").responseJson({}));
    const session = createWorkerSession();
    const posted: WorkerResponse[] = [];
    await session.handle({ type: "import", ...ids, file: fileOf(h.text()) }, (m) => posted.push(m));
    const ask = async (text: string) => {
      const out: WorkerResponse[] = [];
      await session.handle({ type: "search", sessionId: 3, requestId: 2, text }, (m) =>
        out.push(m),
      );
      expect(out).toHaveLength(1);
      expect(isWorkerResponse(out[0])).toBe(true);
      return out[0];
    };
    const rows: WorkerResponse[] = [];
    await session.handle({ type: "list", sessionId: 3, requestId: 3 }, (m) => rows.push(m));
    return { ask, rows: rows[0] };
  }

  it("finds an endpoint by an original path its row does not carry", async () => {
    const { ask, rows } = await opened();
    const users =
      rows?.type === "rows" ? rows.rows.find((r) => r.template.includes("users")) : undefined;
    expect(users?.searchTruncated).toBe(true);
    const last = String(100000 + cap + 9);
    expect(users?.searchText.some((t) => t.includes(last))).toBe(false);
    expect(await ask(`users ${last}`)).toMatchObject({
      type: "matches",
      text: `users ${last}`,
      endpointIds: [users?.id],
    });
    expect(await ask("nothing-like-this")).toMatchObject({ type: "matches", endpointIds: [] });
  });

  it("validates search requests and match replies", () => {
    const env = { sessionId: 1, requestId: 1 };
    expect(isWorkerRequest({ ...env, type: "search", text: "users" })).toBe(true);
    expect(isWorkerRequest({ ...env, type: "search", text: 7 })).toBe(false);
    expect(isWorkerRequest({ ...env, type: "search", text: "a", extra: 1 })).toBe(false);
    expect(isWorkerResponse({ ...env, type: "matches", text: "a", endpointIds: ["e1"] })).toBe(
      true,
    );
    expect(isWorkerResponse({ ...env, type: "matches", text: "a", endpointIds: [1] })).toBe(false);
  });
});
