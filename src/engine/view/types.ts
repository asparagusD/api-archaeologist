// View-model types: what the worker sends the UI (DATA_MODEL "Safe data", I2). Every
// capture-derived string is SafeText; everything else is a number, a fixed code or a find number.
// The single UI and state contract (ADR-0017, tools/repo_graph/rules.json): new UI-facing types
// go here. The diagnostic, summary and phase types are value-free re-exports.
import type { SessionSummary } from "../har/evidenceStore.ts";
import type { EvidenceLevel } from "../model/claim.ts";
import type { Diagnostic } from "../model/diagnostic.ts";
import type { EntryId } from "../model/ids.ts";
import type { BodyState, SafeText } from "./safe.ts";

export type { EvidenceLevel } from "../model/claim.ts";
export type { TrafficClass } from "../policy.ts";
export type { EntryId, EndpointId } from "../model/ids.ts";
export type { BodyState, RevealedValue, SafeText } from "./safe.ts";
export type { DiagnosticGroup, SessionSummary } from "../har/evidenceStore.ts";
export type { IngestPhase } from "../har/openCapture.ts";
export type { ReadErrorKind } from "../har/readCapture.ts";
export type {
  Detail,
  Diagnostic,
  DiagnosticCode,
  HarField,
  Severity,
} from "../model/diagnostic.ts";

/** The value-free session summary plus endpoint counts and the observed origins. */
export interface SessionView extends SessionSummary {
  readonly endpoints: number;
  /** Endpoints hidden by default (A3), never deleted. */
  readonly hidden: number;
  readonly origins: readonly SafeText[];
}

/** One value a reveal may return: an indexed item of one entry's list (A13, C5.5). */
export type FieldLocation =
  | "request.header"
  | "response.header"
  | "request.cookie"
  | "response.cookie"
  | "request.query"
  | "request.form";
export interface FieldRef {
  readonly location: FieldLocation;
  readonly index: number;
}

/** A claim's evidence: the derived level, its rule and support, and its find numbers (capped). */
export interface ClaimView {
  readonly level: EvidenceLevel;
  readonly kind: "observed" | "inferred";
  readonly rule?: string;
  readonly support: number;
  readonly outOf: number;
  readonly limits: readonly string[];
  readonly entryIds: readonly EntryId[];
  readonly entryCount: number;
}

export interface EndpointRow {
  readonly id: string;
  readonly method: SafeText;
  readonly template: SafeText;
  readonly origin: SafeText;
  readonly requestCount: number;
  readonly statuses: readonly number[];
  readonly normalized: boolean;
  readonly templateLevel: EvidenceLevel;
  readonly trafficClass: string;
  readonly hidden: boolean;
  readonly searchText: readonly SafeText[];
  readonly searchTruncated: boolean;
  /** Indexes of literal template segments that may be dynamic (N3, N4 without sibling
   *  evidence): kept literal, marked uncertain. */
  readonly dynamicSegments: readonly number[];
}

/** One segment of an endpoint's template (C9.4): literal text, or a parameter with the rules
 *  that made it and how many distinct values were observed in its place. */
export type TemplateSegmentView =
  | { readonly kind: "literal"; readonly text: SafeText; readonly possiblyDynamic?: "N3" | "N4" }
  | {
      readonly kind: "param";
      readonly name: SafeText;
      readonly rules: readonly ("N1" | "N2" | "N3" | "N4")[];
      readonly distinct: number;
    };

export interface ValueView {
  readonly text: SafeText;
  readonly count: number;
  readonly redacted: boolean;
  /** Where to reveal it: the first entry it was seen in, when it is a revealable field. */
  readonly reveal?: { readonly entryId: EntryId; readonly field: FieldRef };
}

export interface ParameterView {
  readonly location: "path" | "query" | "header";
  readonly name: SafeText;
  readonly nameClaim: ClaimView;
  readonly values: readonly ValueView[];
  readonly moreValues: number;
  readonly type: string;
  readonly typeClaim: ClaimView;
  readonly seenIn: number;
  readonly of: number;
  readonly group?: "standard" | "application";
}

