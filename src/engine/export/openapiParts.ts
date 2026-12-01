// The parts of an OpenAPI operation built from parameter and body claims (SPEC F4, F5, F6, F8,
// A2, A22): query parameters and application-specific request headers as optional parameters
// (never `required`, F4); the browser-set headers and the three headers OpenAPI ignores as
// parameters (Accept, Content-Type, Authorization) plus Cookie under `observedHeaders`; a
// request body per observed media type, never marked required; response content per observed
// status and media type, with a schema only for JSON groups. Schemas keep oneOf, Uncertain
// levels, notes and per-property presence; property names pass through safeToken and live in
// null-prototype objects. No parameter value and no body value is written (A7). The schema walk
// follows the SchemaNode tree, whose depth is capped by policy.schema.maxDepth.
import { observed, type NonEmpty } from "../model/claim.ts";
import type { EntryId } from "../model/ids.ts";
import type { ParameterClaim } from "../params/extractParameters.ts";
import type { SchemaGroup } from "../schema/endpointSchemas.ts";
import type { SchemaNode } from "../schema/emit.ts";
import { safeToken, type ViewContext } from "../view/safe.ts";
import { xEvidence } from "./evidence.ts";

export type JsonObject = { readonly [key: string]: unknown };

/** Headers reported under observedHeaders instead of as `in: header` parameters (A22). */
const NOT_PARAMETERS: readonly string[] = ["accept", "content-type", "authorization", "cookie"];

const record = () => Object.create(null) as Record<string, unknown>;

function typed(p: ParameterClaim) {
  return { type: p.type.value, "x-archaeologist": xEvidence(p.type.provenance) };
}

function described(p: ParameterClaim) {
  return { ...xEvidence(p.name.provenance), presence: { ...p.presence } };
}

/** Query and application-header parameters; duplicates after redaction are kept once. */
export function parameters(list: readonly ParameterClaim[], ctx: ViewContext): JsonObject[] {
  const out: JsonObject[] = [];
  const seen = new Set<string>();
  for (const p of list) {
    if (p.location === "path") continue;
    if (p.location === "header") {
      const lname = p.name.value.toLowerCase();
      if (p.group?.value !== "application" || NOT_PARAMETERS.includes(lname)) continue;
    }
    const where = p.location === "query" ? "query" : "request.header";
    const name = safeToken(p.name.value, ctx, where);
    const key = `${p.location}\n${p.location === "header" ? name.toLowerCase() : name}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({ name, in: p.location, schema: typed(p), "x-archaeologist": described(p) });
  }
  return out;
}

/** Request headers that are not parameters: name, group, presence and type claims. */
export function observedHeaders(list: readonly ParameterClaim[], ctx: ViewContext): JsonObject[] {
  return list
    .filter(
      (p) =>
        p.location === "header" &&
        (p.group?.value !== "application" || NOT_PARAMETERS.includes(p.name.value.toLowerCase())),
    )
    .map((p) => ({
      name: safeToken(p.name.value, ctx, "request.header"),
      ...(p.group === undefined ? {} : { group: p.group.value }),
      ...described(p),
      type: { value: p.type.value, ...xEvidence(p.type.provenance) },
    }));
}

/** JSON Schema 2020-12 with x-archaeologist on every node (SPEC F8). */
function schema(
  n: SchemaNode,
  side: "request" | "response",
  ctx: ViewContext,
  extra: JsonObject = {},
): JsonObject {
  const evidence = {
    ...xEvidence(n.evidence),
    ...extra,
    ...(n.notes.length > 0 ? { notes: [...n.notes] } : {}),
    ...(n.withheld === undefined ? {} : { withheld: n.withheld }),
  };
  if (n.kind === "any") return { "x-archaeologist": evidence };
  if (n.kind === "oneOf")
    return {
      oneOf: (n.branches ?? []).map((b) => schema(b, side, ctx)),
      "x-archaeologist": evidence,
    };
  let properties: Record<string, unknown> | undefined;
  const names = new Map<string, string>();
  if (n.properties !== undefined) {
    properties = record();
    for (const [raw, p] of n.properties) {
      const name = safeToken(raw, ctx, `${side}.body`);
      if (name in properties) continue; // two names redacted to the same text: keep the first
      names.set(raw, name);
      properties[name] = schema(p.node, side, ctx, {
        presence: { present: p.present, of: p.of },
        ...(p.requiredWithheld ? { requiredWithheld: true } : {}),
      });
    }
  }
  const required = (n.required ?? []).flatMap((raw) => {
    const name = names.get(raw);
    return name === undefined ? [] : [name];
  });
  return {
    type: n.type,
    ...(properties === undefined ? {} : { properties }),
    ...(required.length > 0 ? { required } : {}),
    ...(n.items === undefined ? {} : { items: schema(n.items, side, ctx) }),
    "x-archaeologist": evidence,
  };
}

/** A content map for groups of one direction (and status): media type → media type object. */
export function content(groups: readonly SchemaGroup[], ctx: ViewContext): JsonObject | undefined {
  if (groups.length === 0) return undefined;
  const out = record();
  for (const g of groups) {
    // No declared content type: "*/*" (any media type) is the weakest key OpenAPI offers.
    const key =
      g.mediaType === undefined ? "*/*" : safeToken(g.mediaType, ctx, `${g.direction}.body`);
    if (key in out) continue;
    out[key] = {
      ...(g.schema === undefined ? {} : { schema: schema(g.schema, g.direction, ctx) }),
      "x-archaeologist": {
        ...xEvidence(observed(g.bodies, g.entryIds as unknown as NonEmpty<EntryId>).provenance),
        bodies: g.bodies,
        kinds: g.kinds.map((k) => ({ ...k })),
        ...(g.mediaType === undefined ? { mediaType: "not declared" } : {}),
        ...(g.note === undefined ? {} : { note: g.note }),
        ...(g.sampled === undefined ? {} : { sampled: { ...g.sampled } }),
      },
    };
  }
  return out;
}
