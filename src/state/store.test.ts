import { describe, expect, it } from "vitest";
import { emptyDetail, safeText } from "../../tests/support/viewModels.ts";
import type { EndpointDetail, EndpointRow, SessionView } from "../engine/view/types";
import type { EngineClient, ImportOutcome, ViewReply } from "../worker/client";
import type { Progress } from "../worker/protocol";
import { createSessionStore, type SessionStore } from "./store";

function row(id: string, over: Partial<Omit<EndpointRow, "id">> = {}): EndpointRow {
  return {
    id,
    method: safeText("GET"),
    template: safeText(`/${id}`),
    origin: safeText("https://api.example.test"),
    requestCount: 1,
    statuses: [200],
    normalized: false,
    templateLevel: "Observed once",
    trafficClass: "api",
    hidden: false,
    searchText: [],
    searchTruncated: false,
    dynamicSegments: [],
    ...over,
  };
}

const summary = (over: Partial<SessionView> = {}): SessionView => ({
  entries: 2,
  kept: 2,
  skipped: 0,
  diagnostics: [],
  endpoints: 2,
  hidden: 0,
  origins: [safeText("https://api.example.test")],
  ...over,
});

const detailOf = (r: EndpointRow): EndpointDetail => emptyDetail(r);

/** A client the test settles by hand: each call is queued with its resolver. */
function fakeClient() {
  const imports: { resolve: (o: ImportOutcome) => void; progress: (p: Progress) => void }[] = [];
  const lists: ((r: ViewReply) => void)[] = [];
  const details: { id: string; resolve: (r: ViewReply) => void }[] = [];
  const schemas: { id: string; resolve: (r: ViewReply) => void }[] = [];
  const evidence: { id: number; resolve: (r: ViewReply) => void }[] = [];
  const strata: { id: string; from: object; resolve: (r: ViewReply) => void }[] = [];
  const searches: { text: string; resolve: (r: ViewReply) => void }[] = [];
  let disposed = 0;
  const client: EngineClient = {
    importFile: (_file, onProgress) =>
      new Promise((resolve) => imports.push({ resolve, progress: (p) => onProgress?.(p) })),
    list: () => new Promise((resolve) => lists.push(resolve)),
    detail: (id) => new Promise((resolve) => details.push({ id, resolve })),
    schemas: (id) => new Promise((resolve) => schemas.push({ id, resolve })),
    evidence: (id) => new Promise((resolve) => evidence.push({ id, resolve })),
    strata: (id, from) => new Promise((resolve) => strata.push({ id, from, resolve })),
    search: (text) => new Promise((resolve) => searches.push({ text, resolve })),
    reveal: () => Promise.resolve({ type: "no-session" }),
    exportFiles: () => Promise.resolve({ type: "no-session" }),
    dispose: () => {
      disposed++;
    },
  };
  return {
    client,
    imports,
    lists,
    details,
    schemas,
    evidence,
    strata,
    searches,
    disposed: () => disposed,
  };
}

const env = { sessionId: 1, requestId: 1 };
const tick = () => new Promise<void>((r) => setTimeout(r, 0));

function setup() {
  const fake = fakeClient();
  const frames: (() => void)[] = [];
  const clock = { t: 0 };
  const store = createSessionStore(fake.client, {
    frame: (cb) => frames.push(cb),
    now: () => clock.t,
  });
  const flushFrames = () => frames.splice(0).forEach((cb) => cb());
  return { ...fake, store, flushFrames, clock };
}

/** Imports a file and answers the import and the row list. */
async function open(
  s: ReturnType<typeof setup>,
  rows: readonly EndpointRow[],
  name = "a.har",
): Promise<void> {
  const done = s.store.importFile(new File(["{}"], name));
  s.imports.at(-1)?.resolve({ kind: "ready", summary: summary({ endpoints: rows.length }) });
  await tick();
  s.lists.at(-1)?.({ ...env, type: "rows", rows });
  await done;
}

const ids = (store: SessionStore) => store.visibleRows().map((r) => r.id);

