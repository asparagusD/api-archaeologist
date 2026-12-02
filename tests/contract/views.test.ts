// Contract tests for the view requests and reveal (C5.5, DATA_MODEL "Worker protocol", A13): every
// reply passes the validator and carries no canary, except the single value a reveal returns.
import { describe, expect, it } from "vitest";
import { createWorkerSession, type WorkerSession } from "../../src/worker/handler";
import {
  isWorkerRequest,
  isWorkerResponse,
  type WorkerRequest,
  type WorkerResponse,
} from "../../src/worker/protocol";
import { har } from "../../tools/fixtures/harBuilder.ts";

const A = "https://api.example.test";
const CANARIES = ["CANARY-auth-1", "CANARY-key-1", "CANARY-cookie-1", "CANARY-pw-1"];

function captureFile(): File {
  const text = har({ seed: 77 })
    .entry((e) =>
      e
        .get(`${A}/users/12345?api_key=CANARY-key-1`)
        .header("Authorization", "Bearer CANARY-auth-1")
        .set("request.cookies", [{ name: "sid", value: "CANARY-cookie-1" }])
        .responseJson({ id: 1 }),
    )
    .entry((e) => e.get(`${A}/users/67890`).responseJson({ id: 2 }))
    .entry((e) => e.post(`${A}/login`).jsonBody({ password: "CANARY-pw-1" }).responseJson({}))
    .text();
  return new File([text], "capture.har", { type: "application/json" });
}

let nextRequest = 1;

async function ask(session: WorkerSession, body: Record<string, unknown>) {
  const posted: WorkerResponse[] = [];
  const request = { sessionId: 3, requestId: nextRequest++, ...body };
  expect(isWorkerRequest(request)).toBe(true);
  await session.handle(request as WorkerRequest, (m) => posted.push(m));
  for (const m of posted) expect(isWorkerResponse(m)).toBe(true);
  const last = posted.at(-1);
  if (last === undefined) throw new Error("no reply");
  return last;
}

async function opened() {
  const session = createWorkerSession();
  const ready = await ask(session, { type: "import", file: captureFile() });
  return { session, ready };
}

const leaks = (m: unknown) => CANARIES.filter((c) => JSON.stringify(m).includes(c));

