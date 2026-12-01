import { describe, expect, it, vi } from "vitest";
import { createEngineClient, type WorkerLike } from "./client";
import type { WorkerRequest } from "./protocol";

/** A fake worker that records requests and can deliver replies, even after terminate(). */
class FakeWorker implements WorkerLike {
  onmessage: ((event: { data: unknown }) => void) | null = null;
  onerror: ((event: unknown) => void) | null = null;
  readonly sent: WorkerRequest[] = [];
  terminated = false;
  private handler: ((event: { data: unknown }) => void) | null = null;

  postMessage(message: WorkerRequest): void {
    this.sent.push(message);
    this.handler = this.onmessage;
  }
  terminate(): void {
    this.terminated = true;
  }
  /** Delivers through the handler captured at send time: a message already in flight. */
  reply(data: unknown): void {
    this.handler?.({ data });
  }
}

function setup() {
  const workers: FakeWorker[] = [];
  const order: string[] = [];
  const client = createEngineClient(() => {
    order.push(`create ${workers.length + 1}`);
    const w = new FakeWorker();
    const terminate = w.terminate.bind(w);
    w.terminate = () => {
      order.push(`terminate ${workers.indexOf(w) + 1}`);
      terminate();
    };
    workers.push(w);
    return w;
  });
  return { client, workers, order };
}

const file = () => new File(["{}"], "a.har");
const summary = (n: number) => ({
  entries: n,
  kept: n,
  skipped: 0,
  diagnostics: [],
  endpoints: 0,
  hidden: 0,
  origins: [],
});
const missingLog = { code: "missing-log", severity: "fatal", field: "log" } as const;

describe("engine client", () => {
  it("sends one import per worker and resolves with the matching reply", async () => {
    const { client, workers } = setup();
    const done = client.importFile(file());
    const sent = workers[0]?.sent[0];
    expect(sent?.type).toBe("import");
    workers[0]?.reply({
      sessionId: sent?.sessionId,
      requestId: sent?.requestId,
      type: "ready",
      summary: summary(5),
    });
    expect(await done).toEqual({ kind: "ready", summary: summary(5) });
  });

  it("terminates the previous worker before creating the next one", () => {
    const { client, workers, order } = setup();
    void client.importFile(file());
    void client.importFile(file());
    expect(order).toEqual(["create 1", "terminate 1", "create 2"]);
    expect(workers[0]?.terminated).toBe(true);
  });

  it("drops a reply from an old session and settles the old request as superseded", async () => {
    const { client, workers } = setup();
    const first = client.importFile(file());
    const second = client.importFile(file());
    expect(await first).toEqual({ kind: "superseded" });

    const old = workers[0]?.sent[0];
    workers[0]?.reply({
      sessionId: old?.sessionId,
      requestId: old?.requestId,
      type: "ready",
      summary: summary(99),
    });
    const current = workers[1]?.sent[0];
    // Only the session check can stop this one: the request id is the current request's.
    workers[1]?.reply({
      sessionId: old?.sessionId,
      requestId: current?.requestId,
      type: "ready",
      summary: summary(98),
    });
    workers[1]?.reply({
      sessionId: current?.sessionId,
      requestId: current?.requestId,
      type: "ready",
      summary: summary(2),
    });
    expect(await second).toEqual({ kind: "ready", summary: summary(2) });
  });

  it("ignores malformed replies and replies for unknown requests", async () => {
    const { client, workers } = setup();
    const done = client.importFile(file());
    const sent = workers[0]?.sent[0];
    const settled = vi.fn();
    void done.then(settled);
    workers[0]?.reply({ ...sent, type: "ready", summary: { entries: "lots" } });
    workers[0]?.reply({
      sessionId: sent?.sessionId,
      requestId: 12345,
      type: "ready",
      summary: summary(1),
    });
    await Promise.resolve();
    expect(settled).not.toHaveBeenCalled();
    workers[0]?.reply({
      sessionId: sent?.sessionId,
      requestId: sent?.requestId,
      type: "invalid",
      error: "not-a-har",
      diagnostic: missingLog,
    });
    expect(await done).toEqual({ kind: "invalid", error: "not-a-har", diagnostic: missingLog });
  });

  it("reports a worker that cannot be created as failed instead of throwing", async () => {
    const client = createEngineClient(() => {
      throw new Error("blocked");
    });
    await expect(client.importFile(file())).resolves.toEqual({
      kind: "failed",
      code: "worker-error",
    });
  });

  it("reports progress and a worker crash", async () => {
    const { client, workers } = setup();
    const progress = vi.fn();
    const done = client.importFile(file(), progress);
    const sent = workers[0]?.sent[0];
    workers[0]?.reply({
      sessionId: sent?.sessionId,
      requestId: sent?.requestId,
      type: "progress",
      phase: "read",
      done: 0,
      total: 2,
    });
    expect(progress).toHaveBeenCalledWith({ phase: "read", done: 0, total: 2 });
    workers[0]?.onerror?.({});
    expect(await done).toEqual({ kind: "failed", code: "worker-error" });
  });
});

describe("engine client: view requests", () => {
  it("answers no-session before an import", async () => {
    expect(await setup().client.list()).toEqual({ type: "no-session" });
  });

  it("sends a view request to the current worker and resolves with its reply", async () => {
    const { client, workers } = setup();
    void client.importFile(file());
    const reveal = client.reveal(1, { location: "request.header", index: 0 });
    const sent = workers[0]?.sent[1];
    expect(sent).toMatchObject({
      type: "reveal",
      entryId: 1,
      field: { location: "request.header", index: 0 },
    });
    const reply = {
      sessionId: sent?.sessionId,
      requestId: sent?.requestId,
      type: "revealed",
      entryId: 1,
      field: { location: "request.header", index: 0 },
      value: "v",
      revealCount: 1,
    };
    workers[0]?.reply(reply);
    expect(await reveal).toEqual(reply);
  });

  it("settles open view requests as superseded when a new import starts", async () => {
    const { client } = setup();
    void client.importFile(file());
    const rows = client.list();
    void client.importFile(file());
    expect(await rows).toEqual({ type: "superseded" });
  });
});
