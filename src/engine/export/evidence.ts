// The `x-archaeologist` evidence object (SPEC F7, F8; evidence-integrity rules 1–3): what an
// export says about one claim, derived from its provenance alone. Observed claims give their
// level, count and find numbers; inferred ones add the rule and k of n support, and their
// conflict and limit marks. Find numbers are capped by policy and the rest counted, so every
// exported item stays traceable to entries without making the file grow with the capture.
import { evidenceLevel, type Provenance } from "../model/claim.ts";
import { policy } from "../policy.ts";

export interface XEvidence {
  readonly classification: "observed" | "inferred";
  readonly indicator: string;
  /** Observed: distinct entries. Inferred: samples examined (k of n: n). */
  readonly observations: number;
  readonly rule?: string;
  readonly support?: number;
  readonly outOf?: number;
  readonly conflict?: true;
  readonly limits?: readonly string[];
  readonly findNumbers: readonly number[];
  readonly findNumbersOmitted?: number;
}

export function xEvidence(p: Provenance): XEvidence {
  const ids = p.entryIds;
  const cap = policy.export.findNumbersPerClaim;
  const find = {
    findNumbers: ids.slice(0, cap),
    ...(ids.length > cap ? { findNumbersOmitted: ids.length - cap } : {}),
  };
  const head = { classification: p.kind, indicator: evidenceLevel(p) } as const;
  if (p.kind === "observed") return { ...head, observations: ids.length, ...find };
  return {
    ...head,
    observations: p.outOf,
    rule: p.rule,
    support: p.support,
    outOf: p.outOf,
    ...(p.conflict ? { conflict: true as const } : {}),
    ...(p.limits.length > 0 ? { limits: [...p.limits] } : {}),
    ...find,
  };
}
