// View-model types: what the worker sends the UI (DATA_MODEL "Safe data", I2). Every
// capture-derived string is SafeText; everything else is a number, a fixed code or a find number.
// The single UI and state contract (ADR-0017, tools/repo_graph/rules.json): new UI-facing types
// go here. The diagnostic, summary and phase types are value-free re-exports.
import type { SessionSummary } from "../har/evidenceStore.ts";
import type { EvidenceLevel } from "../model/claim.ts";
import type { EntryId } from "../model/ids.ts";
import type { BodyState, SafeText } from "./safe.ts";

export type { EvidenceLevel } from "../model/claim.ts";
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
}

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
