import { describe, expect, it } from "vitest";
import { har } from "../../../tools/fixtures/harBuilder.ts";
import { analyze } from "../analyze.ts";
import { policy } from "../policy.ts";
import { ViewContext } from "../view/safe.ts";
import { buildMarkdown, type MarkdownOptions } from "./markdown.ts";

const A = "https://api.example.test";
const B = "http://api.example.test:8080";
const NOTHING = "Nothing observed in this capture.";
const LONG = "v".repeat(policy.export.maxExampleBodyChars + 500);

function capture(extra: (h: ReturnType<typeof har>) => unknown = () => undefined) {
  const h = har({ seed: 73 })
    .entry((e) =>
      e
        .get(`${A}/users/12345`)
        .query("page", "1")
        .header("Authorization", "Bearer CANARY-md-auth")
        .header("X-Request-Id", "r-1")
        .responseJson({ id: 12345, name: "Ada", note: LONG }),
    )
    .entry((e) =>
      e
        .get(`${A}/users/67890`)
        .query("page", "2")
        .header("X-Request-Id", "r-2")
        .responseJson({ id: 67890, name: "Bob", note: "x" }),
    )
    .entry((e) => e.post(`${A}/orders`).jsonBody({ sku: "SKU-1" }).status(201).responseJson({}))
    .entry((e) => e.get(`${A}/orders`).status(404).responseText("<p>no</p>", "text/html"))
    .entry((e) => e.get(`${A}/app.js`).responseText("var a;", "application/javascript"))
    .entry((e) => e.get(`${B}/health`).responseJson({ ok: true }));
  extra(h);
  const text = h.text();
  const r = analyze(text, text.length);
  if (!r.ok) throw new Error("fixture must open");
  return { ...r, sourceName: "capture.har" };
}

function md(options: MarkdownOptions = {}, extra?: (h: ReturnType<typeof har>) => unknown) {
  const docs = buildMarkdown(capture(extra), new ViewContext(), options);
  const a = docs.find((d) => d.origin === A);
  if (a === undefined) throw new Error("no document for A");
  return { docs, text: a.text as string };
}