describe("session store (ADR-0008)", () => {
  it("starts empty and loads the summary, then the rows", async () => {
    const s = setup();
    expect(s.store.getState().import.kind).toBe("idle");
    const done = s.store.importFile(new File(["{}"], "a.har"));
    expect(s.store.getState().import).toEqual({
      kind: "importing",
      fileName: "a.har",
      progress: null,
      phases: {},
    });
    s.imports[0]?.resolve({ kind: "ready", summary: summary() });
    await tick();
    expect(s.store.getState().import).toEqual({ kind: "ready", fileName: "a.har" });
    expect(s.store.getState().summary?.endpoints).toBe(2);
    expect(s.store.getState().rows).toEqual({ kind: "loading" });
    s.lists[0]?.({ ...env, type: "rows", rows: [row("a"), row("b")] });
    await done;
    expect(ids(s.store)).toEqual(["a", "b"]);
  });

  it("applies progress at most once per frame, the latest value", () => {
    const s = setup();
    void s.store.importFile(new File(["{}"], "a.har"));
    s.imports[0]?.progress({ phase: "read", done: 1, total: 4 });
    s.imports[0]?.progress({ phase: "read", done: 3, total: 4 });
    expect(s.store.getState().import).toMatchObject({ progress: null });
    s.flushFrames();
    expect(s.store.getState().import).toMatchObject({ progress: { done: 3, total: 4 } });
  });

  it("logs every phase from every event, even several within one frame", () => {
    const s = setup();
    void s.store.importFile(new File(["{}"], "a.har"));
    const report = s.imports[0]?.progress ?? (() => undefined);
    s.clock.t = 10;
    report({ phase: "read", done: 0, total: 4 });
    s.clock.t = 18;
    report({ phase: "read", done: 4, total: 4 });
    s.clock.t = 20;
    report({ phase: "parse", done: 0, total: null });
    s.clock.t = 50;
    report({ phase: "normalize", done: 0, total: 6, diagnostics: 0 });
    report({ phase: "normalize", done: 3, total: 6, diagnostics: 2 });
    s.flushFrames();
    expect(s.store.getState().import).toMatchObject({
      progress: { phase: "normalize", done: 3, total: 6, diagnostics: 2 },
      phases: {
        read: { done: 4, total: 4, startedAt: 10, endedAt: 20 },
        parse: { done: 0, total: null, startedAt: 20, endedAt: 50 },
        normalize: { done: 3, total: 6, diagnostics: 2, startedAt: 50, endedAt: null },
      },
    });
    s.clock.t = 70;
    report({ phase: "group", done: 0, total: null });
    s.flushFrames();
    expect(s.store.getState().import).toMatchObject({
      phases: {
        normalize: { done: 3, total: 6, diagnostics: 2, endedAt: 70 },
        group: { startedAt: 70, endedAt: null },
      },
    });
  });

  it("keeps the snapshot identity until something changes", async () => {
    const s = setup();
    const first = s.store.getState();
    expect(s.store.getState()).toBe(first);
    let calls = 0;
    const off = s.store.subscribe(() => calls++);
    await open(s, [row("a")]);
    expect(s.store.getState()).not.toBe(first);
    expect(calls).toBeGreaterThan(0);
    off();
  });

  it("ignores every reply from an older session", async () => {
    const s = setup();
    void s.store.importFile(new File(["{}"], "old.har"));
    const oldImport = s.imports[0];
    void s.store.importFile(new File(["{}"], "new.har"));
    oldImport?.progress({ phase: "read", done: 9, total: 9 });
    s.flushFrames();
    oldImport?.resolve({ kind: "ready", summary: summary({ endpoints: 99 }) });
    await tick();
    expect(s.store.getState().import).toEqual({
      kind: "importing",
      fileName: "new.har",
      progress: null,
      phases: {},
    });
    expect(s.store.getState().summary).toBeNull();
  });

  it("ignores a row list and a detail that answer an older session", async () => {
    const s = setup();
    await open(s, [row("a")], "old.har");
    s.store.select("a");
    const oldDetail = s.details[0];
    const next = s.store.importFile(new File(["{}"], "new.har"));
    s.imports.at(-1)?.resolve({ kind: "ready", summary: summary() });
    await tick();
    const newList = s.lists.at(-1);
    s.lists[0]?.({ ...env, type: "rows", rows: [row("stale")] });
    oldDetail?.resolve({ ...env, type: "detail", detail: detailOf(row("a")) });
    await tick();
    expect(s.store.getState().rows).toEqual({ kind: "loading" });
    expect(s.store.getState().details.size).toBe(0);
    newList?.({ ...env, type: "rows", rows: [row("b")] });
    await next;
    expect(ids(s.store)).toEqual(["b"]);
  });

  it("leaves nothing from the first import after a second one", async () => {
    const s = setup();
    await open(s, [row("a"), row("b")], "first.har");
    s.store.setFilter({ text: "a", methods: [safeText("GET")] });
    s.store.setSort("requests-asc");
    s.store.select("a");
    s.details[0]?.resolve({ ...env, type: "detail", detail: detailOf(row("a")) });
    await tick();
    expect(s.store.getState().details.size).toBe(1);

    const next = s.store.importFile(new File(["{}"], "second.har"));
    const cleared = s.store.getState();
    expect(cleared.summary).toBeNull();
    expect(cleared.rows).toEqual({ kind: "none" });
    expect(cleared.selectedId).toBeNull();
    expect(cleared.details.size).toBe(0);
    expect(cleared.filters).toEqual({ text: "", methods: [], origins: [], traffic: {} });
    expect(cleared.sort).toBe("requests-desc");
    s.imports.at(-1)?.resolve({ kind: "ready", summary: summary() });
    await tick();
    s.lists.at(-1)?.({ ...env, type: "rows", rows: [row("c")] });
    await next;
    expect(ids(s.store)).toEqual(["c"]);
    expect(JSON.stringify([...s.store.getState().details])).not.toContain("first");
  });

  it("records an invalid file and a failed import without rows", async () => {
    const s = setup();
    const a = s.store.importFile(new File(["{}"], "bad.har"));
    s.imports[0]?.resolve({
      kind: "invalid",
      error: "not-a-har",
      diagnostic: { code: "missing-entries", severity: "fatal" },
    });
    await a;
    expect(s.store.getState().import).toMatchObject({ kind: "invalid", error: "not-a-har" });
    expect(s.lists).toHaveLength(0);
    const b = s.store.importFile(new File(["{}"], "bad2.har"));
    s.imports[1]?.resolve({ kind: "failed", code: "worker-error" });
    await b;
    expect(s.store.getState().import).toMatchObject({ kind: "failed", code: "worker-error" });
  });

  it("keeps one detail per session and endpoint, and requests it once", async () => {
    const s = setup();
    await open(s, [row("a"), row("b")]);
    s.store.select("a");
    expect(s.store.getState().details.get(s.store.detailKey("a"))).toEqual({ kind: "loading" });
    s.details[0]?.resolve({ ...env, type: "detail", detail: detailOf(row("a")) });
    await tick();
    s.store.select("b");
    s.store.select("a");
    expect(s.details.map((d) => d.id)).toEqual(["a", "b"]);
    expect(s.store.getState().details.get(s.store.detailKey("a"))).toMatchObject({
      kind: "ready",
    });
  });

  it("refuses a detail reply for another endpoint and a refused reply", async () => {
    const s = setup();
    await open(s, [row("a"), row("b")]);
    s.store.select("a");
    s.details[0]?.resolve({ ...env, type: "detail", detail: detailOf(row("b")) });
    s.store.select("b");
    s.details[1]?.resolve({ ...env, type: "refused", reason: "unknown-endpoint" });
    await tick();
    expect(s.store.getState().details.get(s.store.detailKey("a"))).toEqual({ kind: "failed" });
    expect(s.store.getState().details.get(s.store.detailKey("b"))).toEqual({ kind: "failed" });
  });

  it("never stores a revealed value, even one sent in place of a detail", async () => {
    const s = setup();
    await open(s, [row("a")]);
    expect("reveal" in s.store).toBe(false);
    s.store.select("a");
    s.details[0]?.resolve({
      ...env,
      type: "revealed",
      entryId: 1,
      field: { location: "request.header", index: 0 },
      value: "CANARY-store-reveal" as never,
      revealCount: 1,
    });
    await tick();
    expect(JSON.stringify([...s.store.getState().details])).not.toContain("CANARY");
    expect(s.store.getState().details.get(s.store.detailKey("a"))).toEqual({ kind: "failed" });
  });

  it("ignores a selection that is not a row", async () => {
    const s = setup();
    await open(s, [row("a")]);
    s.store.select("zzz");
    expect(s.store.getState().selectedId).toBeNull();
    expect(s.details).toHaveLength(0);
  });

  it("keeps the selection through a filter change while the endpoint is visible", async () => {
    const s = setup();
    await open(s, [
      row("users", { template: safeText("/users") }),
      row("orders", { template: safeText("/orders") }),
    ]);
    s.store.select("users");
    s.store.setFilter({ text: "user" });
    expect(s.store.getState().selectedId).toBe("users");
    s.store.setSort("requests-asc");
    expect(s.store.getState().selectedId).toBe("users");
    s.store.setFilter({ text: "orders" });
    expect(s.store.getState().selectedId).toBeNull();
  });

  it("closes the session: disposes the worker and clears everything", async () => {
    const s = setup();
    await open(s, [row("a")]);
    s.store.select("a");
    s.store.closeSession();
    expect(s.disposed()).toBe(1);
    expect(s.store.getState().import.kind).toBe("idle");
    expect(s.store.getState().rows).toEqual({ kind: "none" });
    expect(s.store.getState().selectedId).toBeNull();
    s.details[0]?.resolve({ ...env, type: "detail", detail: detailOf(row("a")) });
    await tick();
    expect(s.store.getState().details.size).toBe(0);
  });
});

