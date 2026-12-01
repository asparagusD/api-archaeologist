// The typed message protocol between the UI's worker client and the engine worker (DATA_MODEL
// "Worker protocol", ADR-0001, ADR-0008). Every message carries a session id and a request id.
// Responses hold only numbers, fixed codes and HAR field names: no captured text crosses (I2).
// The validators check every response exactly, rejecting unknown keys, so a bug that put text
// into a message would be dropped by the client instead of displayed.
import type { SessionSummary } from "../engine/har/evidenceStore";
import type { IngestPhase } from "../engine/har/openCapture";
import type { ReadErrorKind } from "../engine/har/readCapture";
import {
  DIAGNOSTIC_CODES,
  severityOf,
  type Diagnostic,
  type DiagnosticCode,
} from "../engine/model/diagnostic";

export type SessionId = number;
export type RequestId = number;
export type Envelope = { sessionId: SessionId; requestId: RequestId };

export type WorkerRequest = Envelope & { type: "import"; file: File };

export type Phase = "read" | IngestPhase;
export type FailedCode = "file-read-failed" | "internal-error";

/** Honest progress: `done` comes from the loop doing the work; `total` is null when unknown. */
export type Progress = { phase: Phase; done: number; total: number | null };

export type WorkerResponse = Envelope &
  (
    | ({ type: "progress" } & Progress)
    | { type: "ready"; summary: SessionSummary }
    | { type: "invalid"; error: ReadErrorKind; diagnostic: Diagnostic }
    | { type: "failed"; diagnostic: Diagnostic & { code: FailedCode } }
  );

const PHASES: readonly string[] = ["read", "parse", "normalize"] satisfies Phase[];
const READ_ERRORS: readonly string[] = [
  "too-large",
  "too-deep",
  "not-json",
  "probably-truncated",
  "not-a-har",
  "internal",
] satisfies ReadErrorKind[];
const FAILED: readonly string[] = ["file-read-failed", "internal-error"] satisfies FailedCode[];
const CODES: readonly string[] = Object.values(DIAGNOSTIC_CODES).flat();
/** HAR field names: dotted identifiers only, bounded, so no captured text fits. */
const FIELD = /^(log|entry|request|response)(\.[A-Za-z_]{1,32}){0,2}$/;

type Fields = Record<string, unknown>;

const isCount = (v: unknown): v is number => Number.isSafeInteger(v) && (v as number) >= 0;
const isFields = (v: unknown): v is Fields =>
  typeof v === "object" && v !== null && !Array.isArray(v);
const hasEnvelope = (m: Fields) => isCount(m["sessionId"]) && isCount(m["requestId"]);
const onlyKeys = (m: Fields, allowed: readonly string[]) =>
  Object.keys(m).every((k) => allowed.includes(k));
const isCode = (v: unknown): v is DiagnosticCode => typeof v === "string" && CODES.includes(v);
const isField = (v: unknown) => v === undefined || (typeof v === "string" && FIELD.test(v));
const isIds = (v: unknown) => Array.isArray(v) && v.every((n) => isCount(n) && n > 0);

function isDetail(v: unknown): boolean {
  if (v === undefined) return true;
  return (
    isFields(v) &&
    onlyKeys(v, ["line", "column", "limit", "actual"]) &&
    Object.values(v).every(isCount)
  );
}

export function isDiagnostic(v: unknown): v is Diagnostic {
  return (
    isFields(v) &&
    onlyKeys(v, ["code", "severity", "entryId", "field", "detail"]) &&
    isCode(v["code"]) &&
    v["severity"] === severityOf(v["code"]) &&
    (v["entryId"] === undefined || (isCount(v["entryId"]) && v["entryId"] > 0)) &&
    isField(v["field"]) &&
    isDetail(v["detail"])
  );
}

function isGroup(v: unknown): boolean {
  return (
    isFields(v) &&
    onlyKeys(v, ["code", "severity", "field", "count", "entryIds", "detail"]) &&
    isCode(v["code"]) &&
    v["severity"] === severityOf(v["code"]) &&
    isField(v["field"]) &&
    isCount(v["count"]) &&
    isIds(v["entryIds"]) &&
    isDetail(v["detail"])
  );
}

function isSummary(v: unknown): v is SessionSummary {
  return (
    isFields(v) &&
    onlyKeys(v, ["entries", "kept", "skipped", "diagnostics"]) &&
    isCount(v["entries"]) &&
    isCount(v["kept"]) &&
    isCount(v["skipped"]) &&
    Array.isArray(v["diagnostics"]) &&
    v["diagnostics"].every(isGroup)
  );
}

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
  const envelope = ["sessionId", "requestId", "type"];
  switch (value["type"]) {
    case "progress":
      return (
        onlyKeys(value, [...envelope, "phase", "done", "total"]) &&
        PHASES.includes(value["phase"] as string) &&
        isCount(value["done"]) &&
        (value["total"] === null || isCount(value["total"]))
      );
    case "ready":
      return onlyKeys(value, [...envelope, "summary"]) && isSummary(value["summary"]);
    case "invalid":
      return (
        onlyKeys(value, [...envelope, "error", "diagnostic"]) &&
        READ_ERRORS.includes(value["error"] as string) &&
        isDiagnostic(value["diagnostic"]) &&
        value["diagnostic"].severity === "fatal"
      );
    case "failed":
      return (
        onlyKeys(value, [...envelope, "diagnostic"]) &&
        isDiagnostic(value["diagnostic"]) &&
        FAILED.includes(value["diagnostic"].code)
      );
    default:
      return false;
  }
}
