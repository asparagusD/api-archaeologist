// A strict JSON Schema 2020-12 validator for tests only (Ajv 8, `ajv/dist/2020`: the dialect
// OpenAPI 3.1 uses; context7, ajv-validator/ajv docs). Ajv compiles schemas with `new Function`,
// so it never belongs in src/ (constraint 3; graph rule `ajv-tests-only`). Strict mode throws on
// unknown keywords and type mistakes, so it also checks that emitted schemas are well-formed.
// Two Ajv limits (pinned in tests/property/emitSoundness.test.ts, DEBUG_LOG C6.3): it skips a
// "__proto__" entry in `properties`, and it throws URIError on a property name holding a lone
// surrogate. So validation renames every property name, in the schema and in the data alike, to
// "p" plus the hex of its UTF-16 code units: a bijection Ajv handles, and both names stay checked.
import { Ajv2020 } from "ajv/dist/2020.js";
import type { JsonSchema } from "../../src/engine/schema/emit.ts";

export const ajv = new Ajv2020({ strict: true, allErrors: false });
// The exports' evidence extension (SPEC F8): an annotation, so strict mode accepts it (C7.2).
ajv.addKeyword({ keyword: "x-archaeologist" });

const rename = (name: string): string =>
  "p" +
  Array.from({ length: name.length }, (_, i) =>
    name.charCodeAt(i).toString(16).padStart(4, "0"),
  ).join("");

function renameSchema(s: unknown): unknown {
  if (Array.isArray(s)) return s.map(renameSchema);
  if (s === null || typeof s !== "object") return s;
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(s as Record<string, unknown>)) {
    if (k === "properties" && v !== null && typeof v === "object") {
      const props: Record<string, unknown> = {};
      for (const name of Object.keys(v))
        props[rename(name)] = renameSchema((v as Record<string, unknown>)[name]);
      out[k] = props;
    } else if (k === "required" && Array.isArray(v)) {
      out[k] = v.map((name) => rename(String(name)));
    } else {
      out[k] = renameSchema(v);
    }
  }
  return out;
}

function renameData(v: unknown): unknown {
  if (Array.isArray(v)) return v.map(renameData);
  if (v === null || typeof v !== "object") return v;
  const out: Record<string, unknown> = {};
  for (const k of Object.keys(v)) out[rename(k)] = renameData((v as Record<string, unknown>)[k]);
  return out;
}

/** True when the schema is valid against the 2020-12 meta-schema. */
export const isValidSchema = (schema: JsonSchema): boolean =>
  ajv.validateSchema(renameSchema(schema) as JsonSchema) === true;

/** A validator for the schema; compiling also applies strict-mode checks. */
export function validatorFor(schema: JsonSchema): (value: unknown) => boolean {
  const validate = ajv.compile(renameSchema(schema) as JsonSchema);
  return (value) => validate(renameData(value));
}
