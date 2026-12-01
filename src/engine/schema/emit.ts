// JSON Schema from a counting summary (ADR-0006, SPEC F6 rules 1–12, C6.3). The SchemaNode tree
// keeps per-node evidence (rule F6-type: support and outOf are the samples at the node, plus the
// find numbers) and notes; toJsonSchema turns it into plain JSON Schema 2020-12, the dialect
// OpenAPI 3.1 uses. ADR-0006 option E: one type gives `type`; several give `oneOf` with one
// single-type branch per kind (null is a branch, never a type array), except integer with
// non-integer numbers, which is `number`; any oneOf is a conflict, so Uncertain. A property is
// required when present in every object at the node and the objects came from at least
// schema.minSamplesForRequired distinct bodies (A5); otherwise the requirement is withheld and the
// presence k of n is kept. An array seen only empty has no `items`. Limits label the node and make
// it Uncertain: any value cut by the depth limit makes the whole node `{}` (so every examined
// sample stays valid); partial arrays and truncated objects keep what was examined and are never
// closed. Nothing else is inferred: no format, enum, bounds, references or additionalProperties.
// Recursion follows the summary, whose depth is capped by schema.maxDepth.
import { inferred, type Claim, type Provenance } from "../model/claim.ts";
import type { LimitCode } from "../model/diagnostic.ts";
import type { EntryId } from "../model/ids.ts";
import { policy } from "../policy.ts";
import type { TypeSummary } from "./summary.ts";

export type JsonType = "null" | "boolean" | "integer" | "number" | "string" | "object" | "array";
export type SchemaNote =
  "depth limit reached" | "partial array" | "properties truncated" | "keys withheld";

export interface PropertyNode {
  readonly node: SchemaNode;
  /** Objects at the parent node that had this property, of all objects there. */
  readonly present: number;
  readonly of: number;
  /** Rule F6-required: support = present, outOf = objects, find numbers = the objects' bodies. */
  readonly required: Claim<boolean>;
  /** Present in every object but from fewer than minSamplesForRequired bodies (A5). */
  readonly requiredWithheld: boolean;
}

export interface SchemaNode {
  /** `any` is the unconstrained schema `{}` (no samples, or a depth cut). */
  readonly kind: "any" | "type" | "oneOf";
  readonly type?: JsonType;
  readonly branches?: readonly SchemaNode[];
  /** Sorted by name (code units); a Map, since names are capture keys. */
  readonly properties?: ReadonlyMap<string, PropertyNode>;
  readonly required?: readonly string[];
  readonly items?: SchemaNode;
  readonly withheld?: number;
  readonly notes: readonly SchemaNote[];
  readonly evidence: Provenance;
}

type Kind = readonly [JsonType, number];

function kindsOf(s: TypeSummary): Kind[] {
  const c = s.counts;
  const numeric: Kind[] =
    c.number > 0
      ? [["number", c.integer + c.number]]
      : c.integer > 0
        ? [["integer", c.integer]]
        : [];
  const all: Kind[] = [
    ["null", c.null],
    ["boolean", c.boolean],
    ...numeric,
    ["string", c.string],
    ["object", s.object?.count ?? 0],
    ["array", s.array?.count ?? 0],
  ];
  return all.filter(([, n]) => n > 0);
}

const evidence = (
  support: number,
  outOf: number,
  entryIds: readonly EntryId[],
  limits: readonly LimitCode[],
  conflict = false,
) => inferred(null, { rule: "F6-type", support, outOf, entryIds, conflict, limits }).provenance;

const unionSorted = (a: readonly EntryId[], b: readonly EntryId[]): EntryId[] =>
  [...new Set([...a, ...b])].sort((x, y) => x - y);

const limitsOf = (p: Provenance): readonly LimitCode[] => (p.kind === "inferred" ? p.limits : []);

