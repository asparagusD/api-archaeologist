// Fixture "hostile" (TEST_STRATEGY), entry-level part: `__proto__`, `constructor` and
// `prototype` keys at the creator, entry and request levels and as header, query and form names;
// brackets, a 5,000-deep bracket run and <script> markup inside body strings; control and
// bidirectional-override characters in a path and in header values. The hostile keys arrive as
// own properties made by JSON.parse, as in a real file. File-level cases (5,000-deep nesting
// in the file itself, a root `__proto__`) are in src/engine/har/readCapture.test.ts; the 50 MB
// body is left to large-synthetic, so the committed file stays small.
import { har } from "../../tools/fixtures/harBuilder.ts";

export const HOSTILE_CANARY = "CANARY-hostile-proto-1";

const own = (json: string): unknown => JSON.parse(json);
/** Right-to-left override and two controls, from code points so the source holds no invisible character. */
const RLO = String.fromCharCode(0x202e);
const SOH = String.fromCharCode(0x01);
const BEL = String.fromCharCode(0x07);
const PROTO = `"__proto__": {"polluted": "${HOSTILE_CANARY}", "request": {"method": "GET", "url": "https://evil.test/"}}`;
const CTOR = `"constructor": {"prototype": {"polluted": "${HOSTILE_CANARY}"}}`;

export function hostile(): string {
  return har({ seed: 4 })
    .set("log.creator", own(`{${PROTO}, ${CTOR}, "name": "fixture", "version": "1"}`))
    .entry((e) =>
      e // 1 kept: hostile names everywhere a capture name can be
        .post(`https://api.example.test/a${RLO}b/c${SOH}d`)
        .query("__proto__", "1")
        .query("constructor", "2")
        .header("__proto__", "x")
        .header("constructor", "y")
        .header("prototype", "z")
        .header("X-Bidi", `abc${RLO}def${BEL}`)
        .textBody(`${"[".repeat(5_000)}{{{"}}}`, "application/json")
        .status(200, "OK")
        .responseText("<script>alert(1)</script><img src=x onerror=alert(2)>", "text/html")
        .set(
          "request.postData.params",
          own(`[{"name": "__proto__", "value": "${HOSTILE_CANARY}"}]`),
        ),
    )
    .entry((e) => e.get("https://api.example.test/2")) // 2: replaced below, request only via __proto__
    .entry((e) =>
      e // 3: method only via __proto__, so it is missing
        .get("https://api.example.test/3")
        .set("request", own(`{${PROTO}, ${CTOR}, "url": "https://api.example.test/3"}`)),
    )
    .entry((e) =>
      e // 4 kept: own __proto__ and constructor keys beside valid fields
        .get("https://api.example.test/4")
        .set(
          "request",
          own(
            `{${PROTO}, ${CTOR}, "method": "GET", "url": "https://api.example.test/4", "headers": []}`,
          ),
        ),
    )
    .set("log.entries.1", own(`{${PROTO}, ${CTOR}}`))
    .text();
}