describe("view requests", () => {
  it("ready carries the session view: counts and Safe origins", async () => {
    const { ready } = await opened();
    expect(ready).toMatchObject({
      type: "ready",
      summary: {
        entries: 3,
        kept: 3,
        endpoints: 2,
        hidden: 0,
        origins: ["https://api.example.test:443"],
      },
    });
  });

  it("list, detail and evidence replies are Safe and valid", async () => {
    const { session } = await opened();
    const rows = await ask(session, { type: "list" });
    if (rows.type !== "rows") throw new Error("expected rows");
    expect(rows.rows.map((r) => r.template)).toEqual(["/login", "/users/{id}"]);
    const users = rows.rows[1];
    const detail = await ask(session, { type: "detail", endpointId: users?.id });
    expect(detail.type).toBe("detail");
    const evidence = await ask(session, { type: "evidence", entryId: 1 });
    expect(evidence.type).toBe("evidence");
    const login = await ask(session, { type: "evidence", entryId: 3 });
    for (const m of [rows, detail, evidence, login]) expect(leaks(m)).toEqual([]);
  });

  it("checks the Overview fields exactly: fixed traffic words, durations optional (C9.4)", async () => {
    const { session } = await opened();
    const rows = await ask(session, { type: "list" });
    if (rows.type !== "rows") throw new Error("expected rows");
    const reply = await ask(session, { type: "detail", endpointId: rows.rows[1]?.id });
    if (reply.type !== "detail") throw new Error("expected detail");
    const env = { sessionId: 1, requestId: 1 };
    const valid = { ...env, type: "detail", detail: reply.detail };
    expect(isWorkerResponse(valid)).toBe(true);
    const { durations, ...noTimes } = reply.detail;
    expect(durations).toBeDefined();
    expect(isWorkerResponse({ ...valid, detail: noTimes })).toBe(true);
    const words = { ...reply.detail.traffic, explanation: "captured text here" };
    expect(isWorkerResponse({ ...valid, detail: { ...reply.detail, traffic: words } })).toBe(false);
    const extra = { ...reply.detail.segments[0], value: "x" };
    expect(isWorkerResponse({ ...valid, detail: { ...reply.detail, segments: [extra] } })).toBe(
      false,
    );
    const negative = { count: 1, min: -1, median: 0, max: 0 };
    expect(isWorkerResponse({ ...valid, detail: { ...reply.detail, durations: negative } })).toBe(
      false,
    );
  });

  it("schemas replies are Safe, valid and carry the tree with evidence (C6.4)", async () => {
    const { session } = await opened();
    const rows = await ask(session, { type: "list" });
    if (rows.type !== "rows") throw new Error("expected rows");
    const [login, users] = rows.rows;
    const reply = await ask(session, { type: "schemas", endpointId: users?.id });
    if (reply.type !== "schemas") throw new Error("expected schemas");
    expect(reply.groups).toHaveLength(1);
    const [g] = reply.groups;
    expect(g).toMatchObject({
      direction: "response",
      status: 200,
      mediaType: "application/json",
      state: "inferred",
      bodies: 2,
      sampled: { observed: 2, chosen: 2, parsed: 2 },
      omittedNodes: 0,
      entryIds: [1, 2],
      entryCount: 2,
    });
    expect(g?.nodes.map((n) => [n.depth, n.role, n.name ?? "", n.type, n.required ?? ""])).toEqual([
      [0, "root", "", "object", ""],
      [1, "property", "id", "integer", true],
    ]);
    expect(g?.nodes[0]?.claim).toMatchObject({
      level: "Inferred from multiple samples",
      rule: "F6-type",
      support: 2,
      outOf: 2,
    });
    const loginSchemas = await ask(session, { type: "schemas", endpointId: login?.id });
    if (loginSchemas.type !== "schemas") throw new Error("expected schemas");
    const request = loginSchemas.groups.find((x) => x.direction === "request");
    expect(request?.nodes.find((n) => n.role === "property")).toMatchObject({
      name: "password",
      type: "string",
      presence: { present: 1, of: 1 },
      required: false,
      requiredWithheld: true,
    });
    for (const m of [reply, loginSchemas]) expect(leaks(m)).toEqual([]);
    expect(await ask(session, { type: "schemas", endpointId: "ep-99" })).toMatchObject({
      type: "refused",
      reason: "unknown-endpoint",
    });
  });

  it("the validator rejects a schema group with an unknown key or a free-text note", () => {
    const env = { sessionId: 1, requestId: 1, type: "schemas", endpointId: "ep-1" };
    const group = {
      entryIds: [1],
      entryCount: 1,
      direction: "response",
      state: "unavailable",
      bodies: 1,
      kinds: [],
      nodes: [],
      omittedNodes: 0,
    };
    expect(isWorkerResponse({ ...env, groups: [group] })).toBe(true);
    expect(isWorkerResponse({ ...env, groups: [{ ...group, body: "x" }] })).toBe(false);
    expect(isWorkerResponse({ ...env, groups: [{ ...group, note: "anything" }] })).toBe(false);
  });

  it("strata pages are Safe and valid, by offset or by find number (C9.7a)", async () => {
    const { session } = await opened();
    const rows = await ask(session, { type: "list" });
    if (rows.type !== "rows") throw new Error("expected rows");
    const users = rows.rows[1]?.id;
    const page = await ask(session, { type: "strata", endpointId: users, offset: 0 });
    if (page.type !== "strata") throw new Error("expected strata");
    expect(page.page).toMatchObject({ endpointId: users, total: 2, offset: 0 });
    expect(page.page.rows.map((r) => r.entryId).sort()).toEqual([1, 2]);
    const found = await ask(session, { type: "strata", endpointId: users, find: 2 });
    if (found.type !== "strata") throw new Error("expected strata");
    expect(found.page.rows[found.page.at ?? -1]?.entryId).toBe(2);
    expect(await ask(session, { type: "strata", endpointId: users, find: 3 })).toMatchObject({
      type: "refused",
      reason: "unknown-entry",
    });
    expect(await ask(session, { type: "strata", endpointId: "ep-99", offset: 0 })).toMatchObject({
      type: "refused",
      reason: "unknown-endpoint",
    });
    for (const m of [page, found]) expect(leaks(m)).toEqual([]);
    const env = { sessionId: 1, requestId: 1, type: "strata" };
    expect(isWorkerRequest({ ...env, endpointId: "ep-1", offset: 0, find: 1 })).toBe(false);
    expect(isWorkerRequest({ ...env, endpointId: "ep-1" })).toBe(false);
    const row = { entryId: 1, path: "/a" };
    const good = { endpointId: "ep-1", total: 1, offset: 0, rows: [row] };
    const reply = (p: object) => ({ ...env, page: { diagnostics: [], diagnosticCount: 0, ...p } });
    expect(isWorkerResponse(reply(good))).toBe(true);
    expect(isWorkerResponse(reply({ ...good, rows: [{ ...row, clock: "CANARY" }] }))).toBe(false);
    expect(isWorkerResponse(reply({ ...good, rows: [{ ...row, date: "12/01" }] }))).toBe(false);
    expect(isWorkerResponse(reply({ ...good, rows: [{ ...row, note: "x" }] }))).toBe(false);
  });

  it("refuses unknown endpoints and entries, and requests before an import", async () => {
    const { session } = await opened();
    expect(await ask(session, { type: "detail", endpointId: "ep-99" })).toMatchObject({
      type: "refused",
      reason: "unknown-endpoint",
    });
    expect(await ask(session, { type: "evidence", entryId: 99 })).toMatchObject({
      type: "refused",
      reason: "unknown-entry",
    });
    expect(await ask(createWorkerSession(), { type: "list" })).toMatchObject({
      type: "refused",
      reason: "no-capture",
    });
  });
});

