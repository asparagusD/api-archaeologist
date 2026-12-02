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
  readonly normalize: NormalizePolicy;
  readonly bodies: BodiesPolicy;
  readonly schema: {
    /** ADR-0006 (SPEC F6): values deeper are counted, not examined, and emitted as `{}`. */
    readonly maxDepth: number;
    /** ADR-0006 (SPEC F6): elements examined per array; longer arrays are partial. */
    readonly maxArrayElements: number;
    /** ADR-0006 (A18): property names kept per object, the first by code unit; more = truncated. */
    readonly maxProperties: number;
    /** ADR-0006 (A5 as changed): distinct bodies needed before `required` is emitted. */
    readonly minSamplesForRequired: number;
    /** ADR-0006, ADR-0019 (SPEC F6): bodies used per group, one per find-number window. */
    readonly maxSamples: number;
  };
  readonly params: {
    /** ADR-0015: observations needed before a type narrower than string is inferred. */
    readonly minSamplesForType: number;
    /** A18: distinct values kept per parameter; the rest are counted. */
    readonly maxDistinctValues: number;
  };
  readonly redact: {
    /** ADR-0007 (SPEC §5.2): header values redacted by their whole name, ASCII lower case. */
    readonly headerNames: readonly string[];
    /** ADR-0007 word-match terms, normalized: lower case, separators removed. */
    readonly nameTerms: readonly string[];
    /** ADR-0007: longer names are redacted without splitting. */
    readonly maxNameLength: number;
    /** ADR-0007: every request and response cookie value is redacted. */
    readonly allCookies: boolean;
    /** ADR-0009 opaque base64url path segments: length bounds; upper, lower and a digit required. */
    readonly opaqueBase64urlMinLength: number;
    readonly opaqueBase64urlMaxLength: number;
    /** ADR-0014: trailing `=` (or `%3D` as captured) allowed after the base64url body. */
    readonly opaqueMaxPadding: number;
    /** ADR-0014: a file name's stem is tested too; the extension stays visible. */
    readonly opaqueTestFileStem: boolean;
    /** ADR-0007 JWT value pattern, run on every path segment (A20). */
    readonly jwt: string;
    /** ADR-0007: `Bearer ` and a credential, anchored and bounded. */
    readonly bearer: string;
    /** ADR-0016: `Basic ` and base64, anchored and bounded. */
    readonly basic: string;
    /** ADR-0016: well-known vendor key prefixes (case-sensitive) and the tail length bounds. */
    readonly keyPrefixes: readonly string[];
    readonly keyPrefixMinTail: number;
    readonly keyPrefixMaxTail: number;
    /** ADR-0016: whole-value hex runs in these bounds are hidden (identifiers are shorter). */
    readonly valueHexMinLength: number;
    readonly valueHexMaxLength: number;
    /** SPEC §5.2: the fixed text that replaces a redacted value. */
    readonly placeholder: string;
    /** ADR-0009 (A20): lower-case header names whose values are redacted as URLs. */
    readonly urlHeaders: readonly string[];
  };
  readonly classify: ClassifyPolicy;
  readonly view: {
    readonly hiddenTrafficClasses: readonly TrafficClass[];
    /** ADR-0008: distinct original paths carried per row for UI search. */
    readonly maxSearchPathsPerRow: number;
    /** ADR-0008: original URLs per detail page. */
    readonly maxOriginalsPerPage: number;
    /** ADR-0008: find numbers per ClaimView; `entryCount` gives the total. */
    readonly maxEntryIdsPerView: number;
    /** C6.4: schema tree nodes per body group in the schema view; the rest are counted. */
    readonly maxSchemaNodes: number;
    /** C9.4: find numbers listed per original path in the Overview; the count stays exact. */
    readonly findNumbersPerOriginal: number;
  };
  readonly export: {
    /** C7.1: find numbers listed per claim in an export; the omitted rest is counted. */
    readonly findNumbersPerClaim: number;
    /** SPEC F8: `info.version`, a placeholder that names no version of the API. */
    readonly placeholderVersion: string;
    /** C7.3 (A7): original paths listed per endpoint in Markdown; the rest are counted. */
    readonly maxOriginalPathsListed: number;
    /** C7.3 (A7): observed values shown per parameter when the option is on; the rest counted. */
    readonly maxValuesPerParameter: number;
    /** C7.3 (A7): characters kept of one observed value; longer values are marked truncated. */
    readonly maxValueChars: number;
    /** C7.3 (A7): characters kept of one example body; longer bodies are marked truncated. */
    readonly maxExampleBodyChars: number;
    /** C7.4 (T8): longest export file name, suffix and collision counter included. */
    readonly maxFileNameChars: number;
  };
  /** SPEC §5.3, A13: the deliberate, transient reveal of one withheld value. */
  readonly reveal: {
    /** ADR-0023: how long a pointer holds a redacted value before it is requested. */
    readonly holdMs: number;
    /** ADR-0008, MOTION.md: seconds a revealed value stays shown, paused while hovered or focused. */
    readonly autoHideSeconds: number;
  };
}

