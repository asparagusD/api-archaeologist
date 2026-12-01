// What each ingest fixture must produce through openCapture (gate G1): counts and every
// diagnostic group as "severity code field count [find numbers]". The fixture catalogue in
// TEST_STRATEGY describes the contents; these lines are its predictions, checked by
// tests/fixtures/ingest.test.ts.

export interface Prediction {
  readonly entries: number;
  readonly kept: number;
  readonly skipped: number;
  readonly diagnostics: readonly string[];
}

export const PREDICTIONS: Readonly<Record<string, Prediction>> = {
  minimal: { entries: 1, kept: 1, skipped: 0, diagnostics: [] },
  "spec-examples": { entries: 13, kept: 13, skipped: 0, diagnostics: [] },
  "two-origins": { entries: 16, kept: 16, skipped: 0, diagnostics: [] },
  "mixed-types": { entries: 3, kept: 3, skipped: 0, diagnostics: [] },
  "secrets-everywhere": {
    entries: 6,
    kept: 6,
    skipped: 0,
    // the query is in the URL only, so the HAR's empty queryString disagrees (A4)
    diagnostics: ["warning query-string-mismatch request.queryString 1 [1]"],
  },
  "malformed-entries": {
    entries: 12,
    kept: 2,
    skipped: 10,
    diagnostics: [
      "skipped entry-not-object entry 3 [2,3,4]",
      "skipped missing-method request.method 2 [7,8]",
      "skipped missing-request request 2 [5,6]",
      "skipped missing-url request.url 1 [9]",
      "skipped unparseable-url request.url 2 [10,11]",
    ],
  },
  messy: {
    entries: 6,
    kept: 6,
    skipped: 0,
    diagnostics: [
      "warning field-wrong-type entry.startedDateTime 1 [3]",
      "warning field-wrong-type entry.time 1 [3]",
      "warning field-wrong-type request.cookies 1 [3]",
      "warning field-wrong-type request.headers 1 [3]",
      "warning field-wrong-type request.headersSize 1 [3]",
      "warning field-wrong-type response.headers 1 [3]",
      "warning field-wrong-type response.status 1 [3]",
      "warning field-wrong-type response.statusText 1 [3]",
      "warning query-string-mismatch request.queryString 1 [6]",
      "info no-response response.status 1 [5]",
    ],
  },
  hostile: {
    entries: 4,
    kept: 2,
    skipped: 2,
    diagnostics: [
      "skipped missing-method request.method 1 [3]",
      "skipped missing-request request 1 [2]",
    ],
  },
};
