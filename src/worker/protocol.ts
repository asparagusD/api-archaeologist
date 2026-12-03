// The typed message protocol between the UI's worker client and the engine worker (DATA_MODEL
// "Worker protocol", ADR-0001, ADR-0008). Every message carries a session id and a request id.
// Responses hold numbers, fixed codes, HAR field names and Safe view-model strings (templates,
// origins, redacted text; I2), plus the one value the user reveals (A13) and the export text
// the user asked for. The validators check every response exactly, rejecting unknown keys, so a
// bug that added a field to a message would be dropped by the client instead of displayed.
import { TRAFFIC_RULES } from "../engine/classify/trafficClass";
import type { IngestPhase } from "../engine/har/openCapture";
import type { ExportBundle, ExportOptions } from "../engine/export/bundle";
import type {
  EndpointDetail,
  EndpointRow,
  EvidenceView,
  FieldRef,
  RevealedValue,
  SchemaGroupView,
  SessionView,
  StrataPage,
} from "../engine/view/types";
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

export type WorkerRequest = Envelope &
  (
    | { type: "import"; file: File }
    | { type: "list" }
    /** ADR-0043: which endpoints match this search text over every original path. */
    | { type: "search"; text: string }
    | { type: "detail"; endpointId: string }
    | { type: "evidence"; entryId: number }
    | { type: "schemas"; endpointId: string }
    | ({ type: "strata"; endpointId: string } & ({ offset: number } | { find: number }))
    | { type: "reveal"; entryId: number; field: FieldRef }
    | { type: "export"; options: ExportOptions }
  );

export type RefusedReason = "no-capture" | "unknown-endpoint" | "unknown-entry" | "unknown-field";

export type Phase = "read" | IngestPhase;
export type FailedCode = "file-read-failed" | "internal-error";

/** Honest progress: `done` comes from the loop doing the work; `total` is null when unknown. */
export type Progress = { phase: Phase; done: number; total: number | null; diagnostics?: number };

export type WorkerResponse = Envelope &
  (
    | ({ type: "progress" } & Progress)
    | { type: "ready"; summary: SessionView }
    | { type: "invalid"; error: ReadErrorKind; diagnostic: Diagnostic }
    | { type: "failed"; diagnostic: Diagnostic & { code: FailedCode } }
    | { type: "rows"; rows: readonly EndpointRow[] }
    | { type: "matches"; text: string; endpointIds: readonly string[] }
    | { type: "detail"; detail: EndpointDetail }
    | { type: "evidence"; evidence: EvidenceView }
    | { type: "schemas"; endpointId: string; groups: readonly SchemaGroupView[] }
    | { type: "strata"; page: StrataPage }
    | {
        type: "revealed";
        entryId: number;
        field: FieldRef;
        value: RevealedValue;
        revealCount: number;
      }
    | { type: "exported"; bundle: ExportBundle }
    | { type: "refused"; reason: RefusedReason }
  );

const PHASES: readonly string[] = ["read", "parse", "normalize", "group"] satisfies Phase[];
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

function isSummary(v: unknown): v is SessionView {
  return (
    isFields(v) &&
    onlyKeys(v, ["entries", "kept", "skipped", "diagnostics", "endpoints", "hidden", "origins"]) &&
    isCount(v["entries"]) &&
    isCount(v["kept"]) &&
    isCount(v["skipped"]) &&
    Array.isArray(v["diagnostics"]) &&
    v["diagnostics"].every(isGroup) &&
    isCount(v["endpoints"]) &&
    isCount(v["hidden"]) &&
    check(v["origins"], { list: "string" })
  );
}

// ---- Exact shapes of the view replies: every key known, every leaf typed ----------------------

type Shape =
  | "string"
  | "count"
  | "ms"
  | "id"
  | "boolean"
  | { readonly oneOf: readonly string[] }
  | { readonly list: Shape }
  | { readonly obj: Readonly<Record<string, Shape>>; readonly optional?: readonly string[] }
  | { readonly match: RegExp }
  | { readonly test: (v: unknown) => boolean };

function check(v: unknown, shape: Shape): boolean {
  if (shape === "string") return typeof v === "string";
  if (shape === "count") return isCount(v);
  if (shape === "ms") return typeof v === "number" && Number.isFinite(v) && v >= 0;
  if (shape === "id") return isCount(v) && v > 0;
  if (shape === "boolean") return typeof v === "boolean";
  if ("oneOf" in shape) return typeof v === "string" && shape.oneOf.includes(v);
  if ("test" in shape) return shape.test(v);
  if ("match" in shape) return typeof v === "string" && shape.match.test(v);
  if ("list" in shape) return Array.isArray(v) && v.every((x) => check(x, shape.list));
  if (!isFields(v) || !onlyKeys(v, Object.keys(shape.obj))) return false;
  return Object.entries(shape.obj).every(([key, s]) =>
    v[key] === undefined ? (shape.optional ?? []).includes(key) : check(v[key], s),
  );
}

