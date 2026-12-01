// One HAR entry after tolerant normalization (DATA_MODEL "NormalizedEntry", ADR-0004). Types only.
// Optional means "absent in the HAR", never an empty default, so absence stays visible (F1).
// Raw capture values: these records live only inside the worker and never cross to the UI (I2).
import type { EntryId, TextRef } from "./ids.ts";

/** `lname` is the ASCII lower-cased name used for comparison (F1); `name` keeps the observed spelling. */
export interface Header {
  readonly name: string;
  readonly lname: string;
  readonly value: string;
}

export interface NameValue {
  readonly name: string;
  readonly value: string;
}

/** scheme + host + port with the default port made explicit (A1). */
export interface Origin {
  readonly scheme: "http" | "https";
  readonly host: string;
  readonly port: number;
}

export type BodyKind =
  | "json"
  | "malformed-json"
  | "text"
  | "binary"
  | "not-captured"
  | "too-large"
  | "too-deep"
  | "none";

export interface BodyRef {
  readonly kind: BodyKind;
  /** Essence, lower-cased, parameters dropped (A2). */
  readonly mediaType?: string;
  /** As observed, for display. */
  readonly declaredMimeType?: string;
  /** Bytes, when known; a HAR size of -1 is unknown and leaves this absent (A4). */
  readonly size?: number;
  /** Absent for binary bodies (F5). */
  readonly text?: TextRef;
  readonly decodedFromBase64?: boolean;
}

export interface EntryMeta {
  readonly startedDateTime?: string;
  readonly time?: number;
  readonly serverIPAddress?: string;
  readonly pageref?: string;
  /** Chrome's `_resourceType`, used only to classify traffic (A3, A4). */
  readonly resourceType?: string;
}

export interface NormalizedRequest {
  /** As observed and compared exactly, so "get" and "GET" stay apart. */
  readonly method: string;
  readonly url: string;
  readonly origin: Origin;
  /** As observed, still percent-encoded. */
  readonly path: string;
  /** Parsed from the URL, in order (A4). */
  readonly query: readonly NameValue[];
  readonly headers: readonly Header[];
  readonly cookies: readonly NameValue[];
  readonly httpVersion?: string;
  readonly headersSize?: number;
  readonly bodySize?: number;
  readonly body?: BodyRef;
  /** `postData.params`, or form-encoded text parsed (A4). */
  readonly form?: readonly NameValue[];
}

export interface NormalizedResponse {
  readonly status: number;
  readonly statusText: string;
  readonly headers: readonly Header[];
  readonly cookies: readonly NameValue[];
  readonly redirectURL?: string;
  readonly httpVersion?: string;
  readonly headersSize?: number;
  readonly bodySize?: number;
  readonly body?: BodyRef;
}

export interface NormalizedEntry {
  readonly id: EntryId;
  readonly meta: EntryMeta;
  readonly request: NormalizedRequest;
  /** Absent when no response was observed or the status was 0 (F1). */
  readonly response?: NormalizedResponse;
}
