// The UI session store (ADR-0008, option B): a hand-written external store read through React's
// useSyncExternalStore. It holds only Safe view-models (I2): the session summary, every endpoint
// row, filters, sort, selection and a cache of endpoint details. Revealed values never enter it
// (A13): it has no reveal action, only the session's count of reveals, and any reply that is not
// the expected kind is dropped.
//
// Stale replies: every action captures the store's session number; a reply is applied only if
// that session is still current and, for a detail, if it answers the latest request for that
// endpoint. Importing a file or closing the session clears everything first.
import type {
  EndpointDetail,
  EndpointRow,
  EvidenceView,
  SchemaGroupView,
  SessionView,
  StrataPage,
} from "../engine/view/types";
import type { EngineClient, ImportOutcome, ViewReply } from "../worker/client";
import type { Phase, Progress } from "../worker/protocol";
import {
  DEFAULT_FILTERS,
  DEFAULT_SORT,
  filterAndSort,
  memoLast,
  type DeepMatches,
  type Filters,
  type SortOrder,
} from "./selectors";
import { searchWords } from "../shared/searchRule";

/** One import phase as the worker reported it: its latest counts and when it started and ended
 *  (the next phase's first event ends it). Times are this page's clock, in milliseconds. */
export interface PhaseRecord {
  readonly done: number;
  readonly total: number | null;
  readonly diagnostics?: number;
  readonly startedAt: number;
  readonly endedAt: number | null;
}
export type PhaseLog = Readonly<Partial<Record<Phase, PhaseRecord>>>;

export type ImportState =
  | { readonly kind: "idle" }
  | {
      readonly kind: "importing";
      readonly fileName: string;
      readonly progress: Progress | null;
      readonly phases: PhaseLog;
    }
  | { readonly kind: "ready"; readonly fileName: string }
  | ({ readonly kind: "invalid"; readonly fileName: string } & Pick<
      Invalid,
      "error" | "diagnostic"
    >)
  | ({ readonly kind: "failed"; readonly fileName: string } & Pick<Failed, "code">);

type Invalid = Extract<ImportOutcome, { kind: "invalid" }>;
type Failed = Extract<ImportOutcome, { kind: "failed" }>;

export type RowsState =
  | { readonly kind: "none" }
  | { readonly kind: "loading" }
  | { readonly kind: "ready"; readonly rows: readonly EndpointRow[] }
  | { readonly kind: "failed" };

export type DetailState =
  | { readonly kind: "loading" }
  | { readonly kind: "ready"; readonly detail: EndpointDetail }
  | { readonly kind: "failed" };

/** A cached answer from the worker: asked, answered, or refused or lost. */
export type Loaded<T> =
  { readonly kind: "loading" } | ({ readonly kind: "ready" } & T) | { readonly kind: "failed" };
export type SchemasState = Loaded<{ readonly groups: readonly SchemaGroupView[] }>;
export type EvidenceState = Loaded<{ readonly evidence: EvidenceView }>;
export type StrataState = Loaded<{ readonly page: StrataPage }>;

export interface StoreState {
  /** Increments on every import and close; replies from an older session are dropped. */
  readonly session: number;
  readonly import: ImportState;
  readonly summary: SessionView | null;
  readonly rows: RowsState;
  readonly filters: Filters;
  /** The worker's search over every original path for the current text (ADR-0043); null when
   *  no row stops at the cap or the text has no words. */
  readonly deepMatches: DeepMatches | null;
  readonly sort: SortOrder;
  readonly selectedId: string | null;
  /** Keyed by `detailKey(endpointId)`: session and endpoint id. */
  readonly details: ReadonlyMap<string, DetailState>;
  /** Body groups and schemas per endpoint (C9.6), keyed like details. */
  readonly schemas: ReadonlyMap<string, SchemasState>;
  /** One entry's redacted request and response (C9.6), keyed by `evidenceKey(entryId)`. */
  readonly evidence: ReadonlyMap<string, EvidenceState>;
  /** Pages of an endpoint's strata (C9.7a), keyed by `strataKey(endpointId, offset)`. */
  readonly strata: ReadonlyMap<string, StrataState>;
  /** Values revealed this session, as the worker counts them (C9.7b); never a value. */
  readonly revealCount: number;
}