const LEVELS = [
  "Observed once",
  "Observed multiple times",
  "Inferred from multiple samples",
  "Uncertain",
];
const FIELD_LOCATIONS = [
  "request.header",
  "response.header",
  "request.cookie",
  "response.cookie",
  "request.query",
  "request.form",
] satisfies FieldRef["location"][];
const FIELD_REF: Shape = { obj: { location: { oneOf: FIELD_LOCATIONS }, index: "count" } };
const CLAIM: Shape = {
  obj: {
    level: { oneOf: LEVELS },
    kind: { oneOf: ["observed", "inferred"] },
    rule: "string",
    support: "count",
    outOf: "count",
    limits: { list: { oneOf: CODES } },
    entryIds: { list: "id" },
    entryCount: "count",
  },
  optional: ["rule"],
};
const ROW: Shape = {
  obj: {
    id: "string",
    method: "string",
    template: "string",
    origin: "string",
    requestCount: "count",
    statuses: { list: "count" },
    normalized: "boolean",
    templateLevel: { oneOf: LEVELS },
    trafficClass: {
      oneOf: ["api", "static-asset", "preflight", "no-response", "unsupported", "other"],
    },
    hidden: "boolean",
    searchText: { list: "string" },
    searchTruncated: "boolean",
    dynamicSegments: { list: "count" },
  },
};
const RULES_N = ["N1", "N2", "N3", "N4"];
const SEGMENT: Shape = {
  obj: {
    kind: { oneOf: ["literal", "param"] },
    text: "string",
    possiblyDynamic: { oneOf: ["N3", "N4"] },
    name: "string",
    rules: { list: { oneOf: RULES_N } },
    distinct: "count",
  },
  optional: ["text", "possiblyDynamic", "name", "rules", "distinct"],
};
/** Fixed words only (TRAFFIC_RULES), so the explanation can never carry capture text. */
const TRAFFIC_WORDS = Object.values(TRAFFIC_RULES).map((r) => r.explanation);
const VALUE: Shape = {
  obj: {
    text: "string",
    count: "count",
    redacted: "boolean",
    reveal: { obj: { entryId: "id", field: FIELD_REF } },
  },
  optional: ["reveal"],
};
const PARAMETER: Shape = {
  obj: {
    location: { oneOf: ["path", "query", "header"] },
    name: "string",
    nameClaim: CLAIM,
    values: { list: VALUE },
    moreValues: "count",
    type: { oneOf: ["integer", "number", "boolean", "string"] },
    typeClaim: CLAIM,
    seenIn: "count",
    of: "count",
    group: { oneOf: ["standard", "application"] },
  },
  optional: ["group"],
};
const DETAIL: Shape = {
  obj: {
    row: ROW,
    originalUrls: { list: "string" },
    originalCount: "count",
    parameters: { list: PARAMETER },
    responseHeaders: { list: PARAMETER },
    cookieNames: { list: { obj: { name: "string", seenIn: "count", of: "count" } } },
    auth: { obj: { authorizationSeen: "count", cookieSeen: "count", of: "count" } },
    templateClaim: CLAIM,
    segments: { list: SEGMENT },
    originalPaths: { list: { obj: { path: "string", count: "count", entryIds: { list: "id" } } } },
    originalPathCount: "count",
    statusCounts: { list: { obj: { status: "count", count: "count" } } },
    noResponse: "count",
    unknownStatus: "count",
    bodies: { obj: { request: "count", response: "count", of: "count" } },
    durations: { obj: { count: "count", min: "ms", median: "ms", max: "ms" } },
    traffic: { obj: { claim: CLAIM, explanation: { oneOf: TRAFFIC_WORDS } } },
  },
  optional: ["durations"],
};
const FIELDS: Shape = {
  list: {
    obj: { name: "string", value: "string", redacted: "boolean", field: FIELD_REF },
    optional: ["field"],
  },
};
const BODY: Shape = {
  obj: {
    mediaType: "string",
    state: { oneOf: ["shown", "binary", "too-large", "too-deep", "empty"] },
    text: "string",
  },
  optional: ["mediaType", "text"],
};
const EVIDENCE: Shape = {
  obj: {
    entryId: "id",
    request: {
      obj: {
        method: "string",
        url: "string",
        headers: FIELDS,
        query: FIELDS,
        cookies: FIELDS,
        body: BODY,
      },
    },
    response: {
      obj: { status: "count", statusText: "string", headers: FIELDS, cookies: FIELDS, body: BODY },
      optional: ["status", "statusText"],
    },
  },
  optional: ["response"],
};
const JSON_TYPES = ["null", "boolean", "integer", "number", "string", "object", "array"];
const SCHEMA_NODE: Shape = {
  obj: {
    depth: "count",
    role: { oneOf: ["root", "property", "items", "branch"] },
    name: "string",
    type: { oneOf: ["any", "oneOf", ...JSON_TYPES] },
    presence: { obj: { present: "count", of: "count" } },
    required: "boolean",
    requiredWithheld: "boolean",
    requiredClaim: CLAIM,
    withheld: "count",
    notes: {
      list: {
        oneOf: ["depth limit reached", "partial array", "properties truncated", "keys withheld"],
      },
    },
    claim: CLAIM,
  },
  optional: ["name", "presence", "required", "requiredWithheld", "requiredClaim", "withheld"],
};
const SCHEMA_GROUP: Shape = {
  obj: {
    direction: { oneOf: ["request", "response"] },
    status: "count",
    mediaType: "string",
    state: { oneOf: ["inferred", "unavailable"] },
    note: { oneOf: ["automatic schema inference unavailable", "no body could be parsed"] },
    bodies: "count",
    entryIds: { list: "id" },
    entryCount: "count",
    kinds: {
      list: {
        obj: {
          kind: {
            oneOf: ["json", "json-sniffed", "form", "text", "html", "binary", "empty", "too-large"],
          },
          count: "count",
        },
      },
    },
    sampled: { obj: { observed: "count", chosen: "count", parsed: "count" } },
    nodes: { list: SCHEMA_NODE },
    omittedNodes: "count",
  },
  optional: ["status", "mediaType", "note", "sampled"],
};
/** C9.7a: digits only, so no captured text fits in a stratum's clock or date. */
const STRATUM: Shape = {
  obj: {
    entryId: "id",
    date: { match: /^\d{4}-\d{2}-\d{2}$/ },
    clock: { match: /^\d{2}:\d{2}:\d{2}(\.\d{1,3})?$/ },
    status: "count",
    durationMs: "ms",
    path: "string",
  },
  optional: ["date", "clock", "status", "durationMs"],
};
const STRATA: Shape = {
  obj: {
    endpointId: "string",
    total: "count",
    offset: "count",
    rows: { list: STRATUM },
    at: "count",
    diagnostics: { list: { test: isDiagnostic } },
    diagnosticCount: "count",
  },
  optional: ["at"],
};
// ---- Export (C7.4): file text is ExportText from the encoders; everything else is fixed codes,
// counts and names in the portable file-name alphabet (THREAT_MODEL T8).
const EXPORT_FORMATS = ["openapi-json", "openapi-yaml", "markdown"];
const OMITTED = [
  "hidden-class",
  "unsupported-class",
  "no-response",
  "status-unknown",
  "unsupported-method",
  "path-key-collision",
];
const REDACT_LOCATIONS = [
  "request.header",
  "response.header",
  "request.cookie",
  "response.cookie",
  "request.body",
  "response.body",
  "query",
  "url",
  "form",
];
const FILE_NAME = /^(?!.*\.\.)[a-z0-9][a-z0-9.-]{0,98}[a-z0-9]$/;
const BUNDLE: Shape = {
  obj: {
    files: {
      list: {
        obj: {
          name: { match: FILE_NAME },
          mediaType: { oneOf: ["application/json", "application/yaml", "text/markdown"] },
          format: { oneOf: EXPORT_FORMATS },
          origin: "string",
          text: "string",
        },
      },
    },
    report: {
      obj: {
        endpoints: "count",
        origins: {
          list: {
            obj: {
              origin: "string",
              endpoints: "count",
              omitted: { list: { obj: { what: { oneOf: OMITTED }, count: "count" } } },
            },
          },
        },
        redacted: {
          list: {
            obj: {
              location: { oneOf: REDACT_LOCATIONS },
              rule: { match: /^[A-Za-z0-9:_-]{1,80}$/ },
              count: "count",
            },
          },
        },
        omitted: {
          list: { obj: { what: { oneOf: [...OMITTED, "observed-values"] }, count: "count" } },
        },
        sampled: {
          list: {
            obj: { endpointId: { match: /^ep-[1-9][0-9]*$/ }, used: "count", observed: "count" },
          },
        },
        options: {
          obj: {
            formats: { list: { oneOf: EXPORT_FORMATS } },
            includeObservedValues: "boolean",
            includeHidden: "boolean",
          },
        },
      },
    },
  },
};
const EXPORT_OPTIONS: Shape = {
  obj: {
    origins: { list: "string" },
    formats: { list: { oneOf: EXPORT_FORMATS } },
    includeObservedValues: "boolean",
    includeHidden: "boolean",
  },
  optional: ["origins", "includeObservedValues", "includeHidden"],
};

