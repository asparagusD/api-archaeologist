// Claims and provenance (DATA_MODEL "Provenance and claims", evidence-integrity rules 1–3). A Claim
// cannot exist without provenance, an observation cannot exist without a find number, and the
// evidence level is derived from provenance by the DATA_MODEL table, never stored or scored.
import type { LimitCode } from "./diagnostic.ts";
import type { EntryId } from "./ids.ts";

export type NonEmpty<T> = readonly [T, ...T[]];

/** Traffic class rules (A3, C4.2); `A3-default` labels an entry no other rule matched. */
export type TrafficRule =
  | "A3-websocket"
  | "A3-preflight"
  | "A3-graphql"
  | "A3-no-response"
  | "A3-resource-api"
  | "A3-json-response"
  | "A3-json-request"
  | "A3-resource-static"
  | "A3-static-media"
  | "A3-static-extension"
  | "A3-default";

/** Rules that may produce an inference; later chunks add theirs here. */
/** `F2-template`: a path template whose placeholders came from the N rules it lists (C4.4). */
/** `F6-type`: a schema node's type from the samples at that node (C6.3). */
/** `F5-json-sniff`: a body declared as plain text parsed as a JSON object or array (C6.1). */
/** `A21-header-group`: a header grouped as standard (set by the browser) or application-specific. */
export type RuleId =
  | "N1"
  | "N2"
  | "N3"
  | "N4"
  | "F2-template"
  | TrafficRule
  | "F4-type"
  | "F5-json-sniff"
  | "A21-header-group"
  | "F6-type"
  | "F6-required";

export type Provenance =
  | { readonly kind: "observed"; readonly entryIds: NonEmpty<EntryId> }
  | {
      readonly kind: "inferred";
      readonly rule: RuleId;
      /** Samples consistent with the claim. */
      readonly support: number;
      /** Samples examined. */
      readonly outOf: number;
      readonly entryIds: readonly EntryId[];
      readonly conflict: boolean;
      readonly limits: readonly LimitCode[];
    };

export interface Claim<T> {
  readonly value: T;
  readonly provenance: Provenance;
}

export type EvidenceLevel =
  "Observed once" | "Observed multiple times" | "Inferred from multiple samples" | "Uncertain";

/** Distinct values in ascending order, so every output can be diffed (evidence-integrity rule 6). */
function sortedSet<T extends number | string>(values: readonly T[]): T[] {
  return [...new Set(values)].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
}

export function observed<T>(value: T, entryIds: NonEmpty<EntryId>): Claim<T> {
  const [first, ...rest] = sortedSet(entryIds);
  if (first === undefined) throw new RangeError("an observation needs a find number");
  return { value, provenance: { kind: "observed", entryIds: [first, ...rest] } };
}

export interface InferredInput {
  readonly rule: RuleId;
  readonly support: number;
  readonly outOf: number;
  readonly entryIds: readonly EntryId[];
  readonly conflict?: boolean;
  readonly limits?: readonly LimitCode[];
}

export function inferred<T>(value: T, input: InferredInput): Claim<T> {
  const { rule, support, outOf } = input;
  if (!Number.isSafeInteger(support) || !Number.isSafeInteger(outOf) || support < 0) {
    throw new RangeError("support and outOf must be non-negative safe integers");
  }
  if (support > outOf) throw new RangeError("support cannot exceed outOf");
  return {
    value,
    provenance: {
      kind: "inferred",
      rule,
      support,
      outOf,
      entryIds: sortedSet(input.entryIds),
      conflict: input.conflict ?? false,
      limits: sortedSet(input.limits ?? []),
    },
  };
}

/** The DATA_MODEL derivation table, first match wins. Observations count distinct find numbers. */
export function evidenceLevel(provenance: Provenance): EvidenceLevel {
  if (provenance.kind === "observed") {
    return new Set(provenance.entryIds).size === 1 ? "Observed once" : "Observed multiple times";
  }
  if (provenance.limits.length > 0) return "Uncertain";
  if (provenance.conflict) return "Uncertain";
  if (provenance.support < 2) return "Uncertain";
  return "Inferred from multiple samples";
}
