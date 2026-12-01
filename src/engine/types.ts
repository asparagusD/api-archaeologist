// The engine's view types: the only engine module the UI and state layers may import, and only
// with type-only imports (tools/repo_graph/rules.json, layer rule 3). Every type here describes
// value-free data the worker sends: counts, codes, HAR field names and find numbers.
export type { DiagnosticGroup, SessionSummary } from "./har/evidenceStore.ts";
export type { IngestPhase } from "./har/openCapture.ts";
export type { ReadErrorKind } from "./har/readCapture.ts";
export type { Detail, Diagnostic, DiagnosticCode, HarField, Severity } from "./model/diagnostic.ts";
export type { EntryId } from "./model/ids.ts";
