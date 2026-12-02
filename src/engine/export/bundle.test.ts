import { describe, expect, it } from "vitest";
import { parse } from "yaml";
import { har } from "../../../tools/fixtures/harBuilder.ts";
import { analyze } from "../analyze.ts";
import { policy } from "../policy.ts";
import { exportBundle, type ExportOptions } from "./bundle.ts";

const A = "https://api.example.test";
const B = "http://api.example.test:8080";
const KEY_A = "https://api.example.test:443";
const KEY_B = "http://api.example.test:8080";
const ALL = ["openapi-json", "openapi-yaml", "markdown"] as const;
const TOKEN = "xY7".repeat(14); // an opaque path token (synthetic), withheld as REDACTED-1

function capture(extra: (h: ReturnType<typeof har>) => unknown = () => undefined) {
  const h = har({ seed: 74 })
    .entry((e) =>
      e.get(`${A}/users/12345`).header("X-Request-Id", "r-1").responseJson({ id: 1, name: "Ada" }),
    )
    .entry((e) => e.get(`${A}/users/67890`).responseJson({ id: 2, name: "Bob" }))
    .entry((e) => e.get(`${A}/reset/${TOKEN}`).responseJson({}))
    .entry((e) => e.get(`${A}/app.js`).responseText("var a;", "application/javascript"))
    .entry((e) => e.get(`${A}/pending`).status(0))
    .entry((e) => e.get(`${B}/health`).responseJson({ ok: true }));
  extra(h);
  const text = h.text();
  const r = analyze(text, text.length);
  if (!r.ok) throw new Error("fixture must open");
  return { ...r, sourceName: "capture.har" };
}

const bundle = (
  options: Partial<ExportOptions> = {},
  extra?: (h: ReturnType<typeof har>) => unknown,
) => exportBundle(capture(extra), { formats: ALL, ...options });

const text = (b: ReturnType<typeof bundle>, name: string) => {
  const f = b.files.find((x) => x.name === name);
  if (f === undefined) throw new Error(`no file ${name}`);
  return f.text as string;
};

describe("exportBundle: files", () => {
  it("writes every chosen format for every origin, with portable unique names", () => {
    const b = bundle();
    expect(b.files.map((f) => [f.name, f.mediaType])).toEqual([
      ["http-api.example.test-8080.openapi.json", "application/json"],
      ["http-api.example.test-8080.openapi.yaml", "application/yaml"],
      ["http-api.example.test-8080.md", "text/markdown"],
      ["api.example.test.openapi.json", "application/json"],
      ["api.example.test.openapi.yaml", "application/yaml"],
      ["api.example.test.md", "text/markdown"],
    ]);
    const json = JSON.parse(text(b, "api.example.test.openapi.json")) as unknown;
    expect(parse(text(b, "api.example.test.openapi.yaml"))).toEqual(json);
  });

  it("is deterministic", () => {
    expect(JSON.stringify(bundle())).toBe(JSON.stringify(bundle()));
  });

  it("writes only the chosen formats and origins", () => {
    expect(bundle({ formats: ["markdown"] }).files.map((f) => f.name)).toEqual([
      "http-api.example.test-8080.md",
      "api.example.test.md",
    ]);
    const onlyA = bundle({ origins: [KEY_A] });
    expect(onlyA.files.map((f) => f.name)).toEqual([
      "api.example.test.openapi.json",
      "api.example.test.openapi.yaml",
      "api.example.test.md",
    ]);
    expect(onlyA.report.origins.map((o) => o.origin)).toEqual([A]);
    expect(bundle({ origins: [KEY_B] }).report.origins.map((o) => o.origin)).toEqual([B]);
    expect(bundle({ origins: [] }).files).toEqual([]);
  });

  it("adds observed values to the Markdown only when asked; OpenAPI stays value-free", () => {
    const off = bundle();
    const on = bundle({ includeObservedValues: true });
    expect(text(off, "api.example.test.md")).not.toContain("r-1");
    expect(text(on, "api.example.test.md")).toContain("`r-1`");
    for (const name of ["api.example.test.openapi.json", "api.example.test.openapi.yaml"])
      expect(text(on, name)).toBe(text(off, name));
  });

  it("puts hidden traffic classes back only when asked", () => {
    expect(text(bundle(), "api.example.test.openapi.json")).not.toContain("/app.js");
    expect(text(bundle({ includeHidden: true }), "api.example.test.openapi.json")).toContain(
      "/app.js",
    );
  });
});

describe("exportBundle: report", () => {
  it("counts endpoints written, what was left out and why, and echoes the options", () => {
    const { report } = bundle();
    expect(report.endpoints).toBe(3);
    expect(report.origins).toEqual([
      { origin: B, endpoints: 1, omitted: [] },
      {
        origin: A,
        endpoints: 2,
        omitted: [
          { what: "hidden-class", count: 1 },
          { what: "no-response", count: 1 },
        ],
      },
    ]);
    expect(report.omitted).toEqual([
      { what: "hidden-class", count: 1 },
      { what: "no-response", count: 1 },
      { what: "observed-values", count: 2 },
    ]);
    expect(report.options).toEqual({
      formats: [...ALL],
      includeObservedValues: false,
      includeHidden: false,
    });
    expect(bundle({ includeObservedValues: true }).report.omitted.map((o) => o.what)).not.toContain(
      "observed-values",
    );
  });

  it("counts redactions by location and rule, value-free", () => {
    const { report } = bundle();
    const url = report.redacted.filter((r) => r.location === "url");
    expect(url.length).toBeGreaterThan(0);
    for (const r of report.redacted) expect(r.count).toBeGreaterThan(0);
    expect(JSON.stringify(report)).not.toContain(TOKEN);
    expect(text(bundle(), "api.example.test.openapi.json")).toContain("/reset/REDACTED-1");
  });

  it("reports sampled body groups with the bodies used and observed", () => {
    const n = policy.schema.maxSamples + 5;
    const { report } = bundle({}, (h) => {
      for (let i = 0; i < n; i++) h.entry((e) => e.get(`${B}/items`).responseJson({ i }));
    });
    expect(report.sampled).toEqual([
      {
        endpointId: expect.stringMatching(/^ep-\d+$/) as string,
        used: policy.schema.maxSamples,
        observed: n,
      },
    ]);
  });
});
