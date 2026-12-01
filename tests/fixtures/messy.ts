// Fixture "messy" (TEST_STRATEGY): valid entries with optional fields missing, null, of the wrong
// type or -1, plus status 0, WebSocket messages, duplicate headers, a base64 body and a
// queryString that disagrees with the URL. Every entry must be kept (SPEC Feature 1 "Tolerance").
import { har } from "../../tools/fixtures/harBuilder.ts";

const URL_BASE = "https://api.example.test/messy";

const OPTIONAL = [
  ...["startedDateTime", "time", "cache", "timings"],
  ...["httpVersion", "headers", "queryString", "cookies", "headersSize", "bodySize"].map(
    (k) => `request.${k}`,
  ),
  ...["statusText", "httpVersion", "headers", "cookies", "content", "redirectURL"].map(
    (k) => `response.${k}`,
  ),
  ...["response.headersSize", "response.bodySize"],
];

export function messy(): string {
  return har({ seed: 3 })
    .entry((e) => {
      e.get(`${URL_BASE}/1`); // 1: every optional field missing
      for (const path of OPTIONAL) e.drop(path);
    })
    .entry((e) =>
      e // 2: optional fields null
        .get(`${URL_BASE}/2`)
        .set("serverIPAddress", null)
        .set("request.httpVersion", null)
        .set("request.headers", null)
        .set("response.statusText", null)
        .set("response.content", null),
    )
    .entry((e) =>
      e // 3: wrong types
        .get(`${URL_BASE}/3`)
        .set("time", "12")
        .set("startedDateTime", 5)
        .set("request.headers", {})
        .set("request.headersSize", "5")
        .set("request.cookies", "sid=1")
        .set("response.status", "200")
        .set("response.statusText", 5)
        .set("response.headers", [{ name: 1, value: "x" }, "x", { name: "A", value: "b" }]),
    )
    .entry((e) =>
      e // 4: sizes and time of -1
        .get(`${URL_BASE}/4`)
        .set("time", -1)
        .set("request.headersSize", -1)
        .set("request.bodySize", -1)
        .set("response.content.size", -1)
        .set("response.bodySize", -1),
    )
    .entry((e) =>
      e // 5: no response captured, WebSocket messages
        .get(`${URL_BASE}/5`)
        .status(0)
        .set("_resourceType", "websocket")
        .set("_webSocketMessages", []),
    )
    .entry((e) =>
      e // 6: duplicate headers, base64 body, queryString disagreeing with the URL
        .get(`${URL_BASE}/6`)
        .query("q", "a b")
        .header("X-Dup", "1")
        .header("x-dup", "2")
        .responseBinary(new Uint8Array([137, 80, 78, 71]), "image/png")
        .set("request.queryString", [{ name: "q", value: "different" }]),
    )
    .text();
}