describe("schemas and evidence answers kept per session (C9.6)", () => {
  const evidenceOf = (entryId: number) => ({
    entryId: entryId as never,
    request: {
      method: safeText("GET"),
      url: safeText("/a"),
      headers: [],
      query: [],
      cookies: [],
      body: { state: "empty" as const },
    },
  });

  it("asks once per endpoint and per entry, and keeps the answers for the session", async () => {
    const s = setup();
    await open(s, [row("a")]);
    s.store.loadSchemas("a");
    s.store.loadSchemas("a");
    expect(s.schemas.map((x) => x.id)).toEqual(["a"]);
    expect(s.store.getState().schemas.get(s.store.detailKey("a"))).toEqual({ kind: "loading" });
    s.schemas[0]?.resolve({ ...env, type: "schemas", endpointId: "a", groups: [] });
    s.store.loadEvidence(7);
    s.store.loadEvidence(7);
    expect(s.evidence.map((x) => x.id)).toEqual([7]);
    s.evidence[0]?.resolve({ ...env, type: "evidence", evidence: evidenceOf(7) });
    await tick();
    expect(s.store.getState().schemas.get(s.store.detailKey("a"))).toEqual({
      kind: "ready",
      groups: [],
    });
    expect(s.store.getState().evidence.get(s.store.evidenceKey(7))).toMatchObject({
      kind: "ready",
    });
  });

  it("drops answers from an older session and answers for another target", async () => {
    const s = setup();
    await open(s, [row("a")], "old.har");
    s.store.loadSchemas("a");
    s.store.loadEvidence(3);
    const oldSchemas = s.schemas[0];
    const oldEvidence = s.evidence[0];
    await open(s, [row("a")], "new.har");
    oldSchemas?.resolve({ ...env, type: "schemas", endpointId: "a", groups: [] });
    oldEvidence?.resolve({ ...env, type: "evidence", evidence: evidenceOf(3) });
    await tick();
    expect(s.store.getState().schemas.size).toBe(0);
    expect(s.store.getState().evidence.size).toBe(0);
    s.store.loadSchemas("a");
    s.schemas.at(-1)?.resolve({ ...env, type: "schemas", endpointId: "b", groups: [] });
    s.store.loadEvidence(4);
    s.evidence.at(-1)?.resolve({ ...env, type: "evidence", evidence: evidenceOf(5) });
    await tick();
    expect(s.store.getState().schemas.get(s.store.detailKey("a"))).toEqual({ kind: "failed" });
    expect(s.store.getState().evidence.get(s.store.evidenceKey(4))).toEqual({ kind: "failed" });
  });
});

