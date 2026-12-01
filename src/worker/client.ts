// The UI's handle on the engine worker and the only place a Worker is constructed (layer rule 4,
// ADR-0001). One worker per session: a new import terminates the previous worker first, settles
// its open requests as `superseded`, and drops any reply whose session or request is not current.
import {
  isWorkerResponse,
  type FailedReason,
  type InvalidReason,
  type Progress,
  type SessionId,
  type WorkerRequest,
} from "./protocol";

export type ImportOutcome =
  | { kind: "ready"; entryCount: number }
  | { kind: "invalid"; reason: InvalidReason }
  | { kind: "failed"; reason: FailedReason | "worker-error" }
  | { kind: "superseded" };

/** The part of a Worker the client uses, so tests can pass a fake. */
export interface WorkerLike {
  onmessage: ((event: { data: unknown }) => void) | null;
  onerror: ((event: unknown) => void) | null;
  postMessage(message: WorkerRequest): void;
  terminate(): void;
}

export type WorkerFactory = () => WorkerLike;

export interface EngineClient {
  importFile(file: File, onProgress?: (progress: Progress) => void): Promise<ImportOutcome>;
  dispose(): void;
}

interface Pending {
  sessionId: SessionId;
  resolve: (outcome: ImportOutcome) => void;
  onProgress: ((progress: Progress) => void) | undefined;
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

  const settleSession = (sessionId: SessionId, outcome: ImportOutcome) => {
    for (const [requestId, p] of pending) {
      if (p.sessionId === sessionId) {
        pending.delete(requestId);
        p.resolve(outcome);
      }
    }
  };

  const endCurrent = () => {
    if (current === null) return;
    const old = current;
    current = null;
    old.worker.onmessage = null;
    old.worker.onerror = null;
    old.worker.terminate();
    settleSession(old.sessionId, { kind: "superseded" });
  };

  const onReply = (data: unknown) => {
    if (!isWorkerResponse(data) || current === null || data.sessionId !== current.sessionId) return;
    const p = pending.get(data.requestId);
    if (p === undefined || p.sessionId !== data.sessionId) return;
    switch (data.type) {
      case "progress":
        p.onProgress?.({ phase: data.phase, done: data.done, total: data.total });
        return;
      case "ready":
        pending.delete(data.requestId);
        p.resolve({ kind: "ready", entryCount: data.entryCount });
        return;
      case "invalid":
        pending.delete(data.requestId);
        p.resolve({ kind: "invalid", reason: data.reason });
        return;
      case "failed":
        pending.delete(data.requestId);
        p.resolve({ kind: "failed", reason: data.reason });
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
        return Promise.resolve({ kind: "failed", reason: "worker-error" });
      }
      current = { worker, sessionId };
      worker.onmessage = (event) => onReply(event.data);
      worker.onerror = () => {
        if (current?.sessionId === sessionId) {
          settleSession(sessionId, { kind: "failed", reason: "worker-error" });
        }
      };
      return new Promise<ImportOutcome>((resolve) => {
        pending.set(requestId, { sessionId, resolve, onProgress });
        worker.postMessage({ type: "import", sessionId, requestId, file });
      });
    },
    dispose: endCurrent,
  };
}
