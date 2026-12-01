// Fixture "malformed-entries" (TEST_STRATEGY): entries that must be skipped with their find number
// and reason (SPEC Feature 1, §9.1), between valid entries that must be kept. File-level breakage
// (not JSON, truncated) is covered by readCapture's own tests.
import { har, type EntryBuilder } from "../../tools/fixtures/harBuilder.ts";

const ok = (e: EntryBuilder) =>
  e
    .get("https://api.example.test/items/1")
    .header("Accept", "application/json")
    .status(200, "OK")
    .responseJson({ id: 1 });

/** Find number → the skip code expected for it; find numbers not listed are kept. */
export const MALFORMED_SKIPS: Readonly<Record<number, string>> = {
  2: "entry-not-object",
  3: "entry-not-object",
  4: "entry-not-object",
  5: "missing-request",
  6: "missing-request",
  7: "missing-method",
  8: "missing-method",
  9: "missing-url",
  10: "unparseable-url",
  11: "unparseable-url",
};

export function malformedEntries(): string {
  return har({ seed: 2 })
    .entry(ok) // 1 kept
    .entry(ok) // 2 becomes null
    .entry(ok) // 3 becomes 5
    .entry(ok) // 4 becomes []
    .entry((e) => ok(e).drop("request")) // 5
    .entry((e) => ok(e).set("request", "GET /items/1")) // 6
    .entry((e) => ok(e).drop("request.method")) // 7
    .entry((e) => ok(e).set("request.method", 7)) // 8
    .entry((e) => ok(e).drop("request.url")) // 9
    .entry((e) => ok(e).set("request.url", "/items/1")) // 10 relative
    .entry((e) => ok(e).set("request.url", "https://exa mple.test/")) // 11 space in the host
    .entry(ok) // 12 kept
    .set("log.entries.1", null)
    .set("log.entries.2", 5)
    .set("log.entries.3", [])
    .text();
}