describe("reveal (A13)", () => {
  it("returns the one original value and counts the reveal for the session", async () => {
    const { session } = await opened();
    const evidence = await ask(session, { type: "evidence", entryId: 1 });
    if (evidence.type !== "evidence") throw new Error("expected evidence");
    const auth = evidence.evidence.request.headers.find((h) => h.name === "Authorization");
    expect(auth?.redacted).toBe(true);
    const first = await ask(session, { type: "reveal", entryId: 1, field: auth?.field });
    expect(first).toMatchObject({
      type: "revealed",
      value: "Bearer CANARY-auth-1",
      revealCount: 1,
    });
    const key = await ask(session, {
      type: "reveal",
      entryId: 1,
      field: { location: "request.query", index: 0 },
    });
    expect(key).toMatchObject({ type: "revealed", value: "CANARY-key-1", revealCount: 2 });
  });

  it("refuses unknown field references", async () => {
    const { session } = await opened();
    for (const field of [
      { location: "request.header", index: 99 },
      { location: "request.form", index: 0 },
      { location: "request.query", index: -1 },
      { location: "request.query", index: 0.5 },
    ]) {
      expect(await ask(session, { type: "reveal", entryId: 1, field })).toMatchObject({
        type: "refused",
        reason: "unknown-field",
      });
    }
    expect(
      await ask(session, {
        type: "reveal",
        entryId: 42,
        field: { location: "request.query", index: 0 },
      }),
    ).toMatchObject({
      type: "refused",
      reason: "unknown-entry",
    });
    expect(
      isWorkerRequest({
        type: "reveal",
        sessionId: 1,
        requestId: 1,
        entryId: 1,
        field: { location: "request.url", index: 0 },
      }),
    ).toBe(false);
    expect(
      isWorkerRequest({
        type: "reveal",
        sessionId: 1,
        requestId: 1,
        entryId: 1,
        field: { location: "request.query", index: 0, extra: 1 },
      }),
    ).toBe(false);
  });

  it("the validator rejects view replies with unexpected keys", () => {
    const env = { sessionId: 1, requestId: 1 };
    expect(isWorkerResponse({ ...env, type: "rows", rows: [], note: "x" })).toBe(false);
    expect(isWorkerResponse({ ...env, type: "refused", reason: "anything" })).toBe(false);
    expect(
      isWorkerResponse({
        ...env,
        type: "revealed",
        entryId: 1,
        field: { location: "request.query", index: 0 },
        value: "v",
        revealCount: 1,
      }),
    ).toBe(true);
  });
});
