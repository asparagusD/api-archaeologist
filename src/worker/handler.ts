// The worker's session, kept free of the worker global so it runs in tests. One per worker, so
// one per capture (ADR-0001): it refuses files over the size limit unread, reads the File's text,
// calls the engine's openCapture with progress and keeps the EvidenceStore for later requests.
// Responses are value-free; any thrown error becomes a `failed` code and its message is never
// forwarded (T6).
import { fatal } from "../engine/model/diagnostic";
import { openCapture } from "../engine/har/openCapture";
import { checkSize } from "../engine/har/readCapture";
import type { EvidenceStore } from "../engine/har/evidenceStore";
import { policy } from "../engine/policy";
import type { WorkerRequest, WorkerResponse } from "./protocol";

export interface WorkerSession {
  /** The open capture's evidence, or null before an import succeeds. */
  readonly store: EvidenceStore | null;
  handle(request: WorkerRequest, post: (message: WorkerResponse) => void): Promise<void>;
  /** Settles when the request being handled has finished (tests). */
  idle(): Promise<void>;
}

export function createWorkerSession(): WorkerSession {
  let store: EvidenceStore | null = null;
  let current: Promise<void> = Promise.resolve();

  async function open(request: WorkerRequest, post: (message: WorkerResponse) => void) {
    const { sessionId, requestId, file } = request;
    const ids = { sessionId, requestId };
    store = null;
    try {
      post({ ...ids, type: "progress", phase: "read", done: 0, total: file.size });
      if (checkSize(file.size, policy.limits) === "refuse") {
        const detail = { limit: policy.limits.fileRefuseBytes, actual: file.size };
        post({
          ...ids,
          type: "invalid",
          error: "too-large",
          diagnostic: fatal("file-too-large", detail),
        });
        return;
      }
      let text: string;
      try {
        text = await file.text();
      } catch {
        post({
          ...ids,
          type: "failed",
          diagnostic: { ...fatal("file-read-failed"), code: "file-read-failed" },
        });
        return;
      }
      post({ ...ids, type: "progress", phase: "read", done: file.size, total: file.size });
      const result = openCapture(text, file.size, {
        onProgress: (p) => post({ ...ids, type: "progress", ...p }),
      });
      if (!result.ok) {
        post({ ...ids, type: "invalid", error: result.error, diagnostic: result.diagnostic });
        return;
      }
      store = result.store;
      post({ ...ids, type: "ready", summary: result.summary });
    } catch {
      post({
        ...ids,
        type: "failed",
        diagnostic: { ...fatal("internal-error"), code: "internal-error" },
      });
    }
  }

  return {
    get store() {
      return store;
    },
    handle(request, post) {
      current = open(request, post);
      return current;
    },
    idle: () => current,
  };
}
