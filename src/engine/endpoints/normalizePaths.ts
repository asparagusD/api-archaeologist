// Path templates from observed paths (SPEC Feature 2, ADR-0005, ADR-0013, A6, A11, A19). Within
// one origin and method, applied once in this order: N1 and N2 on one sample; N4 where 2+ distinct
// values of one sub-kind occur at a position whose other segments are identical after N1/N2; N3
// on the last segment where 2+ distinct all-digit values occur with the other segments identical
// after N1, N2 and N4. A weak candidate left literal carries a "possibly dynamic" note. Every
// decision counts distinct values, and the output is sorted, so entry order never matters.
// Placeholders are named {id}, {id2}, ... left to right (A6: never from neighbouring segments).
// Every original path is kept with its find numbers (constraint 6). Raw values: worker only.
import { inferred, observed, type Claim, type NonEmpty } from "../model/claim.ts";
import type { EntryId } from "../model/ids.ts";
import { policy, type NormalizePolicy } from "../policy.ts";
import {
  classifySegment,
  isStrong,
  type SegmentClass,
  type SegmentRule,
} from "./segmentPatterns.ts";

export interface PathSample {
  readonly entryId: EntryId;
  /** `originKey` of the request's origin. */
  readonly origin: string;
  readonly method: string;
  readonly path: string;
  readonly segments: readonly string[];
}

export type TemplateSegment =
  | { readonly kind: "literal"; readonly text: string; readonly possiblyDynamic?: "N3" | "N4" }
  | {
      readonly kind: "param";
      readonly name: string;
      /** Rules that made this position a parameter, sorted. */
      readonly rules: readonly SegmentRule[];
      /** Distinct observed values at this position. */
      readonly distinct: number;
    };

export interface Template {
  readonly segments: readonly TemplateSegment[];
  /** Every rule used by any placeholder, sorted; empty for an all-literal template. */
  readonly rules: readonly SegmentRule[];
}

export interface PathTemplate {
  readonly origin: string;
  readonly method: string;
  /** Observed when all literal, else inferred by `F2-template` with n of n entries. */
  readonly template: Claim<Template>;
  /** Every original path, sorted, with its sorted find numbers. */
  readonly originalPaths: ReadonlyMap<string, readonly EntryId[]>;
  readonly entryIds: readonly EntryId[];
}

interface Path {
  readonly sample: PathSample;
  readonly classes: readonly SegmentClass[];
  readonly entryIds: EntryId[];
  /** The rule that made each position a parameter, or null. */
  readonly params: (SegmentRule | null)[];
}

const cmp = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);
const sorted = <T extends string>(xs: Iterable<T>): T[] => [...new Set(xs)].sort(cmp);

/** Grouping key of `path` with position `except` and every parameter position masked. */
function siblingKey(p: Path, except: number): string {
  const view = p.sample.segments.map((s, i) => (i === except || p.params[i] !== null ? null : s));
  return JSON.stringify([p.sample.origin, p.sample.method, view]);
}

/** Positions of `kinds` decided by counting distinct values per sibling group. */
function applySiblingRule(
  paths: readonly Path[],
  rule: SegmentRule,
  positions: (p: Path) => number[],
  subKind: (c: SegmentClass) => string | undefined,
  minDistinct: number,
): void {
  const groups = new Map<string, Map<string, Set<string>>>();
  const decide: [Path, number, string][] = [];
  for (const p of paths) {
    for (const i of positions(p)) {
      const kind = subKind(p.classes[i] as SegmentClass);
      if (kind === undefined) continue;
      const key = `${i}:${siblingKey(p, i)}`;
      const byKind = groups.get(key) ?? new Map<string, Set<string>>();
      groups.set(key, byKind);
      const values = byKind.get(kind) ?? new Set<string>();
      byKind.set(kind, values);
      values.add(p.sample.segments[i] as string);
      decide.push([p, i, key]);
    }
  }
  // All decisions read the counts after every path was seen, then apply at once.
  const hits = decide.filter(([, , key]) => {
    const byKind = groups.get(key) as Map<string, Set<string>>;
    const [only] = byKind.values();
    return byKind.size === 1 && only !== undefined && only.size >= minDistinct;
  });
  // A position that is already a parameter keeps the rule that made it one.
  for (const [p, i] of hits) if (p.params[i] === null) p.params[i] = rule;
}

