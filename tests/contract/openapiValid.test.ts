// Every committed fixture's OpenAPI documents, written as JSON and as YAML, parse back to the
// same object and validate as OpenAPI 3.1 (SPEC §9.5, C7.2); each Schema Object also compiles
// under strict JSON Schema 2020-12. Default options and includeHidden are both covered.
import { describe, expect, it } from "vitest";
import { parse } from "yaml";
import { analyze } from "../../src/engine/analyze.ts";
import { buildOpenApi } from "../../src/engine/export/openapi.ts";
import { toJson, toYaml } from "../../src/engine/export/serialize.ts";
import { ViewContext } from "../../src/engine/view/safe.ts";
import { FIXTURES } from "../fixtures/index.ts";
import { compileSchema, openApiErrors, schemaObjects } from "../helpers/openapi.ts";

describe.each(Object.keys(FIXTURES))("fixture %s", (name) => {
  const text = (FIXTURES[name] as () => string)();
  const result = analyze(text, text.length);

  it.each([false, true])(
    "validates as OpenAPI 3.1 in JSON and YAML (includeHidden %s)",
    async (hidden) => {
      if (!result.ok) return; // a fixture that does not open has nothing to export
      const exports = buildOpenApi({ ...result, sourceName: `${name}.har` }, new ViewContext(), {
        includeHidden: hidden,
      });
      for (const x of exports) {
        const json = JSON.parse(toJson(x.document)) as Record<string, unknown>;
        const yaml = parse(toYaml(x.document), { uniqueKeys: true, maxAliasCount: 0 }) as Record<
          string,
          unknown
        >;
        expect(yaml).toEqual(json);
        expect(await openApiErrors(json), `${x.origin} JSON`).toEqual([]);
        expect(await openApiErrors(yaml), `${x.origin} YAML`).toEqual([]);
        for (const schema of schemaObjects(json)) expect(() => compileSchema(schema)).not.toThrow();
      }
    },
  );
});

describe("the validator itself", () => {
  it("rejects what OpenAPI 3.1 forbids, so a pass means something", async () => {
    const base = { openapi: "3.1.0", info: { title: "t", version: "0" }, paths: {} };
    expect(await openApiErrors(base)).toEqual([]);
    expect(await openApiErrors({ ...base, info: { title: "t" } })).not.toEqual([]);
    const pathParam = { name: "id", in: "path", schema: { type: "string" } };
    const doc = { ...base, paths: { "/a/{id}": { get: { parameters: [pathParam] } } } };
    expect(await openApiErrors(doc)).not.toEqual([]); // path parameter without required: true
  });
});

describe("validator limits (pinned, DEBUG_LOG C6.3)", () => {
  // Ajv skips "__proto__" only under `properties`; OpenAPI paths are pattern properties, so a
  // /__proto__ path is still checked. Schema property names are renamed by the strict helper.
  it("still checks inside a /__proto__ path key", async () => {
    const paths = Object.create(null) as Record<string, unknown>;
    paths["/__proto__"] = { get: { responses: "not an object" } };
    const doc = { openapi: "3.1.0", info: { title: "t", version: "0" }, paths };
    expect(await openApiErrors(doc)).toEqual([
      "/paths/~1__proto__/get/responses type must be object",
    ]);
  });
});
