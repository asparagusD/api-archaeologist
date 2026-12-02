// The engine's public entry point: pure TypeScript (no DOM, React, Tauri or Node). The CLI reads
// the policy and shared types from it; the worker imports engine/analyze directly. openCapture
// is the one ingest function (C3.4); analyze runs it and adds endpoint grouping (C4.5).
export { analyze } from "./analyze.ts";
export type { AnalyzeResult } from "./analyze.ts";
export type { EndpointCandidate } from "./endpoints/group.ts";
export { openCapture } from "./har/openCapture.ts";
export type { IngestPhase, IngestProgress, OpenOptions, OpenResult } from "./har/openCapture.ts";
export type { DiagnosticGroup, EvidenceStore, SessionSummary } from "./har/evidenceStore.ts";
export type { ReadErrorKind } from "./har/readCapture.ts";
export { policy } from "./policy.ts";
