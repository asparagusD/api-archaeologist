// The worker's session, kept free of the worker global so it runs in tests. One per worker, so
// one per capture (ADR-0001): it refuses files over the size limit unread, reads the File's text,
// analyses it (open, then group into endpoints) with progress, and answers view requests with
// Safe view-models only (I2). A reveal returns one original value and is counted for the session
// (A13). Responses are value-free otherwise; any thrown error becomes a `failed` code and its
// message is never forwarded (T6).
import { analyze } from "../engine/analyze";
import type { EndpointCandidate } from "../engine/endpoints/group";
import { originKey } from "../engine/endpoints/url";
import type { EvidenceStore } from "../engine/har/evidenceStore";
import { checkSize } from "../engine/har/readCapture";
import { fatal } from "../engine/model/diagnostic";
import { entryIdFromPosition, type EntryId } from "../engine/model/ids";
import { policy } from "../engine/policy";
import { exportBundle } from "../engine/export/bundle";
import type { SessionSummary } from "../engine/har/evidenceStore";
import { endpointSchemas } from "../engine/schema/endpointSchemas";
import {
  buildDetail,
  buildEvidence,
  buildRow,
  buildSessionView,
  searchFields,
} from "../engine/view/build";
import { matchesLower, searchWords } from "../shared/searchRule";
import { buildSchemaGroups } from "../engine/view/schemaView";
import { buildStrata, strataOrder } from "../engine/view/strata";
import type { SchemaGroupView } from "../engine/view/types";
import { ViewContext } from "../engine/view/safe";
import type { WorkerRequest, WorkerResponse } from "./protocol";
import { asRevealed, originalValue } from "./reveal";

interface Opened {
  readonly store: EvidenceStore;
  readonly summary: SessionSummary;
  /** The imported file's name, written into exports (passes safeToken there). */
  readonly sourceName: string;
  readonly endpoints: readonly EndpointCandidate[];
  readonly byId: ReadonlyMap<string, EndpointCandidate>;
  /** Each grouped entry's origin key, for per-origin REDACTED-n numbers. */
  readonly originOf: ReadonlyMap<EntryId, string>;
  readonly ctx: ViewContext;
  /** Schema views per endpoint, built on first request (the inference is deterministic). */
  readonly schemas: Map<string, readonly SchemaGroupView[]>;
  /** Each endpoint's find numbers in time order (C9.7a), sorted on first request. */
  readonly strata: Map<string, readonly EntryId[]>;
  /** Lower-cased search fields of endpoints with more original paths than a row carries
   *  (ADR-0043), built on the first search. */
  deepSearch: readonly { readonly id: string; readonly fields: readonly string[] }[] | null;
  revealCount: number;
}

export interface WorkerSession {
  /** The open capture's evidence, or null before an import succeeds. */
  readonly store: EvidenceStore | null;
  handle(request: WorkerRequest, post: (message: WorkerResponse) => void): Promise<void>;
  /** Settles when the request being handled has finished (tests). */
  idle(): Promise<void>;
}

type Post = (message: WorkerResponse) => void;