export interface SessionStore {
  getState: () => StoreState;
  subscribe: (listener: () => void) => () => void;
  /** The filtered and sorted rows of the current snapshot (memoized). */
  visibleRows(): readonly EndpointRow[];
  detailKey(endpointId: string): string;
  evidenceKey(entryId: number): string;
  /** Asks for an endpoint's body groups and schemas once per session. */
  loadSchemas(endpointId: string): void;
  /** Asks for one entry's redacted request and response once per session. */
  loadEvidence(entryId: number): void;
  strataKey(endpointId: string, offset: number): string;
  /** Asks for the page of an endpoint's strata that starts at `offset`, once per session. */
  loadStrata(endpointId: string, offset: number): void;
  /** Keeps the page holding find number `find` and gives its index in time order; null when
   *  the endpoint has no such entry or the session changed. */
  jumpToEntry(endpointId: string, find: number): Promise<number | null>;
  /** Records the worker's reveal count for `session`, if it is still the current one. */
  countReveal(session: number, count: number): void;
  importFile(file: File): Promise<void>;
  select(endpointId: string | null): void;
  setFilter(patch: Partial<Filters>): void;
  setSort(sort: SortOrder): void;
  closeSession(): void;
}

export interface StoreOptions {
  /** Schedules one progress update per frame (ADR-0008); tests pass a manual scheduler. */
  readonly frame?: (cb: () => void) => void;
  /** The clock for phase times; tests pass their own. */
  readonly now?: () => number;
}

const NO_ROWS: readonly EndpointRow[] = Object.freeze([]);

const cleared = (session: number): StoreState => ({
  session,
  import: { kind: "idle" },
  summary: null,
  rows: { kind: "none" },
  filters: DEFAULT_FILTERS,
  deepMatches: null,
  sort: DEFAULT_SORT,
  selectedId: null,
  details: new Map(),
  schemas: new Map(),
  evidence: new Map(),
  strata: new Map(),
  revealCount: 0,
});