/** One single-type schema for `type` at this summary node. */
function branch(s: TypeSummary, type: JsonType, count: number, min: number): SchemaNode {
  const notes: SchemaNote[] = [];
  const limits: LimitCode[] = [];
  let ids: readonly EntryId[] = [];
  let extra: Partial<SchemaNode> = {};
  const o = s.object;
  const a = s.array;
  if (type === "object" && o !== undefined) {
    ids = o.bodies;
    const properties = new Map<string, PropertyNode>();
    const required: string[] = [];
    for (const [name, p] of o.properties) {
      const all = p.present === o.count;
      const enough = o.bodies.length >= min;
      if (all && enough) required.push(name);
      properties.set(name, {
        node: emitSchema(p.summary),
        present: p.present,
        of: o.count,
        required: inferred(all && enough, {
          rule: "F6-required",
          support: p.present,
          outOf: o.count,
          entryIds: o.bodies,
        }),
        requiredWithheld: all && !enough,
      });
    }
    if (o.truncated) {
      notes.push("properties truncated");
      limits.push("limit-properties");
    }
    if (o.withheld > 0) notes.push("keys withheld");
    extra = {
      ...(properties.size > 0 ? { properties } : {}),
      ...(required.length > 0 ? { required } : {}),
      ...(o.withheld > 0 ? { withheld: o.withheld } : {}),
    };
  } else if (type === "array" && a !== undefined) {
    ids = a.bodies;
    if (a.partial > 0) {
      notes.push("partial array");
      limits.push("limit-array-elements");
    }
    if (a.items !== undefined) extra = { items: emitSchema(a.items) };
  } else if (type === "number") {
    // integer with number is number (rule 11): the bodies of both kinds.
    ids = unionSorted(s.scalarBodies.integer, s.scalarBodies.number);
  } else if (type !== "object" && type !== "array") {
    ids = s.scalarBodies[type];
  }
  return { kind: "type", type, ...extra, notes, evidence: evidence(count, s.samples, ids, limits) };
}

/** The schema node for a summary; `min` defaults to policy.schema.minSamplesForRequired. */
export function emitSchema(s: TypeSummary, min = policy.schema.minSamplesForRequired): SchemaNode {
  if (s.samples === 0) return { kind: "any", notes: [], evidence: evidence(0, 0, [], []) };
  if (s.deep > 0) {
    return {
      kind: "any",
      notes: ["depth limit reached"],
      evidence: evidence(s.samples, s.samples, s.entryIds, ["limit-depth"]),
    };
  }
  const branches = kindsOf(s).map(([type, n]) => branch(s, type, n, min));
  const [only] = branches;
  if (branches.length === 1 && only !== undefined) {
    return {
      ...only,
      evidence: evidence(s.samples, s.samples, s.entryIds, limitsOf(only.evidence)),
    };
  }
  const limits = [...new Set(branches.flatMap((b) => limitsOf(b.evidence)))];
  return {
    kind: "oneOf",
    branches,
    notes: [],
    evidence: evidence(s.samples, s.samples, s.entryIds, limits, true),
  };
}

export type JsonSchema = { readonly [keyword: string]: unknown };

/**
 * Plain JSON Schema 2020-12 for a node. `properties` is a null-prototype object filled by
 * assignment, so a capture key such as "__proto__" becomes an own, enumerable property.
 */
export function toJsonSchema(n: SchemaNode): JsonSchema {
  if (n.kind === "any") return {};
  if (n.kind === "oneOf") return { oneOf: (n.branches ?? []).map(toJsonSchema) };
  let properties: Record<string, JsonSchema> | undefined;
  if (n.properties !== undefined) {
    properties = Object.create(null) as Record<string, JsonSchema>;
    for (const [name, p] of n.properties) properties[name] = toJsonSchema(p.node);
  }
  return {
    type: n.type,
    ...(properties === undefined ? {} : { properties }),
    ...(n.required === undefined ? {} : { required: [...n.required] }),
    ...(n.items === undefined ? {} : { items: toJsonSchema(n.items) }),
  };
}