export function createWorkerSession(): WorkerSession {
  let opened: Opened | null = null;
  let current: Promise<void> = Promise.resolve();

  async function open(request: Extract<WorkerRequest, { type: "import" }>, post: Post) {
    const { sessionId, requestId, file } = request;
    const ids = { sessionId, requestId };
    opened = null;
    post({ ...ids, type: "progress", phase: "read", done: 0, total: file.size });
    if (checkSize(file.size, policy.limits) === "refuse") {
      const detail = { limit: policy.limits.fileRefuseBytes, actual: file.size };
      post({
        ...ids,
        type: "invalid",
        error: "too-large",
        diagnostic: fatal("file-too-large", detail),
      });
      return;
    }
    let text: string;
    try {
      text = await file.text();
    } catch {
      post({
        ...ids,
        type: "failed",
        diagnostic: { ...fatal("file-read-failed"), code: "file-read-failed" },
      });
      return;
    }
    post({ ...ids, type: "progress", phase: "read", done: file.size, total: file.size });
    const result = analyze(text, file.size, {
      onProgress: (p) => post({ ...ids, type: "progress", ...p }),
    });
    if (!result.ok) {
      post({ ...ids, type: "invalid", error: result.error, diagnostic: result.diagnostic });
      return;
    }
    const originOf = new Map<EntryId, string>();
    for (const c of result.endpoints)
      for (const id of c.entryIds) originOf.set(id, originKey(c.origin.value));
    const ctx = new ViewContext();
    opened = {
      store: result.store,
      summary: result.summary,
      sourceName: file.name,
      endpoints: result.endpoints,
      byId: new Map(result.endpoints.map((c) => [c.id as string, c])),
      originOf,
      ctx,
      schemas: new Map(),
      strata: new Map(),
      deepSearch: null,
      revealCount: 0,
    };
    post({
      ...ids,
      type: "ready",
      summary: buildSessionView(result.summary, result.endpoints, ctx),
    });
  }

  function answer(request: Exclude<WorkerRequest, { type: "import" }>, post: Post) {
    const ids = { sessionId: request.sessionId, requestId: request.requestId };
    const refuse = (reason: Extract<WorkerResponse, { type: "refused" }>["reason"]) =>
      post({ ...ids, type: "refused", reason });
    if (opened === null) return refuse("no-capture");
    const o = opened;
    switch (request.type) {
      case "list":
        return post({ ...ids, type: "rows", rows: o.endpoints.map((c) => buildRow(c, o.ctx)) });
      case "search": {
        // Only endpoints whose row stops at the cap need it; a row with every path is matched
        // in the UI. Safe text only, the same rule as the list (engine/view/search).
        o.deepSearch ??= o.endpoints
          .filter((c) => c.originalPaths.size + 1 > policy.view.maxSearchPathsPerRow)
          .map((c) => ({ id: c.id, fields: searchFields(c, o.ctx).map((f) => f.toLowerCase()) }));
        const words = searchWords(request.text);
        const endpointIds =
          words.length === 0
            ? []
            : o.deepSearch.filter((d) => matchesLower(d.fields, words)).map((d) => d.id);
        return post({ ...ids, type: "matches", text: request.text, endpointIds });
      }
      case "detail": {
        const c = o.byId.get(request.endpointId);
        if (c === undefined) return refuse("unknown-endpoint");
        return post({ ...ids, type: "detail", detail: buildDetail(c, o.store, o.ctx) });
      }
      case "schemas": {
        const c = o.byId.get(request.endpointId);
        if (c === undefined) return refuse("unknown-endpoint");
        let groups = o.schemas.get(request.endpointId);
        if (groups === undefined) {
          groups = buildSchemaGroups(endpointSchemas(c, o.store), o.ctx);
          o.schemas.set(request.endpointId, groups);
        }
        return post({ ...ids, type: "schemas", endpointId: request.endpointId, groups });
      }
      case "strata": {
        const c = o.byId.get(request.endpointId);
        if (c === undefined) return refuse("unknown-endpoint");
        let order = o.strata.get(request.endpointId);
        if (order === undefined) {
          order = strataOrder(c, o.store);
          o.strata.set(request.endpointId, order);
        }
        const from = "find" in request ? { find: request.find } : request.offset;
        const page = buildStrata(c, order, o.store, o.ctx, from);
        if (page === null) return refuse("unknown-entry");
        return post({ ...ids, type: "strata", page });
      }
      case "evidence": {
        const e = o.store.entry(entryIdFromPosition(request.entryId - 1));
        if (e === undefined) return refuse("unknown-entry");
        const origin = o.originOf.get(e.id) ?? "";
        return post({ ...ids, type: "evidence", evidence: buildEvidence(e, origin, o.ctx) });
      }
      case "export": {
        const input = {
          store: o.store,
          summary: o.summary,
          endpoints: o.endpoints,
          sourceName: o.sourceName,
        };
        return post({ ...ids, type: "exported", bundle: exportBundle(input, request.options) });
      }
      case "reveal": {
        const e = o.store.entry(entryIdFromPosition(request.entryId - 1));
        if (e === undefined) return refuse("unknown-entry");
        const value = originalValue(e, request.field);
        if (value === undefined) return refuse("unknown-field");
        o.revealCount++;
        return post({
          ...ids,
          type: "revealed",
          entryId: request.entryId,
          field: request.field,
          value: asRevealed(value),
          revealCount: o.revealCount,
        });
      }
    }
  }

  async function handle(request: WorkerRequest, post: Post) {
    const ids = { sessionId: request.sessionId, requestId: request.requestId };
    try {
      if (request.type === "import") await open(request, post);
      else answer(request, post);
    } catch {
      post({
        ...ids,
        type: "failed",
        diagnostic: { ...fatal("internal-error"), code: "internal-error" },
      });
    }
  }

  return {
    get store() {
      return opened?.store ?? null;
    },
    handle(request, post) {
      current = handle(request, post);
      return current;
    },
    idle: () => current,
  };
}
