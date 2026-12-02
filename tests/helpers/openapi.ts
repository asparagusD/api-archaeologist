// OpenAPI 3.1 validation for tests only (ADR-0021): @seriousme/openapi-schema-validator checks a
// document against the official 3.1 schema, and every Schema Object inside it is compiled with
// the strict Ajv 2020 helper, because the 3.1 schema checks Schema Objects only loosely. Both
// run on Ajv, which skips a "__proto__" property (DEBUG_LOG C6.3), so structure is also checked
// by parse-back equality in the tests; a "valid" here is necessary, not sufficient.
import { Validator } from "@seriousme/openapi-schema-validator";
import type { JsonSchema } from "../../src/engine/schema/emit.ts";
import { validatorFor } from "./jsonSchema.ts";

const validator = new Validator({ allErrors: true });

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => v !== null && typeof v === "object" && !Array.isArray(v);

/** Error messages for the document; empty when it is valid OpenAPI 3.1. */
export async function openApiErrors(doc: Obj): Promise<string[]> {
  const result = await validator.validate(doc);
  if (result.valid) return validator.version === "3.1" ? [] : [`version ${validator.version}`];
  if (typeof result.errors === "string") return [result.errors];
  return (result.errors ?? []).map((e) => `${e.instancePath} ${e.keyword} ${e.message ?? ""}`);
}

/** Every Schema Object of the document: parameter schemas and media type schemas. */
export function schemaObjects(doc: Obj): JsonSchema[] {
  const out: JsonSchema[] = [];
  const paths = isObj(doc.paths) ? doc.paths : {};
  for (const item of Object.values(paths)) {
    if (!isObj(item)) continue;
    for (const op of Object.values(item)) {
      if (!isObj(op)) continue;
      for (const p of Array.isArray(op.parameters) ? op.parameters : [])
        if (isObj(p) && isObj(p.schema)) out.push(p.schema);
      const bodies = [op.requestBody, ...(isObj(op.responses) ? Object.values(op.responses) : [])];
      for (const b of bodies)
        if (isObj(b) && isObj(b.content))
          for (const m of Object.values(b.content))
            if (isObj(m) && isObj(m.schema)) out.push(m.schema);
    }
  }
  return out;
}

/** Compiles a Schema Object with strict Ajv 2020; throws naming the keyword on a mistake. */
export const compileSchema = (schema: JsonSchema): void => void validatorFor(schema);