export function createSessionStore(client: EngineClient, options: StoreOptions = {}): SessionStore {
  const frame = options.frame ?? ((cb: () => void) => requestAnimationFrame(() => cb()));
  const now = options.now ?? (() => performance.now());
  let state = cleared(0);
  const listeners = new Set<() => void>();
  let requestSeq = 0;
  const latestDetail = new Map<string, number>();
  let pendingProgress: { session: number; progress: Progress; phases: PhaseLog } | null = null;

  const set = (next: StoreState) => {
    state = next;
    for (const l of listeners) l();
  };
  const update = (patch: Partial<StoreState>) => set({ ...state, ...patch });
  const current = (session: number) => state.session === session;

  const rowsOf = (s: StoreState) => (s.rows.kind === "ready" ? s.rows.rows : NO_ROWS);
  const visible = memoLast(filterAndSort);
  const visibleRows = () => visible(rowsOf(state), state.filters, state.sort, state.deepMatches);
  const detailKey = (endpointId: string) => `${String(state.session)}:${endpointId}`;
  const evidenceKey = (entryId: number) => `${String(state.session)}:#${String(entryId)}`;
  const strataKey = (endpointId: string, offset: number) =>
    `${String(state.session)}:${endpointId}@${String(offset)}`;
  const putStrata = (key: string, value: StrataState) => {
    const next = new Map(state.strata);
    next.set(key, value);
    update({ strata: next });
  };

  /** ADR-0043: a row stops its search fields at `view.maxSearchPathsPerRow`; for those rows the
   *  worker searches every original path. One request at a time: text typed meanwhile is sent
   *  when the answer comes, latest text only. An answer counts only for the text it was asked
   *  for and the current session; anything but `matches` marks the search failed. */
  let deepInFlight: { session: number; queued: string | null } | null = null;
  function searchDeep(text: string) {
    if (searchWords(text).length === 0 || !rowsOf(state).some((r) => r.searchTruncated)) {
      if (state.deepMatches !== null) update({ deepMatches: null });
      return;
    }
    update({ deepMatches: { text, status: "pending" } });
    if (deepInFlight !== null && deepInFlight.session === state.session) {
      deepInFlight.queued = text;
      return;
    }
    const session = state.session;
    deepInFlight = { session, queued: null };
    void client.search(text).then((reply) => {
      const queued = deepInFlight?.session === session ? deepInFlight.queued : null;
      if (deepInFlight?.session === session) deepInFlight = null;
      if (!current(session)) return;
      if (state.filters.text === text)
        update({
          deepMatches:
            reply.type === "matches" && reply.text === text
              ? { text, status: "ready", ids: new Set(reply.endpointIds) }
              : { text, status: "failed" },
        });
      if (queued !== null && queued === state.filters.text && queued !== text) searchDeep(queued);
      keepSelectionVisible();
    });
  }

  /** Asks once per key and session; a reply is kept only if its session is still current and
   *  `accept` finds the right kind of answer for this target (anything else is "failed"). */
  function cached<T>(
    field: "schemas" | "evidence" | "strata",
    key: string,
    ask: () => Promise<ViewReply>,
    accept: (reply: ViewReply) => T | null,
  ) {
    const map = state[field] as ReadonlyMap<string, Loaded<T>>;
    const known = map.get(key);
    if (known !== undefined && known.kind !== "failed") return;
    const session = state.session;
    const put = (value: Loaded<T>) => {
      const next = new Map(state[field] as ReadonlyMap<string, Loaded<T>>);
      next.set(key, value);
      update({ [field]: next });
    };
    put({ kind: "loading" });
    void ask().then((reply) => {
      if (!current(session)) return;
      const ok = accept(reply);
      put(ok === null ? { kind: "failed" } : { kind: "ready", ...ok });
    });
  }

  const setDetail = (key: string, value: DetailState) => {
    const details = new Map(state.details);
    details.set(key, value);
    update({ details });
  };

  /** Starts a fresh session: forgets every reply, cache entry and pending progress. */
  const reset = (importState: ImportState) => {
    latestDetail.clear();
    pendingProgress = null;
    set({ ...cleared(state.session + 1), import: importState });
  };

  /** Every event updates the log (so a phase that starts and ends within a frame is kept);
   *  the screen gets the latest log once per frame. */
  const logPhase = (phases: PhaseLog, p: Progress): PhaseLog => {
    const at = now();
    const next: Partial<Record<Phase, PhaseRecord>> = { ...phases };
    const counts = {
      done: p.done,
      total: p.total,
      ...(p.diagnostics === undefined ? {} : { diagnostics: p.diagnostics }),
    };
    const known = next[p.phase];
    if (known === undefined) {
      for (const [name, r] of Object.entries(next) as [Phase, PhaseRecord][])
        if (r.endedAt === null) next[name] = { ...r, endedAt: at };
      next[p.phase] = { ...counts, startedAt: at, endedAt: null };
    } else {
      next[p.phase] = { ...known, ...counts };
    }
    return next;
  };

  const onProgress = (session: number) => (progress: Progress) => {
    if (!current(session)) return;
    const scheduled = pendingProgress !== null;
    const base =
      pendingProgress?.phases ?? (state.import.kind === "importing" ? state.import.phases : {});
    pendingProgress = { session, progress, phases: logPhase(base, progress) };
    if (scheduled) return;
    frame(() => {
      const p = pendingProgress;
      pendingProgress = null;
      if (p === null || !current(p.session) || state.import.kind !== "importing") return;
      update({ import: { ...state.import, progress: p.progress, phases: p.phases } });
    });
  };

  const loadRows = async (session: number) => {
    const reply = await client.list();
    if (!current(session)) return;
    update({
      rows: reply.type === "rows" ? { kind: "ready", rows: reply.rows } : { kind: "failed" },
    });
    if (state.filters.text !== "") searchDeep(state.filters.text);
  };

  const loadDetail = async (endpointId: string) => {
    const session = state.session;
    const key = detailKey(endpointId);
    const token = ++requestSeq;
    latestDetail.set(key, token);
    setDetail(key, { kind: "loading" });
    const reply = await client.detail(endpointId);
    if (!current(session) || latestDetail.get(key) !== token) return;
    const ok = reply.type === "detail" && reply.detail.row.id === endpointId;
    setDetail(key, ok ? { kind: "ready", detail: reply.detail } : { kind: "failed" });
  };

  /** Drops the selection when the current filters no longer list it. */
  /** Drops a selection the filters no longer list, except a capped row while the worker is
   *  still searching its paths for the current text (ADR-0043): its answer decides. */
  const keepSelectionVisible = () => {
    const id = state.selectedId;
    if (id === null || visibleRows().some((r) => r.id === id)) return;
    const pending = state.deepMatches?.status === "pending";
    if (pending && rowsOf(state).some((r) => r.id === id && r.searchTruncated)) return;
    update({ selectedId: null });
  };

  return {
    getState: () => state,
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    visibleRows,
    detailKey,
    evidenceKey,
    loadSchemas(endpointId) {
      cached(
        "schemas",
        detailKey(endpointId),
        () => client.schemas(endpointId),
        (r) => (r.type === "schemas" && r.endpointId === endpointId ? { groups: r.groups } : null),
      );
    },
    loadEvidence(entryId) {
      cached(
        "evidence",
        evidenceKey(entryId),
        () => client.evidence(entryId),
        (r) =>
          r.type === "evidence" && Number(r.evidence.entryId) === entryId
            ? { evidence: r.evidence }
            : null,
      );
    },
    strataKey,
    loadStrata(endpointId, offset) {
      cached(
        "strata",
        strataKey(endpointId, offset),
        () => client.strata(endpointId, { offset }),
        (r) =>
          r.type === "strata" && r.page.endpointId === endpointId && r.page.offset === offset
            ? { page: r.page }
            : null,
      );
    },
    async jumpToEntry(endpointId, find) {
      const session = state.session;
      const reply = await client.strata(endpointId, { find });
      if (!current(session) || reply.type !== "strata") return null;
      const { page } = reply;
      if (page.endpointId !== endpointId || page.at === undefined) return null;
      putStrata(strataKey(endpointId, page.offset), { kind: "ready", page });
      return page.at;
    },
    countReveal(session, n) {
      if (current(session) && n > state.revealCount) update({ revealCount: n });
    },
    async importFile(file) {
      const fileName = file.name;
      reset({ kind: "importing", fileName, progress: null, phases: {} });
      const session = state.session;
      const outcome = await client.importFile(file, onProgress(session));
      if (!current(session) || outcome.kind === "superseded") return;
      if (outcome.kind === "ready") {
        update({
          import: { kind: "ready", fileName },
          summary: outcome.summary,
          rows: { kind: "loading" },
        });
        await loadRows(session);
      } else if (outcome.kind === "invalid") {
        const { error, diagnostic } = outcome;
        update({ import: { kind: "invalid", fileName, error, diagnostic } });
      } else {
        update({ import: { kind: "failed", fileName, code: outcome.code } });
      }
    },
    select(endpointId) {
      if (endpointId === null) {
        update({ selectedId: null });
        return;
      }
      if (!rowsOf(state).some((r) => r.id === endpointId)) return;
      update({ selectedId: endpointId });
      const cached = state.details.get(detailKey(endpointId));
      if (cached === undefined || cached.kind === "failed") void loadDetail(endpointId);
    },
    setFilter(patch) {
      const before = state.filters.text;
      update({ filters: { ...state.filters, ...patch } });
      if (state.filters.text !== before) searchDeep(state.filters.text);
      keepSelectionVisible();
    },
    setSort(sort) {
      update({ sort });
    },
    closeSession() {
      client.dispose();
      reset({ kind: "idle" });
    },
  };
}