const headings = (text: string) => text.split("\n").filter((l) => /^#{1,6} /.test(l));

/** The lines of one endpoint's section, from its heading to the next endpoint heading. */
function section(text: string, heading: string): string {
  const lines = text.split("\n");
  const start = lines.indexOf(heading);
  expect(start, heading).toBeGreaterThanOrEqual(0);
  const end = lines.findIndex((l, i) => i > start && /^#{1,3} /.test(l));
  return lines.slice(start, end < 0 ? undefined : end).join("\n");
}

/** The sub-section body under a #### heading inside an endpoint section. */
function sub(endpoint: string, name: string): string {
  const lines = endpoint.split("\n");
  const start = lines.indexOf(`#### ${name}`);
  expect(start, name).toBeGreaterThanOrEqual(0);
  const end = lines.findIndex((l, i) => i > start && /^#{1,4} /.test(l));
  return lines
    .slice(start + 1, end < 0 ? undefined : end)
    .join("\n")
    .trim();
}

/** Fenced blocks balanced: each opening fence line is closed by an identical line. */
function fences(text: string): { open: number; unclosed: number } {
  const lines = text.split("\n");
  let open = 0;
  for (let i = 0; i < lines.length; i++) {
    const m = /^(`{3,})[a-z]*$/.exec(lines[i] ?? "");
    if (m === null) continue;
    open++;
    const close = lines.indexOf(m[1] as string, i + 1);
    if (close < 0) return { open, unclosed: 1 };
    i = close;
  }
  return { open, unclosed: 0 };
}

/** The text with fenced blocks and code spans removed: what a viewer reads as Markdown. */
function outsideCode(text: string): string {
  const lines = text.split("\n");
  const kept: string[] = [];
  for (let i = 0; i < lines.length; i++) {
    const m = /^(`{3,})[a-z]*$/.exec(lines[i] ?? "");
    if (m !== null) {
      i = lines.indexOf(m[1] as string, i + 1);
      continue;
    }
    kept.push((lines[i] ?? "").replace(/(`+)(?:(?!\1)[\s\S])*?\1/g, ""));
  }
  return kept.join("\n");
}

/** Splitting pipes per table row (cmark-gfm: a pipe not directly after a backslash). */
function pipes(row: string): number {
  let n = 0;
  for (let i = 0; i < row.length; i++) if (row[i] === "|" && row[i - 1] !== "\\") n++;
  return n;
}

const SUBSECTIONS = [
  "Description",
  "Path Parameters",
  "Query Parameters",
  "Request Headers",
  "Request Body",
  "Responses",
  "Observed Examples",
].map((s) => `#### ${s}`);

describe("buildMarkdown: structure (SPEC F9)", () => {
  it("writes one document per origin with the F9 heading skeleton", () => {
    const { docs, text } = md();
    expect(docs.map((d) => d.origin)).toEqual([A, B].sort());
    expect(headings(text)).toEqual([
      `# \`${A}\``,
      "## How to read this document",
      "## Overview",
      "## Base URLs",
      "## Endpoints",
      "### `GET /orders`",
      ...SUBSECTIONS,
      "### `POST /orders`",
      ...SUBSECTIONS,
      "### `GET /users/{id}`",
      ...SUBSECTIONS,
    ]);
  });

  it("opens with how to read it: observed, inferred, k of n, the indicators, redaction", () => {
    const how = section(md().text, "## How to read this document");
    for (const phrase of [
      "Observed",
      "Inferred",
      "k of n",
      "Observed once",
      "Observed multiple times",
      "Inferred from multiple samples",
      "Uncertain",
      `\`${policy.redact.placeholder}\``,
      "find number",
      "Include observed values",
    ])
      expect(how).toContain(phrase);
  });

  it("states the overview facts and what was left out", () => {
    const overview = section(md().text, "## Overview");
    expect(overview).toContain("`capture.har`");
    expect(overview).toContain("6 entries");
    expect(overview).toContain("0 skipped");
    expect(overview).toContain("3 endpoints");
    expect(overview).toContain("1 entry of hidden traffic classes");
    expect(section(md().text, "## Base URLs")).toContain(`- \`${A}\``);
  });

  it("says nothing was observed instead of omitting a section", () => {
    const orders = section(md().text, "### `GET /orders`");
    for (const name of ["Path Parameters", "Query Parameters", "Request Body"])
      expect(sub(orders, name)).toBe(NOTHING);
  });

  it("is deterministic", () => {
    expect(md().text).toBe(md().text);
  });
});

describe("buildMarkdown: evidence columns (SPEC F9, evidence-integrity rule 8)", () => {
  it("writes k of n and the indicator, and never the word required", () => {
    const users = section(md().text, "### `GET /users/{id}`");
    const query = sub(users, "Query Parameters");
    expect(query.split("\n")[0]).toBe(
      "| Name | Inferred type | Observed values | Seen in | Evidence | Indicator |",
    );
    expect(query).toContain("| `page` | integer |");
    expect(query).toContain("| 2 of 2 (all requests) |");
    expect(query).toContain("| type from 2 of 2 samples | Inferred from multiple samples |");
    const headersTable = sub(users, "Request Headers");
    expect(headersTable).toContain("`X-Request-Id`");
    expect(headersTable).toContain("`Authorization`");
    // Prose and tables only: the JSON Schema keyword "required" stays inside schema code blocks.
    const prose = outsideCode(md().text);
    expect(prose).not.toMatch(/\brequired\b/i);
    expect(prose).not.toMatch(/\b(always|must|guarantee\w*|supports|accepts)\b/i);
    for (const row of md()
      .text.split("\n")
      .filter((l) => l.startsWith("| ")))
      expect(row).not.toMatch(/required/i);
  });

  it("lists responses per observed status, with a schema only for JSON", () => {
    const orders = section(md().text, "### `GET /orders`");
    const responses = sub(orders, "Responses");
    expect(responses).toContain("**404**");
    expect(responses).toContain("`text/html`");
    expect(responses).toContain("Schema inference unavailable");
    const users = section(md().text, "### `GET /users/{id}`");
    expect(sub(users, "Responses")).toContain('"type": "object"');
  });
});

describe("buildMarkdown: examples and observed values (A7)", () => {
  it("shows type skeletons and no observed value by default", () => {
    const { text } = md();
    const users = section(text, "### `GET /users/{id}`");
    const examples = sub(users, "Observed Examples");
    expect(examples).toContain("/users/12345");
    expect(examples).toContain('"name": "<string>"');
    expect(examples).toContain('"id": 0');
    for (const value of ["Ada", "Bob", "r-1", "SKU-1", "CANARY", LONG.slice(0, 50)])
      expect(text).not.toContain(value);
    expect(sub(users, "Query Parameters")).toContain("withheld");
  });

  it("shows redacted, truncated values only when the option is on", () => {
    const { text } = md({ includeObservedValues: true });
    const users = section(text, "### `GET /users/{id}`");
    expect(sub(users, "Request Headers")).toContain("`r-1`");
    expect(sub(users, "Request Headers")).toContain(
      policy.redact.placeholder.replace(/[[\]]/g, ""),
    );
    expect(text).not.toContain("CANARY");
    expect(text).not.toContain(LONG.slice(0, policy.export.maxExampleBodyChars + 1));
    expect(text).toContain("truncated");
  });
});

describe("buildMarkdown: hostile strings keep the structure (T7, T9)", () => {
  const H = "<script>alert(1)</script>";
  const hostile = (h: ReturnType<typeof har>) => {
    h.entry((e) =>
      e
        .post(`${A}/orders`)
        .query("q|`x`", "```\n## Endpoints")
        .header("X-<img src=x onerror=alert(1)>", "a|b")
        .header("X-Pipe|Tick`", "<b>&</b>")
        .jsonBody({ [H]: "| a | b |", "a|b": "```", "# x": "<!-- c -->", "``": "~~~" })
        .status(500)
        .responseText(`${H}\n# Not a heading\n\`\`\`\nbreak`, "text/html"),
    );
  };

  for (const options of [{}, { includeObservedValues: true }]) {
    const label = JSON.stringify(options);

    it(`keeps every heading, table row and fence intact ${label}`, () => {
      const { text } = md(options, hostile);
      expect(headings(text)).toEqual(headings(md(options).text));
      expect(fences(text).unclosed).toBe(0);
      for (const row of text.split("\n").filter((l) => l.startsWith("| ")))
        expect(pipes(row), row).toBe(7);
    });

    it(`lets no HTML tag from the capture reach the Markdown outside code ${label}`, () => {
      const outside = outsideCode(md(options, hostile).text);
      expect(outside).not.toMatch(/<[A-Za-z!/?]/);
    });
  }
});

describe("buildMarkdown: bodies that could not be parsed (C7.G)", () => {
  it("says why there is no schema instead of showing an empty one", () => {
    const deep = `${"[".repeat(policy.limits.maxBodyJsonDepth + 6)}${"]".repeat(policy.limits.maxBodyJsonDepth + 6)}`;
    const { text } = md({}, (h) =>
      h.entry((e) => e.post(`${A}/deep`).textBody(deep, "application/json").responseJson({})),
    );
    const body = sub(section(text, "### `POST /deep`"), "Request Body");
    expect(body).toBe(
      "Content type `application/json`: 1 body observed. No body could be parsed (too deep or malformed JSON), so no schema was inferred.",
    );
  });
});
