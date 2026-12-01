// Worker-side request handling, kept free of the worker global so it runs in tests: checks the
// size limit before reading, reads the File's text, calls the engine and posts value-free
// responses. Any thrown error becomes a `failed` code; its message is never forwarded (T6).
import { countEntries } from "../engine/index";
import { policy } from "../engine/policy";
import type { WorkerRequest, WorkerResponse } from "./protocol";

export async function handleRequest(
  request: WorkerRequest,
  post: (message: WorkerResponse) => void,
): Promise<void> {
  const { sessionId, requestId, file } = request;
  const ids = { sessionId, requestId };
  try {
    post({ ...ids, type: "progress", phase: "read", done: 0, total: file.size });
    if (file.size > policy.limits.fileRefuseBytes) {
      post({ ...ids, type: "invalid", reason: "too-large" });
      return;
    }
    let text: string;
    try {
      text = await file.text();
    } catch {
      post({ ...ids, type: "failed", reason: "read-error" });
      return;
    }
    post({ ...ids, type: "progress", phase: "read", done: file.size, total: file.size });
    const result = countEntries(text);
    post(
      result.ok
        ? { ...ids, type: "ready", entryCount: result.entries }
        : { ...ids, type: "invalid", reason: result.error },
    );
  } catch {
    post({ ...ids, type: "failed", reason: "internal" });
  }
}
