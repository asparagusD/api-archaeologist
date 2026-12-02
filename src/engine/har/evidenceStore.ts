// The session's evidence (ARCHITECTURE "Session lifecycle", DATA_MODEL): normalized entries by
// find number and every diagnostic, for one capture in one worker. It never holds the file text
// or the parsed tree. The summary it builds is value-free: counts, codes, field names and find
// numbers only, so it may cross to the UI and the CLI as it is (I2).
import {
  DIAGNOSTIC_CODES,
  type Detail,
  type Diagnostic,
  type DiagnosticCode,
  type HarField,
  type Severity,
} from "../model/diagnostic.ts";
import type { NormalizedEntry } from "../model/entry.ts";
import type { EntryId } from "../model/ids.ts";
import type { CaptureHeader } from "./readCapture.ts";

/** All diagnostics with one code and field: the exact count and the first find numbers. */
export interface DiagnosticGroup {
  readonly code: DiagnosticCode;
  readonly severity: Severity;
  readonly field?: HarField;
  readonly count: number;
  /** Ascending, at most `findNumbersPerGroup`; empty for file-level diagnostics. */
  readonly entryIds: readonly EntryId[];
  /** Only for file-level groups (no find numbers), from the first diagnostic. */
  readonly detail?: Detail;
}

export interface SessionSummary {
  /** Items in `log.entries`. */
  readonly entries: number;
  readonly kept: number;
  readonly skipped: number;
  /** Fatal, skipped, warning, info; then code; then field. */
  readonly diagnostics: readonly DiagnosticGroup[];
}

const SEVERITY_ORDER = Object.keys(DIAGNOSTIC_CODES) as Severity[];

export class EvidenceStore {
  readonly header: CaptureHeader;
  readonly entryCount: number;
  private readonly byId = new Map<EntryId, NormalizedEntry>();
  private readonly diagnosticList: Diagnostic[] = [];

  constructor(header: CaptureHeader, entryCount: number) {
    this.header = header;
    this.entryCount = entryCount;
  }

  addEntry(entry: NormalizedEntry): void {
    this.byId.set(entry.id, entry);
  }

  addDiagnostics(diagnostics: readonly Diagnostic[]): void {
    this.diagnosticList.push(...diagnostics);
  }

  entry(id: EntryId): NormalizedEntry | undefined {
    return this.byId.get(id);
  }

  /** The kept entries in find-number order. */
  entries(): NormalizedEntry[] {
    return this.ids().map((id) => this.byId.get(id) as NormalizedEntry);
  }

  /** Find numbers of the kept entries, ascending. */
  ids(): EntryId[] {
    return [...this.byId.keys()].sort((a, b) => a - b);
  }

  /** Diagnostics naming one of `ids`, by find number then recorded order: the first `limit`,
   *  and how many there are. */
  diagnosticsOf(ids: ReadonlySet<EntryId>, limit: number): { list: Diagnostic[]; count: number } {
    const all = this.diagnosticList
      .map((d, i) => ({ d, i }))
      .filter(({ d }) => d.entryId !== undefined && ids.has(d.entryId))
      .sort((a, b) => (a.d.entryId as number) - (b.d.entryId as number) || a.i - b.i);
    return { list: all.slice(0, limit).map(({ d }) => d), count: all.length };
  }

  summary(findNumbersPerGroup: number): SessionSummary {
    const groups = new Map<
      string,
      { group: Omit<DiagnosticGroup, "count" | "entryIds">; count: number; entryIds: EntryId[] }
    >();
    let skipped = 0;
    for (const d of this.diagnosticList) {
      if (d.severity === "skipped") skipped++;
      const key = `${d.code}|${d.field ?? ""}`;
      let g = groups.get(key);
      if (g === undefined) {
        const base = {
          code: d.code,
          severity: d.severity,
          ...(d.field === undefined ? {} : { field: d.field }),
        };
        g = {
          group:
            d.entryId === undefined && d.detail !== undefined
              ? { ...base, detail: d.detail }
              : base,
          count: 0,
          entryIds: [],
        };
        groups.set(key, g);
      }
      g.count++;
      if (
        d.entryId !== undefined &&
        g.entryIds.length < findNumbersPerGroup &&
        !g.entryIds.includes(d.entryId)
      ) {
        g.entryIds.push(d.entryId);
      }
    }
    const rank = (s: Severity) => SEVERITY_ORDER.indexOf(s);
    const text = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);
    const diagnostics = [...groups.values()]
      .map(({ group, count, entryIds }) => ({
        ...group,
        count,
        entryIds: entryIds.sort((a, b) => a - b),
      }))
      .sort(
        (a, b) =>
          rank(a.severity) - rank(b.severity) ||
          text(a.code, b.code) ||
          text(a.field ?? "", b.field ?? ""),
      );
    return { entries: this.entryCount, kept: this.byId.size, skipped, diagnostics };
  }
}
