// Fixture "secrets-everywhere" (TEST_STRATEGY, T6, T16): a distinct synthetic canary in every
// location the redactors cover (C5.4), each with a harmless control value beside it that must
// stay visible. Canaries are fixture placeholders, never real credentials. `field` groups the
// canaries one reveal may return together (one header, cookie or query item); canaries without
// it sit in places a reveal never returns (URLs, bodies, form fields).
import { har } from "../../tools/fixtures/harBuilder.ts";

export interface Canary {
  readonly id: string;
  readonly value: string;
  readonly field?: string;
}

export interface CanaryFixture {
  readonly text: string;
  readonly canaries: readonly Canary[];
  readonly controls: readonly string[];
}

const HOST = "https://api.secrets.test";
const APP = "https://app.secrets.test";

export function secretsEverywhereFixture(): CanaryFixture {
  const canaries: Canary[] = [];
  const controls: string[] = [];
  /** Records a canary and returns its value. */
  const c = (id: string, value = `CANARY-${id}`, field?: string) => {
    canaries.push(field === undefined ? { id, value } : { id, value, field });
    return value;
  };
  const k = (value: string) => (controls.push(value), value);

  const jwt = c(
    "jwt-query",
    "eyJhbGciOiJub25lIn0.CANARY-jwt-query-payload.CANARY-jwt-query-sig",
    "query:q",
  );
  const jwtBody = c("jwt-body", "eyJhbGciOiJub25lIn0.CANARY-jwt-body-payload.sig");
  const hex = c("hex-query", "deadbeefcafe0123456789abcdef0123456789ab", "query:h");
  const opaquePath = c("path-opaque", "CANARY-path-opaque-1-aB3cD4eF5gH6iJ7kL8m");
  const opaqueKey = c("json-key", "CANARY-json-key-1-aB3cD4eF5gH6iJ7kL8m9");

  const text = har({ seed: 5150 })
    // 1: request URL (userinfo, opaque segment, ;jsessionid, query, fragment) and request headers
    .entry((e) =>
      e
        .get(
          `https://ada:${c("userinfo")}@api.secrets.test/accounts/${opaquePath};jsessionid=${c("jsession")}/${k("ctrl-segment")}` +
            `?token=${c("query-token", undefined, "query:token")}&page=${k("CTRL-page")}&q=${jwt}&h=${hex}` +
            `#access_token=${c("fragment")}&state=${k("CTRL-state")}`,
        )
        .header("Authorization", `Bearer ${c("auth", undefined, "header:Authorization")}`)
        .header(
          "Proxy-Authorization",
          `Basic ${c("proxy", undefined, "header:Proxy-Authorization")}`,
        )
        .header("X-API-Key", c("apikey-header", undefined, "header:X-API-Key"))
        .header("X-Forward", `Bearer ${c("bearer-innocent", undefined, "header:X-Forward")}`)
        .header("X-Copy", `Basic ${c("basic-innocent", "CANARYbasicInnocent1", "header:X-Copy")}`)
        .header("X-Vendor", c("key-prefix", "sk_live_CANARYkeyprefix1abcdefgh", "header:X-Vendor"))
        .header(
          "Cookie",
          `ctrlcookie=${c("cookie-header", undefined, "header:Cookie")}; ${c("cookie-noeq", undefined, "header:Cookie")}`,
        )
        .header(
          "Referer",
          `${APP}/cb?access_token=${c("referer", undefined, "header:Referer")}&next=${k("CTRL-referer")}`,
        )
        .header("Accept", k("CTRL-accept"))
        .set("request.cookies", [
          { name: k("ctrlcookielist"), value: c("cookie-list", undefined, "request.cookie:0") },
        ])
        .responseJson({ ok: k("CTRL-ok-1") }),
    )
    // 2: form body (params and text) and a redirect with URL-valued headers and cookies
    .entry((e) =>
      e
        .post(`${HOST}/login`)
        .set("request.postData", {
          mimeType: "application/x-www-form-urlencoded",
          text: `password=${c("form-text")}&remember=${k("CTRL-remember-text")}`,
          params: [
            { name: "password", value: c("form-param") },
            { name: "remember", value: k("CTRL-remember") },
          ],
        })
        .status(302, "Found")
        .responseHeader(
          "Location",
          `${APP}/home#id_token=${c("location", undefined, "header:Location")}&ctrl=${k("CTRL-location")}`,
        )
        .responseHeader(
          "Set-Cookie",
          `session=${c("set-cookie", undefined, "header:Set-Cookie")}; Path=/${k("CTRL-setcookie-path")}; HttpOnly`,
        )
        .responseHeader(
          "Link",
          `<${HOST}/p?access_token=${c("link", undefined, "header:Link")}>; rel="next"`,
        )
        .set("response.redirectURL", `${APP}/r?token=${c("redirect")}`)
        .set("response.cookies", [
          { name: "session", value: c("cookie-response", undefined, "response.cookie:0") },
        ]),
    )
    // 3: JSON request body (nested, whole values, arrays, secret-shaped key, escaped key, URL) and response
    .entry((e) =>
      e
        .post(`${HOST}/profile`)
        .textBody(
          `{"user":{"name":"${k("CTRL-json-name")}","password":"${c("json-pw")}"},` +
            `"credentials":{"a":"${c("json-cred")}"},"items":["${jwtBody}","${k("CTRL-json-item")}"],` +
            `"keys":{"${opaqueKey}":"${k("CTRL-json-keyval")}"},` +
            `"\\u0070assword":"${c("json-escaped")}","next":"${HOST}/x?api_key=${c("json-url")}"}`,
          "application/json",
        )
        .responseJson({ token: c("json-response"), ctrl: k("CTRL-json-resp") }),
    )
    // 4: multipart request body and an XML response
    .entry((e) =>
      e
        .post(`${HOST}/upload`)
        .textBody(
          `--b\r\nContent-Disposition: form-data; name="api_key"\r\n\r\n${c("multipart")}\r\n` +
            `--b\r\nContent-Disposition: form-data; name="title"\r\n\r\n${k("CTRL-multipart-title")}\r\n--b--`,
          "multipart/form-data; boundary=b",
        )
        .responseText(
          `<r><password>${c("xml")}</password><name>${k("CTRL-xml-name")}</name></r>`,
          "text/xml",
        ),
    )
    // 5: a base64 response body (never decoded for display) and 6: malformed JSON with a bare key
    .entry((e) =>
      e
        .get(`${HOST}/file`)
        .responseBinary(new TextEncoder().encode(c("base64-body")), "application/octet-stream"),
    )
    .entry((e) =>
      e
        .get(`${HOST}/broken`)
        .responseText(
          `{"a":"${k("CTRL-bare")}", password: "${c("json-bare")}"}`,
          "application/json",
        ),
    )
    .text();
  return { text, canaries, controls };
}

export const secretsEverywhere = (): string => secretsEverywhereFixture().text;