const REFUSED: readonly string[] = [
  "no-capture",
  "unknown-endpoint",
  "unknown-entry",
  "unknown-field",
] satisfies RefusedReason[];

export function isWorkerRequest(value: unknown): value is WorkerRequest {
  if (!isFields(value) || !hasEnvelope(value)) return false;
  const envelope = ["sessionId", "requestId", "type"];
  switch (value["type"]) {
    case "import":
      return value["file"] instanceof File;
    case "list":
      return onlyKeys(value, envelope);
    case "search":
      return onlyKeys(value, [...envelope, "text"]) && check(value["text"], "string");
    case "detail":
      return onlyKeys(value, [...envelope, "endpointId"]) && check(value["endpointId"], "string");
    case "evidence":
      return onlyKeys(value, [...envelope, "entryId"]) && check(value["entryId"], "id");
    case "schemas":
      return onlyKeys(value, [...envelope, "endpointId"]) && check(value["endpointId"], "string");
    case "strata":
      return (
        check(value["endpointId"], "string") &&
        ((onlyKeys(value, [...envelope, "endpointId", "offset"]) && isCount(value["offset"])) ||
          (onlyKeys(value, [...envelope, "endpointId", "find"]) && check(value["find"], "id")))
      );
    case "reveal":
      return (
        onlyKeys(value, [...envelope, "entryId", "field"]) &&
        check(value["entryId"], "id") &&
        isFields(value["field"]) &&
        onlyKeys(value["field"], ["location", "index"]) &&
        FIELD_LOCATIONS.includes(value["field"]["location"] as FieldRef["location"]) &&
        typeof value["field"]["index"] === "number"
      );
    case "export":
      return onlyKeys(value, [...envelope, "options"]) && check(value["options"], EXPORT_OPTIONS);
    default:
      return false;
  }
}

