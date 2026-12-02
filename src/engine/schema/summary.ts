// The counting summary schemas are emitted from (ADR-0006, DATA_MODEL "TypeSummary", C6.2). It
// keeps counts and find numbers, never values, so a secret's type is usable without its content.
// summarize builds one body's summary with an explicit stack (no recursion over capture data);
// merge combines two summaries; empty() is its neutral element. merge is commutative and
// associative, so the fold does not depend on sample order (tests/property/summary.test.ts):
// counts add, find numbers are sorted unions, property maps are kept sorted by name. Each kind
// keeps the find numbers of the bodies that had it (scalarBodies, object and array bodies), so
// a oneOf branch can name its own bodies (C7.5 traceability).
// Limits (policy.schema): values deeper than maxDepth are counted in `deep` and not examined;
// maxArrayElements elements are examined per array (`partial` counts the arrays cut); an object
// keeps the maxProperties names that sort first by UTF-16 code unit, so the kept names and their
// counts are exact whatever the order (top-k of a union = top-k of the top-ks), and is marked
// truncated. Secret-shaped keys (ADR-0016) are withheld before the cap and only counted.
import type { EntryId } from "../model/ids.ts";
import { policy } from "../policy.ts";
import { detectSecretValue } from "../redact/valuePatterns.ts";

export interface SummaryLimits {
  readonly maxDepth: number;
  readonly maxArrayElements: number;
  readonly maxProperties: number;
}

export interface ScalarCounts {
  readonly null: number;
  readonly boolean: number;
  readonly integer: number;
  readonly number: number;
  readonly string: number;
}

export interface PropertySummary {
  /** Objects at this node that had the property (null values count as present). */
  readonly present: number;
  readonly summary: TypeSummary;
}

export interface ObjectSummary {
  readonly count: number;
  /** Distinct find numbers the objects came from: one body with many objects is one body (A5). */
  readonly bodies: readonly EntryId[];
  readonly truncated: boolean;
  /** Secret-shaped keys withheld (ADR-0016), counted per occurrence. */
  readonly withheld: number;
  /** Sorted by name (code units); a Map, since names are capture keys. */
  readonly properties: ReadonlyMap<string, PropertySummary>;
}

export interface ArraySummary {
  readonly count: number;
  /** Distinct find numbers the arrays came from. */
  readonly bodies: readonly EntryId[];
  readonly empty: number;
  /** Arrays longer than maxArrayElements: only their first elements were examined. */
  readonly partial: number;
  /** Absent when every array was empty (SPEC F6 rule 12). */
  readonly items?: TypeSummary;
}

export interface TypeSummary {
  /** Values seen at this node, `deep` ones included. */
  readonly samples: number;
  readonly entryIds: readonly EntryId[];
  readonly counts: ScalarCounts;
  /** Per scalar kind, the distinct find numbers of the bodies that had it (empty when count 0). */
  readonly scalarBodies: ScalarBodies;
  /** Values beyond maxDepth, not examined. */
  readonly deep: number;
  readonly object?: ObjectSummary;
  readonly array?: ArraySummary;
}

export type ScalarBodies = { readonly [K in keyof ScalarCounts]: readonly EntryId[] };

const ZERO: ScalarCounts = Object.freeze({ null: 0, boolean: 0, integer: 0, number: 0, string: 0 });
const KINDS = Object.keys(ZERO) as (keyof ScalarCounts)[];
const NO_BODIES: ScalarBodies = Object.freeze({
  null: [],
  boolean: [],
  integer: [],
  number: [],
  string: [],
});
const EMPTY: TypeSummary = Object.freeze({
  samples: 0,
  entryIds: [],
  counts: ZERO,
  scalarBodies: NO_BODIES,
  deep: 0,
});

export const empty = (): TypeSummary => EMPTY;

const byCodeUnit = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

// ---- one body ----

interface Builder {
  samples: number;
  counts: { -readonly [K in keyof ScalarCounts]: number };
  deep: number;
  object?: {
    count: number;
    withheld: number;
    truncated: boolean;
    props: Map<string, { present: number; node: Builder }>;
  };
  array?: { count: number; empty: number; partial: number; items?: Builder };
}

const builder = (): Builder => ({ samples: 0, counts: { ...ZERO }, deep: 0 });

function freeze(b: Builder, id: EntryId, limits: SummaryLimits): TypeSummary {
  const ids = [id];
  let object: ObjectSummary | undefined;
  if (b.object !== undefined) {
    const names = [...b.object.props.keys()].sort(byCodeUnit);
    const kept = names.slice(0, limits.maxProperties);
    const properties = new Map<string, PropertySummary>();
    for (const name of kept) {
      const p = b.object.props.get(name);
      if (p !== undefined)
        properties.set(name, { present: p.present, summary: freeze(p.node, id, limits) });
    }
    object = {
      count: b.object.count,
      bodies: ids,
      truncated: b.object.truncated || names.length > kept.length,
      withheld: b.object.withheld,
      properties,
    };
  }
  const a = b.array;
  return {
    samples: b.samples,
    entryIds: ids,
    counts: { ...b.counts },
    scalarBodies: Object.fromEntries(
      KINDS.map((k) => [k, b.counts[k] > 0 ? ids : []]),
    ) as unknown as ScalarBodies,
    deep: b.deep,
    ...(object === undefined ? {} : { object }),
    ...(a === undefined
      ? {}
      : {
          array: {
            count: a.count,
            bodies: ids,
            empty: a.empty,
            partial: a.partial,
            ...(a.items === undefined ? {} : { items: freeze(a.items, id, limits) }),
          },
        }),
  };
}

