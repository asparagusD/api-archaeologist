// The engine's thresholds in one versioned, frozen object (evidence-integrity rule 4; DATA_MODEL
// "Policy"). Code reads these values and never hard-codes them. This is the ingest part of the
// table, the ingest reporting rows and the traffic classes (C4.2); C4–C6 add normalize, schema,
// params, redact, the other classify rows, view and reveal.
// Sizes are decimal: 1 MB = 1,000,000 bytes, as SPEC §5.4's 500 MB is read.

import type { TrafficRule } from "./model/claim.ts";

export type TrafficClass =
  "api" | "static-asset" | "preflight" | "no-response" | "unsupported" | "other";

export interface Policy {
  /** Written into every export so a reader knows which rules produced it. */
  readonly version: string;
  readonly limits: {
    readonly fileRefuseBytes: number;
    readonly supportedFileBytes: number;
    readonly maxHarDepth: number;
    readonly maxBodyBytes: number;
    readonly maxBodyJsonDepth: number;
  };
  readonly ingest: {
    readonly normalizeProgressStep: number;
    readonly findNumbersPerGroup: number;
  };
  readonly classify: ClassifyPolicy;
  readonly view: {
    readonly hiddenTrafficClasses: readonly TrafficClass[];
  };
}

/** Traffic classes (A3, refined in C4.2). Media types are compared as lower-case essences. */
export interface ClassifyPolicy {
  /** First matching rule wins; `A3-default` (other) applies when none matches. */
  readonly ruleOrder: readonly Exclude<TrafficRule, "A3-default">[];
  readonly apiResourceTypes: readonly string[];
  readonly jsonMediaTypes: readonly string[];
  readonly jsonMediaSuffixes: readonly string[];
  readonly staticResourceTypes: readonly string[];
  readonly staticMediaPrefixes: readonly string[];
  /** Lower case, without the dot; matched against the last path segment. */
  readonly staticExtensions: readonly string[];
  /** Lower case; matched against the last non-empty path segment. */
  readonly graphqlPathSegments: readonly string[];
  readonly graphqlMediaTypes: readonly string[];
}

const list = <T>(items: T[]): readonly T[] => Object.freeze(items);

export const policy: Policy = Object.freeze({
  version: "0.4.0",
  limits: Object.freeze({
    /** ADR-0003 (SPEC §5.4): larger files are refused unread, naming the limit. */
    fileRefuseBytes: 500_000_000,
    /**
     * ADR-0003 (A17): above this the import warns it may run out of memory and asks to continue
     * (`file-above-supported`). A placeholder until the C3 benchmark measures it.
     */
    supportedFileBytes: 100_000_000,
    /** ADR-0003: string-aware nesting pre-scan of the whole file; the root counts as level 1. */
    maxHarDepth: 64,
    /** ADR-0003 (SPEC §5.4): larger bodies are not parsed or displayed (`too-large`). */
    maxBodyBytes: 10_000_000,
    /** ADR-0003 (SPEC §5.4): deeper bodies are not parsed (`too-deep`). */
    maxBodyJsonDepth: 64,
  }),
  ingest: Object.freeze({
    /**
     * C3.4, no ADR (message rate only, no claim depends on it): normalize progress is posted
     * every this many entries and at the last one, so a 150,000-entry capture posts ~150 events.
     */
    normalizeProgressStep: 1_000,
    /**
     * C3.4, no ADR (display only; counts stay exact): find numbers kept per diagnostic group in
     * the session summary, the first ones in file order.
     */
    findNumbersPerGroup: 5,
  }),
  classify: Object.freeze({
    /**
     * A3 (C4.2, no ADR: a label, reversible here). Unsupported, preflight and no-response come
     * first; every API signal comes before every static one, so an API call is never hidden.
     */
    ruleOrder: list([
      "A3-websocket",
      "A3-preflight",
      "A3-graphql",
      "A3-no-response",
      "A3-resource-api",
      "A3-json-response",
      "A3-json-request",
      "A3-resource-static",
      "A3-static-media",
      "A3-static-extension",
    ] as const),
    /** Chrome `_resourceType` values of script-issued requests. */
    apiResourceTypes: list(["xhr", "fetch"]),
    jsonMediaTypes: list(["application/json", "text/json"]),
    /** RFC 6839 structured syntax suffix, e.g. `application/problem+json`. */
    jsonMediaSuffixes: list(["+json"]),
    staticResourceTypes: list([
      "document",
      "stylesheet",
      "script",
      "image",
      "font",
      "media",
      "manifest",
      "texttrack",
    ]),
    staticMediaPrefixes: list([
      "image/",
      "font/",
      "audio/",
      "video/",
      "text/css",
      "text/javascript",
      "application/javascript",
    ]),
    staticExtensions: list([
      "js",
      "mjs",
      "css",
      "map",
      "png",
      "jpg",
      "jpeg",
      "gif",
      "svg",
      "webp",
      "avif",
      "ico",
      "woff",
      "woff2",
      "ttf",
      "otf",
      "eot",
      "mp3",
      "mp4",
      "webm",
      "wav",
      "ogg",
    ]),
    graphqlPathSegments: list(["graphql"]),
    graphqlMediaTypes: list(["application/graphql"]),
  }),
  view: Object.freeze({
    /** A3: hidden from the list by default behind a counted toggle; never deleted. */
    hiddenTrafficClasses: list<TrafficClass>(["static-asset", "preflight"]),
  }),
});