export function isWorkerResponse(value: unknown): value is WorkerResponse {
  if (!isFields(value) || !hasEnvelope(value)) return false;
  const envelope = ["sessionId", "requestId", "type"];
  switch (value["type"]) {
    case "progress":
      return (
        onlyKeys(value, [...envelope, "phase", "done", "total", "diagnostics"]) &&
        PHASES.includes(value["phase"] as string) &&
        (value["diagnostics"] === undefined ||
          (value["phase"] === "normalize" && isCount(value["diagnostics"]))) &&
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
    case "rows":
      return onlyKeys(value, [...envelope, "rows"]) && check(value["rows"], { list: ROW });
    case "matches":
      return (
        onlyKeys(value, [...envelope, "text", "endpointIds"]) &&
        check(value["text"], "string") &&
        check(value["endpointIds"], { list: "string" })
      );
    case "detail":
      return onlyKeys(value, [...envelope, "detail"]) && check(value["detail"], DETAIL);
    case "evidence":
      return onlyKeys(value, [...envelope, "evidence"]) && check(value["evidence"], EVIDENCE);
    case "schemas":
      return (
        onlyKeys(value, [...envelope, "endpointId", "groups"]) &&
        check(value["endpointId"], "string") &&
        check(value["groups"], { list: SCHEMA_GROUP })
      );
    case "strata":
      return onlyKeys(value, [...envelope, "page"]) && check(value["page"], STRATA);
    case "revealed":
      return (
        onlyKeys(value, [...envelope, "entryId", "field", "value", "revealCount"]) &&
        check(value["entryId"], "id") &&
        check(value["field"], FIELD_REF) &&
        typeof value["value"] === "string" &&
        isCount(value["revealCount"])
      );
    case "exported":
      return onlyKeys(value, [...envelope, "bundle"]) && check(value["bundle"], BUNDLE);
    case "refused":
      return (
        onlyKeys(value, [...envelope, "reason"]) && REFUSED.includes(value["reason"] as string)
      );
    default:
      return false;
  }
}
