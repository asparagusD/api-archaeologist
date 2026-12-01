// One HAR entry after tolerant normalization (DATA_MODEL "NormalizedEntry", ADR-0004). Types only.
// Optional means "absent in the HAR" (or ignored as the wrong type, with a diagnostic), never an
// empty default, so absence stays visible (F1). Later stages derive from these fields: the origin
// and path from `url` (C4.1), body kinds and the text table (C3.4, C6.1). Raw capture values:
// these records live only inside the worker and never cross to the UI (I2).
import type { EntryId } from "./ids.ts";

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

/** A `postData.params` item; file parts carry a file name and no value. */
export interface PostParam {
  readonly name: string;
  readonly value?: string;
  readonly fileName?: string;
  readonly contentType?: string;
}

export interface PostData {
  readonly mimeType?: string;
  readonly text?: string;
  readonly params?: readonly PostParam[];
}

export interface Content {
  /** Bytes; a HAR size of -1 is unknown and leaves this absent (A4). */
  readonly size?: number;
  readonly mimeType?: string;
  readonly text?: string;
  /** As observed, e.g. "base64". */
  readonly encoding?: string;
  /** True when `encoding` is base64 (any case), so `text` is not the body itself (A4). */
  readonly base64: boolean;
}

export interface EntryMeta {
  readonly startedDateTime?: string;
  /** Total milliseconds; negative in the HAR means unknown and leaves this absent. */
  readonly time?: number;
  readonly serverIPAddress?: string;
  readonly pageref?: string;
  /** Chrome's `_resourceType`, used only to classify traffic (A3, A4). */
  readonly resourceType?: string;
  /** Chrome's `_webSocketMessages` was present; the messages themselves are not kept (SPEC §10). */
  readonly webSocketMessages: boolean;
}

export interface NormalizedRequest {
  /** As observed and compared exactly, so "get" and "GET" stay apart (RFC 9110 §9.1). */
  readonly method: string;
  /** The raw string from the HAR; it parsed as an absolute URL. */
  readonly url: string;
  readonly httpVersion?: string;
  readonly headers: readonly Header[];
  /** Parsed from the URL, decoded and in order (A4): what the server received. */
  readonly query: readonly NameValue[];
  /** The HAR's own `queryString`, as observed; a disagreement with `query` is a diagnostic. */
  readonly queryString?: readonly NameValue[];
  readonly cookies: readonly NameValue[];
  readonly postData?: PostData;
  readonly headersSize?: number;
  readonly bodySize?: number;
}

export interface NormalizedResponse {
  /** Absent when the HAR status is not an integer from 100 to 599 (ADR-0004, status-out-of-range). */
  readonly status?: number;
  readonly statusText?: string;
  readonly httpVersion?: string;
  readonly headers: readonly Header[];
  readonly cookies: readonly NameValue[];
  readonly content?: Content;
  readonly redirectURL?: string;
  readonly headersSize?: number;
  readonly bodySize?: number;
}

export interface NormalizedEntry {
  readonly id: EntryId;
  readonly meta: EntryMeta;
  readonly request: NormalizedRequest;
  /** Absent when no response was observed or the status was 0 (F1). */
  readonly response?: NormalizedResponse;
}