function toTemplate(group: readonly Path[]): PathTemplate {
  const first = group[0] as Path;
  let n = 0;
  const segments: TemplateSegment[] = first.sample.segments.map((text, i) => {
    const rules = sorted(group.map((p) => p.params[i]).filter((r): r is SegmentRule => r !== null));
    if (rules.length === 0) {
      const weak = (first.classes[i] as SegmentClass).ruleId;
      return weak === "N3" || weak === "N4"
        ? { kind: "literal", text, possiblyDynamic: weak }
        : { kind: "literal", text };
    }
    n++;
    const distinct = new Set(group.map((p) => p.sample.segments[i])).size;
    return { kind: "param", name: n === 1 ? "id" : `id${n}`, rules, distinct };
  });
  const entryIds = group.flatMap((p) => p.entryIds).sort((a, b) => a - b);
  const originalPaths = new Map(
    [...group]
      .sort((a, b) => cmp(a.sample.path, b.sample.path))
      .map((p) => [p.sample.path, [...p.entryIds].sort((a, b) => a - b)] as const),
  );
  const rules = sorted(segments.flatMap((s) => (s.kind === "param" ? s.rules : [])));
  const value: Template = { segments, rules };
  const template =
    rules.length === 0
      ? observed(value, entryIds as unknown as NonEmpty<EntryId>)
      : inferred(value, {
          rule: "F2-template",
          support: entryIds.length,
          outOf: entryIds.length,
          entryIds,
        });
  return {
    origin: first.sample.origin,
    method: first.sample.method,
    template,
    originalPaths,
    entryIds,
  };
}

/** A6: braces in literal text are percent-encoded so captured text never reads as a placeholder. */
export function templateText(segments: readonly TemplateSegment[]): string {
  const text = (s: TemplateSegment) =>
    s.kind === "param" ? `{${s.name}}` : s.text.replaceAll("{", "%7B").replaceAll("}", "%7D");
  return `/${segments.map(text).join("/")}`;
}

export function normalizePaths(
  samples: readonly PathSample[],
  rules: NormalizePolicy = policy.normalize,
): PathTemplate[] {
  const byPath = new Map<string, Path>();
  for (const sample of samples) {
    const key = JSON.stringify([sample.origin, sample.method, sample.path]);
    const known = byPath.get(key);
    if (known !== undefined) {
      known.entryIds.push(sample.entryId);
      continue;
    }
    const classes = sample.segments.map((s) => classifySegment(s, rules));
    const params = classes.map((c) => (isStrong(c) ? c.ruleId : null));
    byPath.set(key, { sample, classes, entryIds: [sample.entryId], params });
  }
  const paths = [...byPath.values()];
  const n4Kind = (c: SegmentClass) => (c.ruleId === "N4" ? c.kind : undefined);
  const digits = (c: SegmentClass) =>
    c.kind === "short-integer" || c.kind === "long-integer" ? "digits" : undefined;
  applySiblingRule(paths, "N4", (p) => p.classes.map((_, i) => i), n4Kind, rules.n4MinDistinct);
  applySiblingRule(paths, "N3", (p) => [p.classes.length - 1], digits, rules.n3MinDistinct);

  const groups = new Map<string, Path[]>();
  for (const p of paths) {
    const key = JSON.stringify([
      p.sample.origin,
      p.sample.method,
      p.sample.segments.map((s, i) => (p.params[i] === null ? s : null)),
    ]);
    const group = groups.get(key);
    if (group === undefined) groups.set(key, [p]);
    else group.push(p);
  }
  return [...groups.entries()]
    .map(([key, group]) => ({ key, t: toTemplate(group) }))
    .sort(
      (a, b) =>
        cmp(a.t.origin, b.t.origin) ||
        cmp(templateText(a.t.template.value.segments), templateText(b.t.template.value.segments)) ||
        cmp(a.t.method, b.t.method) ||
        cmp(a.key, b.key),
    )
    .map(({ t }) => t);
}
