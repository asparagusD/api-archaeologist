// The UI's handle on the engine worker and the only place a Worker is constructed (layer rule 4,
// ADR-0001). One worker per session: a new import terminates the previous worker first, settles
// its open requests as `superseded`, and drops any reply whose session or request is not current.
import type { FieldRef, SessionView } from "../engine/view/types";
import type { ReadErrorKind } from "../engine/har/readCapture";
import type { ExportOptions } from "../engine/export/bundle";
import type { Diagnostic } from "../engine/model/diagnostic";
import {
  isWorkerResponse,
  type FailedCode,
  type Envelope,
  type Progress,
  type SessionId,
  type WorkerRequest,
  type WorkerResponse,
} from "./protocol";

/** Everything here is value-free: counts, codes, field names and find numbers (I2). */
export type ImportOutcome =
  | { kind: "ready"; summary: SessionView }
  | { kind: "invalid"; error: ReadErrorKind; diagnostic: Diagnostic }
  | { kind: "failed"; code: FailedCode | "worker-error" }
  | { kind: "superseded" };

/** The part of a Worker the client uses, so tests can pass a fake. */
export interface WorkerLike {
  onmessage: ((event: { data: unknown }) => void) | null;
  onerror: ((event: unknown) => void) | null;
  postMessage(message: WorkerRequest): void;
  terminate(): void;
}

export type WorkerFactory = () => WorkerLike;

/** A view reply (Safe data only; `revealed` carries the one value the user asked for). */
export type ViewReply =
  | Extract<
      WorkerResponse,
      {
        type:
          | "rows"
          | "matches"
          | "detail"
          | "evidence"
          | "schemas"
          | "strata"
          | "revealed"
          | "exported"
          | "refused";
      }
    >
  | { type: "superseded" | "no-session" | "failed" };

export interface EngineClient {
  importFile(file: File, onProgress?: (progress: Progress) => void): Promise<ImportOutcome>;
  list(): Promise<ViewReply>;
  /** The endpoints whose every original path matches this search text (ADR-0043). */
  search(text: string): Promise<ViewReply>;
  detail(endpointId: string): Promise<ViewReply>;
  evidence(entryId: number): Promise<ViewReply>;
  schemas(endpointId: string): Promise<ViewReply>;
  /** One page of an endpoint's strata (C9.7a): from an offset, or the page holding a find number. */
  strata(endpointId: string, from: { offset: number } | { find: number }): Promise<ViewReply>;
  reveal(entryId: number, field: FieldRef): Promise<ViewReply>;
  /** The export bundle for these options (C7.4): files and a value-free report. */
  exportFiles(options: ExportOptions): Promise<ViewReply>;
  dispose(): void;
}

interface Pending {
  sessionId: SessionId;
  resolve: (outcome: ImportOutcome) => void;
  onProgress: ((progress: Progress) => void) | undefined;
}

interface PendingView {
  sessionId: SessionId;
  resolve: (reply: ViewReply) => void;
}

function startEngineWorker(): WorkerLike {
  // Vite bundles the worker only when `new URL(...)` sits directly in `new Worker(...)` with
  // literal options (Vite worker docs).
  return new Worker(new URL("./engine.worker.ts", import.meta.url), {
    type: "module",
  }) as unknown as WorkerLike;
}

export function createEngineClient(factory: WorkerFactory = startEngineWorker): EngineClient {
  let lastSession = 0;
  let lastRequest = 0;
  let current: { worker: WorkerLike; sessionId: SessionId } | null = null;
  const pending = new Map<number, Pending>();
  const views = new Map<number, PendingView>();

  const settleSession = (sessionId: SessionId, outcome: ImportOutcome) => {
    for (const [requestId, p] of pending) {
      if (p.sessionId === sessionId) {
        pending.delete(requestId);
        p.resolve(outcome);
      }
    }
  };

  const settleViews = (sessionId: SessionId, reply: ViewReply) => {
    for (const [requestId, v] of views) {
      if (v.sessionId === sessionId) {
        views.delete(requestId);
        v.resolve(reply);
      }
    }
  };

  const ask = (
    request: Exclude<WorkerRequest, Envelope & { type: "import" }>,
  ): Promise<ViewReply> => {
    if (current === null) return Promise.resolve({ type: "no-session" });
    const { worker, sessionId } = current;
    const requestId = ++lastRequest;
    return new Promise<ViewReply>((resolve) => {
      views.set(requestId, { sessionId, resolve });
      worker.postMessage({ ...request, sessionId, requestId });
    });
  };

  const endCurrent = () => {
    if (current === null) return;
    const old = current;
    current = null;
    old.worker.onmessage = null;
    old.worker.onerror = null;
    old.worker.terminate();
    settleSession(old.sessionId, { kind: "superseded" });
    settleViews(old.sessionId, { type: "superseded" });
  };

  const onReply = (data: unknown) => {
    if (!isWorkerResponse(data) || current === null || data.sessionId !== current.sessionId) return;
    const v = views.get(data.requestId);
    if (v !== undefined && v.sessionId === data.sessionId) {
      if (data.type === "progress" || data.type === "ready" || data.type === "invalid") return;
      views.delete(data.requestId);
      v.resolve(data.type === "failed" ? { type: "failed" } : data);
      return;
    }
    const p = pending.get(data.requestId);
    if (p === undefined || p.sessionId !== data.sessionId) return;
    switch (data.type) {
      case "progress":
        p.onProgress?.({
          phase: data.phase,
          done: data.done,
          total: data.total,
          ...(data.diagnostics === undefined ? {} : { diagnostics: data.diagnostics }),
        });
        return;
      case "ready":
        pending.delete(data.requestId);
        p.resolve({ kind: "ready", summary: data.summary });
        return;
      case "invalid":
        pending.delete(data.requestId);
        p.resolve({ kind: "invalid", error: data.error, diagnostic: data.diagnostic });
        return;
      case "failed":
        pending.delete(data.requestId);
        p.resolve({ kind: "failed", code: data.diagnostic.code });
        return;
    }
  };

  return {
    importFile(file, onProgress) {
      endCurrent();
      const sessionId = ++lastSession;
      const requestId = ++lastRequest;
      let worker: WorkerLike;
      try {
        worker = factory();
      } catch {
        // A worker that cannot start is reported like one that crashes; the error is not kept
        // (value-free outcomes only).
        return Promise.resolve({ kind: "failed", code: "worker-error" });
      }
      current = { worker, sessionId };
      worker.onmessage = (event) => onReply(event.data);
      worker.onerror = () => {
        if (current?.sessionId === sessionId) {
          settleSession(sessionId, { kind: "failed", code: "worker-error" });
          settleViews(sessionId, { type: "superseded" });
        }
      };
      return new Promise<ImportOutcome>((resolve) => {
        pending.set(requestId, { sessionId, resolve, onProgress });
        worker.postMessage({ type: "import", sessionId, requestId, file });
      });
    },
    list: () => ask({ type: "list" } as never),
    detail: (endpointId) => ask({ type: "detail", endpointId } as never),
    evidence: (entryId) => ask({ type: "evidence", entryId } as never),
    schemas: (endpointId) => ask({ type: "schemas", endpointId } as never),
    search: (text) => ask({ type: "search", text } as never),
    strata: (endpointId, from) => ask({ type: "strata", endpointId, ...from } as never),
    reveal: (entryId, field) => ask({ type: "reveal", entryId, field } as never),
    exportFiles: (options) => ask({ type: "export", options } as never),
    dispose: endCurrent,
  };
}
