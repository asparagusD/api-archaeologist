import { describe, expect, it } from "vitest";
import type { Header, NameValue, PostParam } from "../model/entry.ts";
import { policy } from "../policy.ts";
import {
  RedactionReport,
  SegmentNumbers,
  redactCookies,
  redactForm,
  redactFormText,
  redactHeaders,
  redactQuery,
  redactText,
  redactUrl,
} from "./redact.ts";

// Synthetic canaries and shapes only.
const R = policy.redact.placeholder;
const run = (chars: string, n: number) => chars.repeat(Math.ceil(n / chars.length)).slice(0, n);
const JWT = `eyJ${run("hbGciOi", 20)}.${run("eyJzdWIi", 24)}.${run("c2lnbmF0", 30)}`;
const OPAQUE = run("xY7", 40);
const h = (name: string, value: string): Header => ({ name, lname: name.toLowerCase(), value });

/** Deep-frozen, so any write to stored evidence throws. */
function frozen<T>(value: T): T {
  if (typeof value === "object" && value !== null) {
    for (const v of Object.values(value)) frozen(v);
    Object.freeze(value);
  }
  return value;
}

const fresh = () => new RedactionReport();

describe("redactHeaders", () => {
  it("hides values by header name, name term and value pattern; keeps names and order", () => {
    const report = fresh();
    const input = frozen([
      h("AUTHORIZATION", `Bearer ${run("abc123", 20)}`),
      h("X-Api-Key", "k-CANARY-1"),
      h("X-Custom", `Bearer ${run("def456", 20)}`),
      h("Accept", "application/json"),
    ]);
    const out = redactHeaders(input, "request", report, new SegmentNumbers());
    expect(out.map((x) => [x.name, x.value])).toEqual([
      ["AUTHORIZATION", R],
      ["X-Api-Key", R],
      ["X-Custom", R],
      ["Accept", "application/json"],
    ]);
    expect(report.entries()).toEqual([
      { location: "request.header", rule: "bearer", count: 1 },
      { location: "request.header", rule: "header-name:authorization", count: 1 },
      { location: "request.header", rule: "name-term:apikey", count: 1 },
    ]);
  });

  it("keeps cookie names and Set-Cookie attributes, hiding every cookie value", () => {
    const report = fresh();
    const out = redactHeaders(
      frozen([
        h("Cookie", "theme=dark; PHPSESSID=CANARY-2"),
        h("Set-Cookie", "sid=CANARY-3; Path=/; HttpOnly\nlang=en; Max-Age=60"),
      ]),
      "response",
      report,
      new SegmentNumbers(),
    );
    expect(out.map((x) => x.value)).toEqual([
      `theme=${R}; PHPSESSID=${R}`,
      `sid=${R}; Path=/; HttpOnly\nlang=${R}; Max-Age=60`,
    ]);
    expect(report.entries()).toEqual([
      { location: "response.header", rule: "all-cookies", count: 4 },
    ]);
  });

  it("redacts URL-valued headers as URLs", () => {
    const out = redactHeaders(
      frozen([h("Referer", "https://app.test/cb?code=x&access_token=CANARY-4")]),
      "request",
      fresh(),
      new SegmentNumbers(),
    );
    expect(out[0]?.value).toBe(`https://app.test/cb?code=x&access_token=${R}`);
  });
});

describe("redactCookies, redactQuery, redactForm", () => {
  it("hides every cookie value and keeps names", () => {
    const out = redactCookies(
      frozen<NameValue[]>([{ name: "theme", value: "dark" }]),
      "request",
      fresh(),
    );
    expect(out).toEqual([{ name: "theme", value: R }]);
  });

  it("hides query values by name in any case and by value pattern", () => {
    const report = fresh();
    const out = redactQuery(
      frozen<NameValue[]>([
        { name: "Access_Token", value: "CANARY-5" },
        { name: "q", value: JWT },
        { name: "page", value: "2" },
      ]),
      report,
    );
    expect(out.map((p) => p.value)).toEqual([R, R, "2"]);
    expect(report.entries().map((e) => e.rule)).toEqual(["jwt", "name-term:accesstoken"]);
  });

  it("hides form fields and file names that carry secrets", () => {
    const out = redactForm(
      frozen<PostParam[]>([
        { name: "user[password]", value: "CANARY-6" },
        { name: "upload", fileName: `${OPAQUE}.png`, contentType: "image/png" },
        { name: "title", value: "hello" },
      ]),
      fresh(),
    );
    expect(out).toEqual([
      { name: "user[password]", value: R },
      { name: "upload", fileName: R, contentType: "image/png" },
      { name: "title", value: "hello" },
    ]);
  });

  it("redacts url-encoded form text pair by pair", () => {
    expect(redactFormText("user=ada&password=CANARY-7&remember=on", fresh())).toBe(
      `user=ada&password=${R}&remember=on`,
    );
  });
});