describe("evidence strata pages (C9.7a)", () => {
  const page = (endpointId: string, offset: number, at?: number) => ({
    endpointId,
    total: 600,
    offset,
    rows: [{ entryId: (offset + 1) as never, path: safeText("/a") }],
    ...(at === undefined ? {} : { at }),
    diagnostics: [],
    diagnosticCount: 0,
  });

  it("asks once per page and keeps it for the session; a jump keeps its page and gives the index", async () => {
    const s = setup();
    await open(s, [row("a")]);
    s.store.loadStrata("a", 0);
    s.store.loadStrata("a", 0);
    expect(s.strata.map((x) => [x.id, x.from])).toEqual([["a", { offset: 0 }]]);
    s.strata[0]?.resolve({ ...env, type: "strata", page: page("a", 0) });
    await tick();
    expect(s.store.getState().strata.get(s.store.strataKey("a", 0))).toMatchObject({
      kind: "ready",
      page: { offset: 0 },
    });
    const jump = s.store.jumpToEntry("a", 550);
    expect(s.strata.at(-1)?.from).toEqual({ find: 550 });
    s.strata.at(-1)?.resolve({ ...env, type: "strata", page: page("a", 500, 549) });
    expect(await jump).toBe(549);
    expect(s.store.getState().strata.get(s.store.strataKey("a", 500))).toMatchObject({
      kind: "ready",
    });
    const missing = s.store.jumpToEntry("a", 9);
    s.strata.at(-1)?.resolve({ ...env, type: "refused", reason: "unknown-entry" });
    expect(await missing).toBeNull();
  });

  it("drops a page from an older session or for another endpoint", async () => {
    const s = setup();
    await open(s, [row("a")], "old.har");
    s.store.loadStrata("a", 0);
    const old = s.strata[0];
    await open(s, [row("a")], "new.har");
    old?.resolve({ ...env, type: "strata", page: page("a", 0) });
    await tick();
    expect(s.store.getState().strata.size).toBe(0);
    s.store.loadStrata("a", 0);
    s.strata.at(-1)?.resolve({ ...env, type: "strata", page: page("b", 0) });
    await tick();
    expect(s.store.getState().strata.get(s.store.strataKey("a", 0))).toEqual({ kind: "failed" });
  });
});