export interface EndpointDetail {
  readonly row: EndpointRow;
  readonly originalUrls: readonly SafeText[];
  readonly originalCount: number;
  readonly parameters: readonly ParameterView[];
  /** Response header names with values and presence (C9.5); no A21 group. */
  readonly responseHeaders: readonly ParameterView[];
  readonly cookieNames: readonly {
    readonly name: SafeText;
    readonly seenIn: number;
    readonly of: number;
  }[];
  readonly auth: {
    readonly authorizationSeen: number;
    readonly cookieSeen: number;
    readonly of: number;
  };
  /** C9.4 Overview: the template's claim and its segments (empty if they cannot be aligned). */
  readonly templateClaim: ClaimView;
  readonly segments: readonly TemplateSegmentView[];
  /** Original paths (redacted like any path), with counts and first find numbers. */
  readonly originalPaths: readonly {
    readonly path: SafeText;
    readonly count: number;
    readonly entryIds: readonly EntryId[];
  }[];
  readonly originalPathCount: number;
  readonly statusCounts: readonly { readonly status: number; readonly count: number }[];
  readonly noResponse: number;
  readonly unknownStatus: number;
  /** Entries whose request or response body text was captured, of all entries. */
  readonly bodies: { readonly request: number; readonly response: number; readonly of: number };
  /** HAR `time` in milliseconds over the entries that have one; absent when none has. */
  readonly durations?: {
    readonly count: number;
    readonly min: number;
    readonly median: number;
    readonly max: number;
  };
  /** The traffic class (A3), its claim and the fixed words of the rule that chose it. */
  readonly traffic: { readonly claim: ClaimView; readonly explanation: string };
}

export interface FieldView {
  readonly name: SafeText;
  readonly value: SafeText;
  readonly redacted: boolean;
  readonly field?: FieldRef;
}

export interface BodyView {
  readonly mediaType?: SafeText;
  readonly state: BodyState;
  readonly text?: SafeText;
}

/** One entry's request and response, redacted (C5.5 brief: "EvidenceView"). */
export interface EvidenceView {
  readonly entryId: EntryId;
  readonly request: {
    readonly method: SafeText;
    readonly url: SafeText;
    readonly headers: readonly FieldView[];
    readonly query: readonly FieldView[];
    readonly cookies: readonly FieldView[];
    readonly body: BodyView;
  };
  readonly response?: {
    readonly status?: number;
    readonly statusText?: SafeText;
    readonly headers: readonly FieldView[];
    readonly cookies: readonly FieldView[];
    readonly body: BodyView;
  };
}

/** One captured request in the Evidence strata (C9.7a): observed facts only. `date` and `clock`
 *  are read from startedDateTime as written (digits only); absent when it is not a readable time. */
export interface StratumView {
  readonly entryId: EntryId;
  readonly date?: string;
  readonly clock?: string;
  readonly status?: number;
  /** HAR `time` in milliseconds, when recorded. */
  readonly durationMs?: number;
  /** Path and query, redacted; the origin is the endpoint's. */
  readonly path: SafeText;
}

/** One page of an endpoint's strata (at most view.maxEntryIdsPerView rows) and its diagnostics. */
export interface StrataPage {
  readonly endpointId: string;
  readonly total: number;
  readonly offset: number;
  readonly rows: readonly StratumView[];
  /** Index in time order of the find number asked for, when the request named one. */
  readonly at?: number;
  /** Diagnostics naming this endpoint's entries (first view.maxEntryIdsPerView) and their count. */
  readonly diagnostics: readonly Diagnostic[];
  readonly diagnosticCount: number;
}

/** One node of a schema tree, flattened in pre-order (C6.4); no captured values, names are Safe. */
export interface SchemaNodeView {
  readonly depth: number;
  readonly role: "root" | "property" | "items" | "branch";
  /** Property name; present only for `property` nodes. */
  readonly name?: SafeText;
  /** `any` is the unconstrained `{}`; `oneOf` has its branches as children. */
  readonly type:
    "any" | "oneOf" | "null" | "boolean" | "integer" | "number" | "string" | "object" | "array";
  /** Properties: objects that had it, of all objects at the parent ("present in k of n"). */
  readonly presence?: { readonly present: number; readonly of: number };
  readonly required?: boolean;
  /** Present in every object but from too few bodies to call it required (A5). */
  readonly requiredWithheld?: boolean;
  readonly requiredClaim?: ClaimView;
  readonly withheld?: number;
  readonly notes: readonly string[];
  readonly claim: ClaimView;
}

/** One request or response body group of an endpoint (A2) and its schema, if inferred. */
export interface SchemaGroupView {
  readonly direction: "request" | "response";
  readonly status?: number;
  readonly mediaType?: SafeText;
  readonly state: "inferred" | "unavailable";
  readonly note?: string;
  readonly bodies: number;
  /** The group's bodies by find number (evidence-integrity rule 2), capped at view.maxEntryIdsPerView. */
  readonly entryIds: readonly EntryId[];
  readonly entryCount: number;
  readonly kinds: readonly { readonly kind: string; readonly count: number }[];
  readonly sampled?: {
    readonly observed: number;
    readonly chosen: number;
    readonly parsed: number;
  };
  readonly nodes: readonly SchemaNodeView[];
  /** Nodes beyond view.maxSchemaNodes, not sent. */
  readonly omittedNodes: number;
}
