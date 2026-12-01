// The engine's public entry point: pure TypeScript (no DOM, React, Tauri or Node), used by the
// worker and by the CLI. openCapture is the one ingest function both call (C3.4); it replaced
// the walking skeleton's countEntries.
export { openCapture } from "./har/openCapture.ts";
export type { IngestPhase, IngestProgress, OpenOptions, OpenResult } from "./har/openCapture.ts";
export type { DiagnosticGroup, EvidenceStore, SessionSummary } from "./har/evidenceStore.ts";
export type { ReadErrorKind } from "./har/readCapture.ts";
export { policy } from "./policy.ts";
