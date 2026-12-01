// Engine worker entry (ADR-0001): one per capture, created only by client.ts. Accepts only
// well-formed requests and hands them to this worker's session; raw capture text and the
// EvidenceStore never leave this thread. A new import terminates the whole worker, so nothing
// here outlives its capture.
import { createWorkerSession } from "./handler";
import { isWorkerRequest, type WorkerResponse } from "./protocol";

/** The two members of the dedicated worker scope this file uses (no WebWorker lib needed). */
interface EngineWorkerScope {
  onmessage: ((event: { data: unknown }) => void) | null;
  postMessage(message: WorkerResponse): void;
}

const scope = globalThis as unknown as EngineWorkerScope;
const session = createWorkerSession();

scope.onmessage = (event) => {
  if (isWorkerRequest(event.data)) {
    void session.handle(event.data, (message) => scope.postMessage(message));
  }
};
