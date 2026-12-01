// Engine worker entry (ADR-0001): one per capture, created only by client.ts. Accepts only
// well-formed requests and hands them to the handler; raw capture text never leaves this thread.
import { handleRequest } from "./handler";
import { isWorkerRequest, type WorkerResponse } from "./protocol";

/** The two members of the dedicated worker scope this file uses (no WebWorker lib needed). */
interface EngineWorkerScope {
  onmessage: ((event: { data: unknown }) => void) | null;
  postMessage(message: WorkerResponse): void;
}

const scope = globalThis as unknown as EngineWorkerScope;

scope.onmessage = (event) => {
  if (isWorkerRequest(event.data)) {
    void handleRequest(event.data, (message) => scope.postMessage(message));
  }
};