describe("search over every original path (ADR-0043)", () => {
  const capped = row("capped", {
    template: safeText("/users/{id}"),
    searchText: [safeText("/users/1")],
    searchTruncated: true,
  });

  it("asks the worker when a row stops at the cap, and lists what it matched", async () => {
    const s = setup();
    await open(s, [capped, row("other")], "big.har");
    s.store.setFilter({ text: "users 9999" });
    expect(s.searches.map((q) => q.text)).toEqual(["users 9999"]);
    expect(ids(s.store)).toEqual([]);
    s.searches[0]?.resolve({
      ...env,
      type: "matches",
      text: "users 9999",
      endpointIds: ["capped"],
    });
    await tick();
    expect(ids(s.store)).toEqual(["capped"]);
  });

  it("drops an answer for text the user has already changed", async () => {
    const s = setup();
    await open(s, [capped], "big.har");
    s.store.setFilter({ text: "users 9" });
    s.store.setFilter({ text: "users 99" });
    s.searches[0]?.resolve({ ...env, type: "matches", text: "users 9", endpointIds: ["capped"] });
    await tick();
    expect(ids(s.store)).toEqual([]);
  });

  it("marks the search pending, then failed when the worker refuses", async () => {
    const s = setup();
    await open(s, [capped], "big.har");
    s.store.setFilter({ text: "users 9" });
    expect(s.store.getState().deepMatches).toEqual({ text: "users 9", status: "pending" });
    s.searches[0]?.resolve({ ...env, type: "refused", reason: "no-capture" });
    await tick();
    expect(s.store.getState().deepMatches).toEqual({ text: "users 9", status: "failed" });
  });

  it("keeps one request in flight and sends the latest text when it answers", async () => {
    const s = setup();
    await open(s, [capped], "big.har");
    s.store.setFilter({ text: "users 9" });
    s.store.setFilter({ text: "users 99" });
    s.store.setFilter({ text: "users 999" });
    expect(s.searches.map((q) => q.text)).toEqual(["users 9"]);
    s.searches[0]?.resolve({ ...env, type: "matches", text: "users 9", endpointIds: [] });
    await tick();
    expect(s.searches.map((q) => q.text)).toEqual(["users 9", "users 999"]);
    s.searches[1]?.resolve({ ...env, type: "matches", text: "users 999", endpointIds: ["capped"] });
    await tick();
    expect(ids(s.store)).toEqual(["capped"]);
  });

  it("keeps a capped row selected while its search is pending, then drops it if unmatched", async () => {
    const s = setup();
    await open(s, [capped, row("other")], "big.har");
    s.store.select("capped");
    s.store.setFilter({ text: "users 9" });
    expect(s.store.getState().selectedId).toBe("capped");
    s.searches[0]?.resolve({ ...env, type: "matches", text: "users 9", endpointIds: [] });
    await tick();
    expect(s.store.getState().selectedId).toBeNull();
  });

  it("drops the answer of a session closed while it was pending", async () => {
    const s = setup();
    await open(s, [capped], "big.har");
    s.store.setFilter({ text: "users 9" });
    s.store.closeSession();
    s.searches[0]?.resolve({ ...env, type: "matches", text: "users 9", endpointIds: ["capped"] });
    await tick();
    expect(s.store.getState().deepMatches).toBeNull();
  });

  it("does not ask when no row is capped or the text is empty", async () => {
    const s = setup();
    await open(s, [row("a")], "small.har");
    s.store.setFilter({ text: "a" });
    s.store.setFilter({ text: "  " });
    expect(s.searches).toHaveLength(0);
  });
});
