// Session isolation (ARCHITECTURE "Session lifecycle", ADR-0001): two imports in a row share
// nothing. The client runs each session in an in-process stand-in for a Worker that uses the
// real worker session, so the store, the handler and the client's session checks are all real.
import { describe, expect, it } from "vitest";
import { analyze } from "../engine/analyze.ts";
import { buildSessionView } from "../engine/view/build.ts";
import { ViewContext } from "../engine/view/safe.ts";
import { createEngineClient, type WorkerLike } from "./client";
import { createWorkerSession } from "./handler";
import type { WorkerRequest } from "./protocol";
import { malformedEntries } from "../../tests/fixtures/malformed-entries.ts";
import { minimal } from "../../tests/fixtures/minimal.ts";

/** Runs the worker session in this thread; replies still arrive after terminate(), as in-flight messages would. */
class InProcessWorker implements WorkerLike {
  onmessage: ((event: { data: unknown }) => void) | null = null;
  onerror: ((event: unknown) => void) | null = null;
  terminated = false;
  readonly session = createWorkerSession();
  late = 0;

  postMessage(message: WorkerRequest): void {
    const deliver = this.onmessage;
    void this.session.handle(message, (reply) => {
      if (this.terminated) this.late++;
      deliver?.({ data: reply });
    });
  }
  terminate(): void {
    this.terminated = true;
  }
}

function setup() {
  const workers: InProcessWorker[] = [];
  const client = createEngineClient(() => {
    const w = new InProcessWorker();
    workers.push(w);
    return w;
  });
  return { client, workers };
}

const fileOf = (text: string) => new File([text], "capture.har");

function expectedSummary(text: string) {
  const r = analyze(text, new TextEncoder().encode(text).length);
  if (!r.ok) throw new Error("fixture must open");
  return buildSessionView(r.summary, r.endpoints, new ViewContext());
}

describe("two sessions in a row", () => {
  it("share nothing: the second summary equals a fresh open, and the first worker is terminated", async () => {
    const { client, workers } = setup();
    const first = await client.importFile(fileOf(malformedEntries()));
    expect(first).toEqual({ kind: "ready", summary: expectedSummary(malformedEntries()) });

    const second = await client.importFile(fileOf(minimal()));
    expect(second).toEqual({ kind: "ready", summary: expectedSummary(minimal()) });
    expect(JSON.stringify(second)).not.toContain("entry-not-object");

    expect(workers.map((w) => w.terminated)).toEqual([true, false]);
    expect(workers[0]?.session).not.toBe(workers[1]?.session);
    expect(workers[1]?.session.store?.ids()).toEqual([1]);
  });

  it("drops the first session's late replies when the second import starts before it ends", async () => {
    const { client, workers } = setup();
    const first = client.importFile(fileOf(malformedEntries()));
    const second = client.importFile(fileOf(minimal()));
    expect(await first).toEqual({ kind: "superseded" });
    expect(await second).toEqual({ kind: "ready", summary: expectedSummary(minimal()) });
    await workers[0]?.session.idle();
    expect(workers[0]?.late).toBeGreaterThan(0);
    expect(workers[0]?.terminated).toBe(true);
  });
});
