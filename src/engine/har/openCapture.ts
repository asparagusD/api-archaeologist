// Opening a capture: the one engine function the worker and the CLI both call. Text in (the
// worker or CLI read the file), an EvidenceStore and its value-free summary out, or the read
// error. Progress is reported for real work only: parse (no honest partial count, so total is
// null) and normalize k of n from the loop doing it, with the count of diagnostics recorded so
// far (evidence-integrity rule 9). `group` is reported by analyze. The parsed tree is released
// once every entry is normalized. Never throws for bad input.
import type { Diagnostic } from "../model/diagnostic.ts";
import { policy } from "../policy.ts";
import { EvidenceStore, type SessionSummary } from "./evidenceStore.ts";
import { normalizeEntry } from "./normalizeEntry.ts";
import { readCapture, type ReadErrorKind, type ReadLimits } from "./readCapture.ts";

export type IngestPhase = "parse" | "normalize" | "group";

export interface IngestProgress {
  readonly phase: IngestPhase;
  readonly done: number;
  readonly total: number | null;
  /** Normalize only: diagnostics recorded so far (file-level and per entry), a count. */
  readonly diagnostics?: number;
}

export interface OpenOptions {
  readonly onProgress?: (progress: IngestProgress) => void;
  readonly limits?: ReadLimits;
  readonly normalizeStep?: number;
  readonly findNumbersPerGroup?: number;
}

export type OpenResult =
  | { readonly ok: true; readonly store: EvidenceStore; readonly summary: SessionSummary }
  | { readonly ok: false; readonly error: ReadErrorKind; readonly diagnostic: Diagnostic };

/** `byteLength` is the file's size in bytes, used for the policy's size limits. */
export function openCapture(
  text: string,
  byteLength: number,
  options: OpenOptions = {},
): OpenResult {
  const report = options.onProgress ?? (() => undefined);
  const step = Math.max(1, options.normalizeStep ?? policy.ingest.normalizeProgressStep);

  report({ phase: "parse", done: 0, total: null });
  const read = readCapture(text, byteLength, options.limits ?? policy.limits);
  if (!read.ok) return { ok: false, error: read.error, diagnostic: read.diagnostic };

  const source = read.entries;
  const total = source.count;
  const store = new EvidenceStore(read.header, total);
  store.addDiagnostics(read.diagnostics);
  let diagnostics = read.diagnostics.length;
  report({ phase: "normalize", done: 0, total, diagnostics });
  for (let position = 0; position < total; position++) {
    const result = normalizeEntry(source.at(position), position);
    if (result.entry !== undefined) store.addEntry(result.entry);
    store.addDiagnostics(result.diagnostics);
    diagnostics += result.diagnostics.length;
    const done = position + 1;
    if (done % step === 0 || done === total)
      report({ phase: "normalize", done, total, diagnostics });
  }
  source.release();

  const perGroup = options.findNumbersPerGroup ?? policy.ingest.findNumbersPerGroup;
  return { ok: true, store, summary: store.summary(perGroup) };
}
