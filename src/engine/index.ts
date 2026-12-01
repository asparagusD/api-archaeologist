// The engine's public entry point: pure TypeScript (no DOM, React, Tauri or Node), used by the
// worker and by the CLI. openCapture is the one ingest function both call (C3.4); analyze adds
// endpoint grouping (C4.5) and replaces it in the worker with C5.5.
export { analyze } from "./analyze.ts";
export type { AnalyzeResult } from "./analyze.ts";
export type { EndpointCandidate } from "./endpoints/group.ts";
export { openCapture } from "./har/openCapture.ts";
export type { IngestPhase, IngestProgress, OpenOptions, OpenResult } from "./har/openCapture.ts";
export type { DiagnosticGroup, EvidenceStore, SessionSummary } from "./har/evidenceStore.ts";
export type { ReadErrorKind } from "./har/readCapture.ts";
export { policy } from "./policy.ts";