describe("redactUrl", () => {
  const url = (u: string) => redactUrl(u, fresh(), new SegmentNumbers());

  it("hides userinfo, query values, fragment tokens and ;name=value path parameters", () => {
    expect(
      url(
        "https://ada:CANARY-8@api.test/a;jsessionid=CANARY-9/b?token=CANARY-10&page=2#access_token=CANARY-11&state=s",
      ),
    ).toBe(
      `https://REDACTED@api.test/a;jsessionid=${R}/b?token=${R}&page=2#access_token=${R}&state=s`,
    );
  });

  it("numbers opaque and token-shaped path segments per value, keeping file extensions", () => {
    const numbers = new SegmentNumbers();
    const a = redactUrl(`https://api.test/reset/${OPAQUE}/x/${JWT}`, fresh(), numbers);
    const b = redactUrl(`https://api.test/again/${OPAQUE}/${OPAQUE}.png`, fresh(), numbers);
    expect(a).toBe("https://api.test/reset/REDACTED-1/x/REDACTED-2");
    expect(b).toBe("https://api.test/again/REDACTED-1/REDACTED-1.png");
  });

  it("decodes before testing: a percent-encoded bearer value under an innocent name", () => {
    expect(url(`https://api.test/?h=Bearer%20${run("abc123", 20)}`)).toBe(
      `https://api.test/?h=${R}`,
    );
  });

  it("keeps slugs, ids, UUIDs and relative URLs readable", () => {
    const slug = "https://blog.test/posts/2026/my-long-article-slug-about-many-things?page=2";
    expect(url(slug)).toBe(slug);
    expect(url("/users/123e4567-e89b-12d3-a456-426614174000?sort=asc")).toBe(
      "/users/123e4567-e89b-12d3-a456-426614174000?sort=asc",
    );
    expect(url(`/cb?code=x&refresh_token=CANARY-12`)).toBe(`/cb?code=x&refresh_token=${R}`);
  });
});

describe("redactText (other text bodies: pattern replacement)", () => {
  it("replaces secret-shaped tokens and the credential after Bearer or Basic", () => {
    const text = `token ${JWT} sent; Authorization: Bearer ${run("abc123", 20)}\nok`;
    expect(redactText(text, "response", fresh())).toBe(
      `token ${R} sent; Authorization: Bearer ${R}\nok`,
    );
  });

  it("hides a value that follows a sensitive name in XML, multipart and key=value text", () => {
    const report = fresh();
    const text =
      "<user><password>CANARY-20</password></user>\r\n" +
      'Content-Disposition: form-data; name="api_key"\r\n\r\nCANARY-21\r\nsecret: CANARY-22';
    expect(redactText(text, "request", report)).toBe(
      `<user><password>${R}</password></user>\r\n` +
        `Content-Disposition: form-data; name="api_key"\r\n\r\n${R}\r\nsecret: ${R}`,
    );
  });

  it("redacts URLs inside text, ending at quotes and angle brackets", () => {
    expect(
      redactText('see "https://x.test/r?access_token=CANARY-23" now', "response", fresh()),
    ).toBe(`see "https://x.test/r?access_token=${R}" now`);
  });

  it("keeps a token whole when it contains 'http' without being a URL", () => {
    const token = `xY7http${run("xY7", 30)}`; // opaque base64url; each half alone is too short
    expect(redactText(`id ${token} end`, "response", fresh())).toBe(`id ${R} end`);
    expect(redactText(`password: abchttpdef`, "request", fresh())).toBe(`password: ${R}`);
  });

  it("accepted false positive: prose after a name term", () => {
    expect(redactText("the password policy changed", "response", fresh())).toBe(
      `the password ${R} changed`,
    );
  });
});

describe("review cases (ADR-0016)", () => {
  it("redacts a URL inside a Link header", () => {
    const out = redactHeaders(
      frozen([h("Link", '<https://api.test/items?page=2&access_token=CANARY-24>; rel="next"')]),
      "response",
      fresh(),
      new SegmentNumbers(),
    );
    expect(out[0]?.value).toBe(`<https://api.test/items?page=2&access_token=${R}>; rel="next"`);
  });

  it("hides a cookie segment without = whole (A24)", () => {
    const out = redactHeaders(
      frozen([h("Cookie", "CANARY-25; a=b")]),
      "request",
      fresh(),
      new SegmentNumbers(),
    );
    expect(out[0]?.value).toBe(`${R}; a=${R}`);
  });

  it("reads a fragment without = as path segments", () => {
    expect(redactUrl(`https://app.test/#/reset/${OPAQUE}`, fresh(), new SegmentNumbers())).toBe(
      "https://app.test/#/reset/REDACTED-1",
    );
  });

  it("redacts URLs inside query values", () => {
    const out = redactQuery(
      frozen([{ name: "next", value: "https://x.test/?token=CANARY-26" }]),
      fresh(),
    );
    expect(out[0]?.value).toBe(`https://x.test/?token=${R}`);
  });
});

describe("every function", () => {
  const cases: [string, (input: string) => string][] = [
    ["url", (u) => redactUrl(u, fresh(), new SegmentNumbers())],
    ["form text", (t) => redactFormText(t, fresh())],
    ["text", (t) => redactText(t, "request", fresh())],
  ];
  const inputs = [
    `https://u:p@api.test/x/${OPAQUE};sid=1?token=a&q=${JWT}#id_token=b`,
    "password=a&x=b",
    `Bearer ${run("abc123", 20)} and ${OPAQUE}`,
    `<password>a</password> name="token"\r\n\r\nb ${JWT}`,
  ];

  it.each(cases)("%s: redacting twice equals redacting once", (_name, f) => {
    for (const input of inputs) expect(f(f(input))).toBe(f(input));
  });

  it("never modifies the stored evidence (inputs are deep-frozen above) and reports in a stable order", () => {
    const report = fresh();
    redactQuery(frozen([{ name: "token", value: "x" }]), report);
    redactCookies(frozen([{ name: "a", value: "x" }]), "response", report);
    expect(report.entries()).toEqual([
      { location: "query", rule: "name-term:token", count: 1 },
      { location: "response.cookie", rule: "all-cookies", count: 1 },
    ]);
  });
});