/** One body's summary. The walk is iterative; its depth is bounded by `limits.maxDepth`. */
export function summarize(
  value: unknown,
  entryId: EntryId,
  limits: SummaryLimits = policy.schema,
): TypeSummary {
  const root = builder();
  const stack: [Builder, unknown, number][] = [[root, value, 1]];
  for (let top = stack.pop(); top !== undefined; top = stack.pop()) {
    const [node, v, depth] = top;
    node.samples++;
    if (depth > limits.maxDepth) {
      node.deep++;
    } else if (v === null) {
      node.counts.null++;
    } else if (typeof v === "boolean") {
      node.counts.boolean++;
    } else if (typeof v === "number") {
      if (Number.isInteger(v)) node.counts.integer++;
      else node.counts.number++;
    } else if (typeof v === "string") {
      node.counts.string++;
    } else if (Array.isArray(v)) {
      const a = (node.array ??= { count: 0, empty: 0, partial: 0 });
      a.count++;
      if (v.length === 0) a.empty++;
      if (v.length > limits.maxArrayElements) a.partial++;
      const n = Math.min(v.length, limits.maxArrayElements);
      if (n > 0) {
        const items = (a.items ??= builder());
        for (let i = n - 1; i >= 0; i--) stack.push([items, v[i] as unknown, depth + 1]);
      }
    } else if (typeof v === "object") {
      const o = (node.object ??= { count: 0, withheld: 0, truncated: false, props: new Map() });
      o.count++;
      const names: string[] = [];
      for (const k of Object.keys(v)) {
        if (detectSecretValue(k) === undefined) names.push(k);
        else o.withheld++;
      }
      names.sort(byCodeUnit);
      if (names.length > limits.maxProperties) o.truncated = true;
      for (const k of names.slice(0, limits.maxProperties)) {
        let p = o.props.get(k);
        if (p === undefined) o.props.set(k, (p = { present: 0, node: builder() }));
        p.present++;
        // Own data properties only: JSON.parse defines "__proto__" as one, shadowing the accessor.
        stack.push([p.node, (v as Record<string, unknown>)[k], depth + 1]);
      }
    }
  }
  return freeze(root, entryId, limits);
}

// ---- merge ----

function unionIds(a: readonly EntryId[], b: readonly EntryId[]): EntryId[] {
  const out: EntryId[] = [];
  let i = 0;
  let j = 0;
  while (i < a.length || j < b.length) {
    const x = a[i];
    const y = b[j];
    const next = y === undefined || (x !== undefined && x <= y) ? x : y;
    if (next === undefined) break;
    if (next === x) i++;
    if (next === y) j++;
    out.push(next);
  }
  return out;
}

function mergeObjects(a: ObjectSummary, b: ObjectSummary, limits: SummaryLimits): ObjectSummary {
  const names = [...new Set([...a.properties.keys(), ...b.properties.keys()])].sort(byCodeUnit);
  const kept = names.slice(0, limits.maxProperties);
  const properties = new Map<string, PropertySummary>();
  for (const name of kept) {
    const x = a.properties.get(name);
    const y = b.properties.get(name);
    properties.set(name, {
      present: (x?.present ?? 0) + (y?.present ?? 0),
      summary: merge(x?.summary ?? EMPTY, y?.summary ?? EMPTY, limits),
    });
  }
  return {
    count: a.count + b.count,
    bodies: unionIds(a.bodies, b.bodies),
    truncated: a.truncated || b.truncated || names.length > kept.length,
    withheld: a.withheld + b.withheld,
    properties,
  };
}

function mergeArrays(a: ArraySummary, b: ArraySummary, limits: SummaryLimits): ArraySummary {
  const items =
    a.items === undefined
      ? b.items
      : b.items === undefined
        ? a.items
        : merge(a.items, b.items, limits);
  return {
    count: a.count + b.count,
    bodies: unionIds(a.bodies, b.bodies),
    empty: a.empty + b.empty,
    partial: a.partial + b.partial,
    ...(items === undefined ? {} : { items }),
  };
}

/** Commutative and associative; empty() is neutral. Recursion is bounded by the summaries' depth cap. */
export function merge(
  a: TypeSummary,
  b: TypeSummary,
  limits: SummaryLimits = policy.schema,
): TypeSummary {
  if (a.samples === 0) return b;
  if (b.samples === 0) return a;
  const object =
    a.object === undefined
      ? b.object
      : b.object === undefined
        ? a.object
        : mergeObjects(a.object, b.object, limits);
  const array =
    a.array === undefined
      ? b.array
      : b.array === undefined
        ? a.array
        : mergeArrays(a.array, b.array, limits);
  const c = a.counts;
  const d = b.counts;
  return {
    samples: a.samples + b.samples,
    entryIds: unionIds(a.entryIds, b.entryIds),
    counts: {
      null: c.null + d.null,
      boolean: c.boolean + d.boolean,
      integer: c.integer + d.integer,
      number: c.number + d.number,
      string: c.string + d.string,
    },
    scalarBodies: Object.fromEntries(
      KINDS.map((k) => [k, unionIds(a.scalarBodies[k], b.scalarBodies[k])]),
    ) as unknown as ScalarBodies,
    deep: a.deep + b.deep,
    ...(object === undefined ? {} : { object }),
    ...(array === undefined ? {} : { array }),
  };
}
