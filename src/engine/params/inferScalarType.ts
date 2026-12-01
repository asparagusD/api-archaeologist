// Scalar type of one parameter from its observed string values (SPEC Feature 4, A16, A23,
// ADR-0015): integer, number or boolean only when every value matches that grammar strictly and
// the values come from at least `params.minSamplesForType` distinct entries; otherwise string, the
// weaker claim (constraint 2). A type withheld for lack of entries carries `limit-type-samples`,
// so it is Uncertain at any threshold and distinguishable from text. Mixed kinds widen to string
// with a conflict. Values are read with linear scans, never regexes, and never copied out.
import { inferred, type Claim, type NonEmpty } from "../model/claim.ts";
import type { LimitCode } from "../model/diagnostic.ts";
import type { EntryId } from "../model/ids.ts";
import { policy } from "../policy.ts";

export type ScalarType = "integer" | "number" | "boolean" | "string";

/** One distinct observed value and the entries it was seen in. */
export interface ObservedValue {
  readonly value: string;
  readonly entryIds: NonEmpty<EntryId>;
}

const isDigit = (c: number) => c >= 48 && c <= 57;

/** End of a run of digits starting at `i`. */
function digitsFrom(s: string, i: number): number {
  while (i < s.length && isDigit(s.charCodeAt(i))) i++;
  return i;
}

/** `true` or `false` in any ASCII case, compared without locale. */
function isBoolean(s: string): boolean {
  const word = s.length === 4 ? "true" : s.length === 5 ? "false" : "";
  if (word === "") return false;
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    const lower = c >= 65 && c <= 90 ? c + 32 : c;
    if (lower !== word.charCodeAt(i)) return false;
  }
  return true;
}

/**
 * One value's kind under A16: integer `-?(0|[1-9][0-9]*)`; number the JSON number grammar;
 * boolean `true`/`false` in any case; anything else (`007`, `+1`, ` 1`, `""`) is string.
 */
export function scalarKind(s: string): ScalarType {
  if (isBoolean(s)) return "boolean";
  let i = s.charCodeAt(0) === 45 ? 1 : 0; // -
  if (i >= s.length || !isDigit(s.charCodeAt(i))) return "string";
  i = s.charCodeAt(i) === 48 ? i + 1 : digitsFrom(s, i); // a leading 0 stands alone
  if (i === s.length) return "integer";
  if (s.charCodeAt(i) === 46) {
    // .
    const end = digitsFrom(s, i + 1);
    if (end === i + 1) return "string";
    i = end;
  }
  if (s.charCodeAt(i) === 69 || s.charCodeAt(i) === 101) {
    // E e
    let j = i + 1;
    if (s.charCodeAt(j) === 43 || s.charCodeAt(j) === 45) j++; // + -
    const end = digitsFrom(s, j);
    if (end === j) return "string";
    i = end;
  }
  return i === s.length ? "number" : "string";
}

/** The narrowest type every observed kind fits, before the minimum-entries rule. */
function narrowest(kinds: ReadonlySet<ScalarType>): ScalarType {
  if (kinds.size === 1) return [...kinds][0] as ScalarType;
  if (kinds.size === 2 && kinds.has("integer") && kinds.has("number")) return "number";
  return "string";
}

export interface InferScalarOptions {
  /** Limits reached while collecting the values (A18 `limit-values`); they make it Uncertain. */
  readonly limits?: readonly LimitCode[];
}

/**
 * The type claim (rule F4-type). A sample is one distinct entry in which the parameter had a
 * value, so `?id=1&id=2` in one request is one sample (as A5 counts bodies, ADR-0006). Support is
 * the samples consistent with the type out of all samples; a narrower type needs every one, so
 * support equals outOf and a mix shows as a conflict instead. The list cannot be empty: a
 * parameter exists only because a value was observed (an empty one is `""`, F4).
 */
export function inferScalarType(
  values: NonEmpty<ObservedValue>,
  options: InferScalarOptions = {},
): Claim<ScalarType> {
  if (values.length === 0) throw new RangeError("a type needs at least one observed value");
  const kinds = new Set<ScalarType>();
  const entries = new Set<EntryId>();
  for (const { value, entryIds } of values) {
    kinds.add(scalarKind(value));
    for (const id of entryIds) entries.add(id);
  }
  const samples = entries.size;
  const fit = narrowest(kinds);
  const withheld = fit !== "string" && samples < policy.params.minSamplesForType;
  const limits: LimitCode[] = [
    ...(options.limits ?? []),
    ...(withheld ? ["limit-type-samples" as const] : []),
  ];
  return inferred(withheld ? "string" : fit, {
    rule: "F4-type",
    support: samples,
    outOf: samples,
    entryIds: [...entries],
    conflict: fit === "string" && kinds.size > 1,
    limits,
  });
}