/** Path segment rules (SPEC Feature 2, ADR-0005, A11, A19). Patterns are anchored and linear. */
export interface NormalizePolicy {
  /** N1, applied to one sample. */
  readonly n1Uuid: string;
  /** N2: an all-digit segment at least this long, applied to one sample. */
  readonly n2MinDigits: number;
  /** N3: distinct final all-digit values needed, compared after N1, N2 and N4. */
  readonly n3MinDistinct: number;
  /** N4 ULID shape (upper case only); needs sibling evidence. */
  readonly n4Ulid: string;
  /** N4 hex shape `^[0-9a-fA-F]{min,max}$`; needs sibling evidence. */
  readonly n4HexMinLength: number;
  readonly n4HexMaxLength: number;
  readonly n4MinDistinct: number;
  /** Never a parameter (C4.3): `v1`, `v1.2`, `v1.2.3` within these bounds. */
  readonly versionMaxParts: number;
  readonly versionPartMaxDigits: number;
  /** Never a parameter (C4.3): a file name whose extension has a letter and at most this many letters and digits. */
  readonly extensionMaxLength: number;
}

/** Body kinds (SPEC F5, C6.1). Lower-case media type essences; JSON uses `classify.json*`. */
export interface BodiesPolicy {
  readonly binaryMediaPrefixes: readonly string[];
  readonly binaryMediaTypes: readonly string[];
  readonly htmlMediaTypes: readonly string[];
  readonly formMediaTypes: readonly string[];
  /** Decoded from base64 as strict UTF-8 (A4); JSON-family types are textual too. */
  readonly textMediaPrefixes: readonly string[];
  readonly textMediaTypes: readonly string[];
  readonly textMediaSuffixes: readonly string[];
  /** Declared types whose text is tried as JSON: an object or array is `json-sniffed` (inferred). */
  readonly sniffMediaTypes: readonly string[];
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
  /** A21: lower-case header names grouped as standard (set by the browser). */
  readonly browserManagedHeaders: readonly string[];
  /** A21: lower-case name prefixes grouped the same way. */
  readonly browserManagedHeaderPrefixes: readonly string[];
}

const list = <T>(items: T[]): readonly T[] => Object.freeze(items);

