// The engine's analysis of one capture: open it (openCapture: read, parse, normalize), then group
// the kept entries into endpoint candidates (C4.5). Diagnostics from grouping (entries outside
// endpoint discovery) join the session summary. Pure and deterministic: the same text gives the
// same result. The worker moves to this in C5.5, when Safe view-models exist; the CLI uses it now.
import { groupEndpoints, type EndpointCandidate } from "./endpoints/group.ts";
import type { EvidenceStore, SessionSummary } from "./har/evidenceStore.ts";
import { openCapture, type OpenOptions, type OpenResult } from "./har/openCapture.ts";
import type { EntryId } from "./model/ids.ts";
import { policy } from "./policy.ts";

export type AnalyzeResult =
  | {
      readonly ok: true;
      readonly store: EvidenceStore;
      readonly summary: SessionSummary;
      readonly endpoints: readonly EndpointCandidate[];
      /** Kept entries outside endpoint discovery, each with a diagnostic in the summary. */
      readonly excluded: readonly EntryId[];
    }
  | Extract<OpenResult, { ok: false }>;

export function analyze(
  text: string,
  byteLength: number,
  options: OpenOptions = {},
): AnalyzeResult {
  const opened = openCapture(text, byteLength, options);
  if (!opened.ok) return opened;
  const { store } = opened;
  // Grouping has no partial count worth reporting: started, total unknown (rule 9).
  options.onProgress?.({ phase: "group", done: 0, total: null });
  const grouping = groupEndpoints(store.entries());
  store.addDiagnostics(grouping.diagnostics);
  const perGroup = options.findNumbersPerGroup ?? policy.ingest.findNumbersPerGroup;
  return {
    ok: true,
    store,
    summary: store.summary(perGroup),
    endpoints: grouping.endpoints,
    excluded: grouping.excluded,
  };
}
