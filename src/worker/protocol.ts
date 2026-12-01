// The typed message protocol between the UI's worker client and the engine worker (DATA_MODEL
// "Worker protocol", ADR-0001, ADR-0008). Every message carries a session id and a request id.
// Responses hold only numbers and fixed codes: no captured text crosses (I2). The validators let
// each side reject anything that does not match exactly.

export type SessionId = number;
export type RequestId = number;
export type Envelope = { sessionId: SessionId; requestId: RequestId };

export type WorkerRequest = Envelope & { type: "import"; file: File };

export type Phase = "read";
export type InvalidReason = "too-large" | "not-json" | "no-log" | "no-entries";
export type FailedReason = "read-error" | "internal";

/** Honest progress: `done` comes from the loop doing the work; `total` is null when unknown. */
export type Progress = { phase: Phase; done: number; total: number | null };

export type WorkerResponse = Envelope &
  (
    | ({ type: "progress" } & Progress)
    | { type: "ready"; entryCount: number }
    | { type: "invalid"; reason: InvalidReason }
    | { type: "failed"; reason: FailedReason }
  );

const PHASES: readonly string[] = ["read"] satisfies Phase[];
const INVALID: readonly string[] = [
  "too-large",
  "not-json",
  "no-log",
  "no-entries",
] satisfies InvalidReason[];
const FAILED: readonly string[] = ["read-error", "internal"] satisfies FailedReason[];

type Fields = Record<string, unknown>;

const isCount = (v: unknown): v is number => Number.isSafeInteger(v) && (v as number) >= 0;
const isFields = (v: unknown): v is Fields => typeof v === "object" && v !== null;
const hasEnvelope = (m: Fields) => isCount(m["sessionId"]) && isCount(m["requestId"]);

export function isWorkerRequest(value: unknown): value is WorkerRequest {
  return (
    isFields(value) &&
    hasEnvelope(value) &&
    value["type"] === "import" &&
    value["file"] instanceof File
  );
}

export function isWorkerResponse(value: unknown): value is WorkerResponse {
  if (!isFields(value) || !hasEnvelope(value)) return false;
  switch (value["type"]) {
    case "progress":
      return (
        PHASES.includes(value["phase"] as string) &&
        isCount(value["done"]) &&
        (value["total"] === null || isCount(value["total"]))
      );
    case "ready":
      return isCount(value["entryCount"]);
    case "invalid":
      return INVALID.includes(value["reason"] as string);
    case "failed":
      return FAILED.includes(value["reason"] as string);
    default:
      return false;
  }
}