export const policy: Policy = Object.freeze({
  version: "0.20.0",
  limits: Object.freeze({
    /** ADR-0003 (SPEC §5.4): larger files are refused unread, naming the limit. */
    fileRefuseBytes: 500_000_000,
    /**
     * ADR-0003 (A17), ADR-0038: above this the file is still read, and the result carries the
     * `file-above-supported` warning that it may run out of memory; nothing asks to continue.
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
  normalize: Object.freeze({
    /** ADR-0005 N1 (SPEC F2); the length is checked before the pattern runs. */
    n1Uuid: "^[0-9A-Fa-f]{8}(-[0-9A-Fa-f]{4}){3}-[0-9A-Fa-f]{12}$",
    /** ADR-0005 N2 (SPEC F2). */
    n2MinDigits: 5,
    /** ADR-0005 N3 (SPEC F2, A11). */
    n3MinDistinct: 2,
    /** ADR-0005 N4 (A19); upper case only, lower case stays literal. */
    n4Ulid: "^[0-7][0-9A-HJKMNP-TV-Z]{25}$",
    /** ADR-0005 N4 (A19): 24 is the MongoDB ObjectId length; the maximum keeps the shape bounded. */
    n4HexMinLength: 24,
    n4HexMaxLength: 128,
    /** ADR-0005 N4: never merge on one sample (constraint 2). */
    n4MinDistinct: 2,
    /** C4.3, no ADR (a label; these segments are never placeholders under N1-N4 anyway). */
    versionMaxParts: 3,
    versionPartMaxDigits: 4,
    extensionMaxLength: 8,
  }),
  params: Object.freeze({
    /** ADR-0015 (A23): one observation cannot narrow a type (constraint 2). */
    minSamplesForType: 2,
    /** ADR-0006 (A18): bounds memory on hostile captures; counts stay exact. */
    maxDistinctValues: 100,
  }),
  redact: Object.freeze({
    /** ADR-0007 (SPEC §5.2); other headers are matched by the name terms (A14). */
    headerNames: list(["authorization", "proxy-authorization", "cookie", "set-cookie"]),
    /** ADR-0007: SPEC §5.2's eight names (normalized) and the ADR's additions. */
    nameTerms: list([
      "token",
      "accesstoken",
      "refreshtoken",
      "apikey",
      "password",
      "secret",
      "session",
      "clientsecret",
      "idtoken",
      "sessionid",
      "privatekey",
      "sid",
      "passwd",
      "pwd",
      "otp",
      "signature",
      "credentials",
      // ADR-0016: session cookie names also carried in URLs (`;jsessionid=`, `?PHPSESSID=`, T16)
      "jsessionid",
      "phpsessid",
    ]),
    /** ADR-0007: bounds splitter work on hostile keys. */
    maxNameLength: 256,
    /** ADR-0007: session cookies have arbitrary names (`PHPSESSID`). */
    allCookies: true,
    /** ADR-0009 (A20). The value patterns arrive with C5.4. */
    opaqueBase64urlMinLength: 32,
    opaqueBase64urlMaxLength: 512,
    /** ADR-0014 (C4.G): padded tokens seen in a real capture printed in clear. */
    opaqueMaxPadding: 2,
    opaqueTestFileStem: true,
    /** ADR-0007; anchored, bounded, no nested quantifiers. */
    jwt: "^eyJ[A-Za-z0-9_-]{4,4096}\\.[A-Za-z0-9_-]{4,8192}\\.[A-Za-z0-9_-]{0,8192}$",
    /** ADR-0007; anchored, bounded, no nested quantifiers. */
    bearer: "^[Bb][Ee][Aa][Rr][Ee][Rr] [!-~]{8,4096}$",
    /** ADR-0016; anchored, bounded; `=` is outside the quantified class. */
    basic: "^[Bb][Aa][Ss][Ii][Cc] [A-Za-z0-9+/]{4,4096}={0,2}$",
    /** ADR-0016: prefixes confirmed on the vendors' own pages (cited in the ADR); case-sensitive. */
    keyPrefixes: list([
      "sk_live_",
      "sk_test_",
      "rk_live_",
      "rk_test_",
      "ghp_",
      "gho_",
      "ghu_",
      "ghs_",
      "ghr_",
      "github_pat_",
      "glpat-",
      "xoxb-",
      "xoxp-",
      "AKIA",
      "ASIA",
      "npm_",
    ]),
    keyPrefixMinTail: 16,
    keyPrefixMaxTail: 512,
    /** ADR-0016: 32 = an MD5 or 128-bit key in hex; a 24-hex ObjectId stays visible. */
    valueHexMinLength: 32,
    valueHexMaxLength: 512,
    placeholder: "[REDACTED]",
    /** ADR-0009 (A20): `redact.urlFields` headers; other headers' URLs are found in their text. */
    urlHeaders: list(["referer", "location", "content-location", "origin"]),
  }),
  bodies: Object.freeze({
    /** SPEC F5: image, audio, video, font and octet-stream bodies are binary. */
    binaryMediaPrefixes: list(["image/", "audio/", "video/", "font/"]),
    binaryMediaTypes: list(["application/octet-stream"]),
    htmlMediaTypes: list(["text/html", "application/xhtml+xml"]),
    formMediaTypes: list(["application/x-www-form-urlencoded", "multipart/form-data"]),
    /** A4: these are decoded from base64; every other base64 body stays binary. */
    textMediaPrefixes: list(["text/"]),
    textMediaTypes: list([
      "application/x-www-form-urlencoded",
      "application/xml",
      "application/javascript",
      "application/xhtml+xml",
    ]),
    textMediaSuffixes: list(["+xml"]),
    /** C6.1, no ADR (a labelled inference; schema inference stays unavailable, SPEC F5). */
    sniffMediaTypes: list(["text/plain"]),
  }),
  schema: Object.freeze({
    maxDepth: 32,
    maxArrayElements: 1_000,
    maxProperties: 1_000,
    minSamplesForRequired: 2,
    maxSamples: 100,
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
    /** A21 (presentation only, reversible here): still reported and exported. */
    browserManagedHeaders: list([
      "accept-encoding",
      "accept-language",
      "user-agent",
      "connection",
      "host",
      "referer",
      "origin",
      "dnt",
      "priority",
      "cache-control",
      "pragma",
    ]),
    browserManagedHeaderPrefixes: list(["sec-"]),
  }),
  view: Object.freeze({
    /** A3: hidden from the list by default behind a counted toggle; never deleted. */
    hiddenTrafficClasses: list<TrafficClass>(["static-asset", "preflight"]),
    /** ADR-0008 (G0 review): keeps rows small with 150,000 originals. */
    maxSearchPathsPerRow: 50,
    /** ADR-0008: detail opens fast; every original stays reachable (constraint 6). */
    maxOriginalsPerPage: 500,
    /** ADR-0008: bounds message size. */
    maxEntryIdsPerView: 500,
    /** C6.4, no ADR (message size only; omitted nodes are counted and the schema is unchanged). */
    maxSchemaNodes: 2_000,
    /** C9.4, no ADR (message size only: up to 500 paths per page, each count exact). */
    findNumbersPerOriginal: 5,
  }),
  export: Object.freeze({
    /** C7.1, no ADR (file size only; the count of every claim stays exact). */
    findNumbersPerClaim: 20,
    /** SPEC F8 example value; info.description says it is not the API version. */
    placeholderVersion: "0.0.0-observed",
    /** C7.3, no ADR (file size and readability only; every count stays exact). */
    maxOriginalPathsListed: 20,
    maxValuesPerParameter: 5,
    maxValueChars: 80,
    maxExampleBodyChars: 2_000,
    /** C7.4, no ADR: well under the 255-character limit of common file systems. */
    maxFileNameChars: 100,
  }),
  reveal: Object.freeze({
    /** ADR-0023 (600 ms, the --dur-hold token; tests/config/motion.test.ts keeps them equal). */
    holdMs: 600,
    /** The design brief's 10 s, named by ADR-0008 and docs/design/MOTION.md. */
    autoHideSeconds: 10,
  }),
});
