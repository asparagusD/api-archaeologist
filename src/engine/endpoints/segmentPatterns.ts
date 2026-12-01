// What one raw path segment looks like (SPEC Feature 2, ADR-0005). A pure classifier: it names
// the segment's kind and the rule that kind could trigger, and decides nothing on its own. Only
// N1 (UUID) and N2 (long integer) are strong, applied on one sample; N4 (ULID, long hex) and N3
// (short integer) need sibling evidence, which C4.4 counts. Empty, version and file-name segments
// are never parameters. The segment is the observed text: nothing is decoded, so `%31` is not a
// digit. Patterns come from policy, are anchored, and the hand-written checks are single loops,
// so classification is linear in the segment length (untrusted-input rule 5).
import { policy, type NormalizePolicy } from "../policy.ts";

export type SegmentKind =
  | "uuid"
  | "long-integer"
  | "ulid"
  | "hex"
  | "short-integer"
  | "empty"
  | "version"
  | "file"
  | "literal";

export type SegmentRule = "N1" | "N2" | "N3" | "N4";

export interface SegmentClass {
  readonly kind: SegmentKind;
  /** The rule this kind could trigger; null for a segment never replaced by a placeholder. */
  readonly ruleId: SegmentRule | null;
}

const RULE: Readonly<Record<SegmentKind, SegmentRule | null>> = Object.freeze({
  uuid: "N1",
  "long-integer": "N2",
  ulid: "N4",
  hex: "N4",
  "short-integer": "N3",
  empty: null,
  version: null,
  file: null,
  literal: null,
});

const patterns = new WeakMap<NormalizePolicy, { uuid: RegExp; ulid: RegExp }>();

function compiled(p: NormalizePolicy): { uuid: RegExp; ulid: RegExp } {
  let c = patterns.get(p);
  if (c === undefined) {
    // Policy strings written in policy.ts, never capture text.
    c = { uuid: new RegExp(p.n1Uuid), ulid: new RegExp(p.n4Ulid) };
    patterns.set(p, c);
  }
  return c;
}

const isDigit = (c: number) => c >= 48 && c <= 57;
const isHex = (c: number) => isDigit(c) || (c >= 65 && c <= 70) || (c >= 97 && c <= 102);
const isLetter = (c: number) => (c >= 65 && c <= 90) || (c >= 97 && c <= 122);

function every(s: string, from: number, to: number, test: (c: number) => boolean): boolean {
  for (let i = from; i < to; i++) if (!test(s.charCodeAt(i))) return false;
  return true;
}

/** `v1`, `V10`, `v1.2`, `v1.2.3`: a v and up to the policy's dot-separated digit parts. */
function isVersion(s: string, p: NormalizePolicy): boolean {
  const first = s.charCodeAt(0);
  if (first !== 118 && first !== 86) return false; // v or V
  const maxLength = 1 + p.versionMaxParts * (p.versionPartMaxDigits + 1) - 1;
  if (s.length < 2 || s.length > maxLength) return false;
  const parts = s.slice(1).split(".");
  return (
    parts.length <= p.versionMaxParts &&
    parts.every(
      (part) =>
        part.length >= 1 &&
        part.length <= p.versionPartMaxDigits &&
        every(part, 0, part.length, isDigit),
    )
  );
}

/** A name, a dot, and an extension of letters and digits holding at least one letter. */
function isFileName(s: string, p: NormalizePolicy): boolean {
  const dot = s.lastIndexOf(".");
  const ext = s.length - dot - 1;
  if (dot <= 0 || ext < 1 || ext > p.extensionMaxLength) return false;
  const isAlnum = (c: number) => isDigit(c) || isLetter(c);
  return every(s, dot + 1, s.length, isAlnum) && !every(s, dot + 1, s.length, isDigit);
}

function kindOf(s: string, p: NormalizePolicy): SegmentKind {
  if (s === "") return "empty";
  const { uuid, ulid } = compiled(p);
  if (uuid.test(s)) return "uuid";
  if (every(s, 0, s.length, isDigit)) {
    return s.length >= p.n2MinDigits ? "long-integer" : "short-integer";
  }
  if (ulid.test(s)) return "ulid";
  if (
    s.length >= p.n4HexMinLength &&
    s.length <= p.n4HexMaxLength &&
    every(s, 0, s.length, isHex)
  ) {
    return "hex";
  }
  if (isVersion(s, p)) return "version";
  if (isFileName(s, p)) return "file";
  return "literal";
}

export function classifySegment(
  segment: string,
  rules: NormalizePolicy = policy.normalize,
): SegmentClass {
  const kind = kindOf(segment, rules);
  return { kind, ruleId: RULE[kind] };
}

/** N1 and N2 apply on one sample; every other kind needs siblings or is never a parameter. */
export const isStrong = (c: SegmentClass): boolean => c.ruleId === "N1" || c.ruleId === "N2";
