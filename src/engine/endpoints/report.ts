// Value-free endpoint reports for the CLI (`npm run analyze`, `--explain`; debug ladder: URL →
// segment classification → sibling evidence → naming → grouping key). Literal path segments of
// an opaque shape (the N4 shapes, a JWT, or base64url with upper case, lower case and a digit,
// padded or not; ADR-0009, A20, ADR-0014) are withheld as REDACTED-<n>, numbered by distinct
// value per report; a file name with an opaque stem keeps its extension; other
// text is printed with control and bidirectional characters made visible. Query strings,
// userinfo, headers and bodies are never printed. C5's Safe view-models replace this for the UI.
import { evidenceLevel, type Claim, type EvidenceLevel } from "../model/claim.ts";
import type { EntryId } from "../model/ids.ts";
import { policy } from "../policy.ts";
import { TRAFFIC_RULES, type TrafficRule } from "../classify/trafficClass.ts";
import type { EndpointCandidate } from "./group.ts";
import { templateText, type TemplateSegment } from "./normalizePaths.ts";
import { classifySegment } from "./segmentPatterns.ts";

/** Control, DEL, C1 and bidirectional/zero-width characters as \u{..}, so text cannot restyle a terminal. */
export function visible(text: string): string {
  let out = "";
  for (const ch of text) {
    const c = ch.codePointAt(0) as number;
    const hidden =
      c < 0x20 ||
      (c >= 0x7f && c < 0xa0) ||
      (c >= 0x200b && c <= 0x200f) ||
      (c >= 0x202a && c <= 0x202e) ||
      (c >= 0x2066 && c <= 0x2069) ||
      c === 0xfeff;
    out += hidden ? `\\u{${c.toString(16)}}` : ch;
  }
  return out;
}

const isAlnum = (c: number) =>
  (c >= 48 && c <= 57) || (c >= 65 && c <= 90) || (c >= 97 && c <= 122);

/** The body without at most `opaqueMaxPadding` trailing `=` or `%3D` (as captured, not decoded). */
function withoutPadding(s: string): string {
  let body = s;
  for (let i = 0; i < policy.redact.opaqueMaxPadding; i++) {
    if (body.endsWith("=")) body = body.slice(0, -1);
    else if (body.slice(-3).toUpperCase() === "%3D") body = body.slice(0, -3);
    else break;
  }
  return body;
}

function isOpaqueBase64url(s: string): boolean {
  const { opaqueBase64urlMinLength: min, opaqueBase64urlMaxLength: max } = policy.redact;
  const body = withoutPadding(s);
  if (body.length < min || body.length > max) return false;
  let upper = false;
  let lower = false;
  let digit = false;
  for (let i = 0; i < body.length; i++) {
    const c = body.charCodeAt(i);
    if (!isAlnum(c) && c !== 45 && c !== 95) return false; // - _
    upper ||= c >= 65 && c <= 90;
    lower ||= c >= 97 && c <= 122;
    digit ||= c >= 48 && c <= 57;
  }
  return upper && lower && digit;
}

const jwt = new RegExp(policy.redact.jwt); // a policy string, never capture text

function isOpaqueWhole(segment: string): boolean {
  const kind = classifySegment(segment).kind;
  return kind === "ulid" || kind === "hex" || jwt.test(segment) || isOpaqueBase64url(segment);
}

/** The stem of a file-name segment (ADR-0014), or undefined when the segment is not one. */
function fileStem(segment: string): string | undefined {
  if (!policy.redact.opaqueTestFileStem || classifySegment(segment).kind !== "file")
    return undefined;
  return segment.slice(0, segment.lastIndexOf("."));
}

/** How a literal segment is shown: whole, withheld whole, or withheld but for its extension. */
function opacity(segment: string): "shown" | "whole" | "stem" {
  if (isOpaqueWhole(segment)) return "whole"; // first, so a JWT's dots are never read as an extension
  const stem = fileStem(segment);
  return stem !== undefined && isOpaqueWhole(stem) ? "stem" : "shown";
}

/** True when a literal segment must be withheld, whole or but for its extension (ADR-0009, ADR-0014). */
export const isOpaque = (segment: string): boolean => opacity(segment) !== "shown";

/** Numbers withheld values by first appearance in a sorted report. */
export class Withheld {
  private readonly numbers = new Map<string, number>();
  segment(text: string): string {
    const how = opacity(text);
    if (how === "shown") return visible(text).replaceAll("{", "%7B").replaceAll("}", "%7D");
    const dot = text.lastIndexOf(".");
    const value = how === "whole" ? text : text.slice(0, dot);
    let n = this.numbers.get(value);
    if (n === undefined) {
      n = this.numbers.size + 1;
      this.numbers.set(value, n);
    }
    return how === "whole" ? `REDACTED-${n}` : `REDACTED-${n}${visible(text.slice(dot))}`;
  }
  template(segments: readonly TemplateSegment[]): string {
    return `/${segments.map((s) => (s.kind === "param" ? `{${s.name}}` : this.segment(s.text))).join("/")}`;
  }
}

const originText = (c: EndpointCandidate) => {
  const o = c.origin.value;
  return visible(`${o.scheme}://${o.host}:${o.port}`);
};

export interface EndpointRow {
  readonly id: string;
  readonly method: string;
  readonly template: string;
  readonly origin: string;
  readonly count: number;
  readonly statuses: string;
  readonly trafficClass: string;
}

export function endpointRows(
  endpoints: readonly EndpointCandidate[],
  w = new Withheld(),
): EndpointRow[] {
  return endpoints.map((c) => {
    const s = c.statuses;
    const statuses = [
      ...s.counts.map((x) => `${x.status}×${x.entryIds.length}`),
      ...(s.noResponse.length > 0 ? [`none×${s.noResponse.length}`] : []),
      ...(s.unknown.length > 0 ? [`unknown×${s.unknown.length}`] : []),
    ].join(" ");
    return {
      id: c.id,
      method: visible(c.method.value),
      template: w.template(c.template.value.segments),
      origin: originText(c),
      count: c.entryIds.length,
      statuses,
      trafficClass: c.trafficClass.value,
    };
  });
}

const isTrafficRule = (rule: string): rule is TrafficRule => Object.hasOwn(TRAFFIC_RULES, rule);

function claimText<T>(claim: Claim<T>): string {
  const p = claim.provenance;
  const level: EvidenceLevel = evidenceLevel(p);
  if (p.kind === "observed")
    return `observed in ${p.entryIds.length} ${p.entryIds.length === 1 ? "entry" : "entries"} (${level})`;
  return `inferred by ${p.rule}, ${p.support} of ${p.outOf}${p.conflict ? ", mixed" : ""} (${level})`;
}

/** `--explain "<METHOD> <path or template>"`: candidates matching the method and a raw original path or the template. */
export function explain(
  endpoints: readonly EndpointCandidate[],
  query: string,
): string[] | undefined {
  const space = query.indexOf(" ");
  if (space <= 0) return undefined;
  const method = query.slice(0, space);
  const path = query.slice(space + 1);
  const matches = endpoints.filter(
    (c) =>
      c.method.value === method &&
      (templateText(c.template.value.segments) === path || c.originalPaths.has(path)),
  );
  if (matches.length === 0) return undefined;
  const w = new Withheld();
  const ids = (list: readonly EntryId[]) => list.join(", ");
  return matches.flatMap((c) => {
    const segments = c.template.value.segments.map((s, i) => {
      if (s.kind === "param")
        return `  segment ${i + 1}  {${s.name}}  ${s.rules.join("+")}, ${s.distinct} distinct value${s.distinct === 1 ? "" : "s"}`;
      const kind = classifySegment(s.text).kind;
      const note =
        s.possiblyDynamic === undefined
          ? ""
          : `, possibly dynamic (${s.possiblyDynamic} needs ${s.possiblyDynamic === "N3" ? policy.normalize.n3MinDistinct : policy.normalize.n4MinDistinct} distinct values)`;
      return `  segment ${i + 1}  ${w.segment(s.text)}  literal, ${kind}${note}`;
    });
    const cls = c.trafficClass;
    const rule = cls.provenance.kind === "inferred" ? cls.provenance.rule : "A3-default";
    const why = isTrafficRule(rule) ? TRAFFIC_RULES[rule].explanation : rule;
    return [
      `${c.id}  ${visible(c.method.value)} ${w.template(c.template.value.segments)}  ${originText(c)}`,
      `  origin    ${claimText(c.origin)}`,
      `  template  ${claimText(c.template)}${c.template.value.rules.length > 0 ? `, rules ${c.template.value.rules.join(", ")}` : ""}`,
      ...segments,
      `  paths     ${c.originalPaths.size} original path${c.originalPaths.size === 1 ? "" : "s"}`,
      `  entries   find ${ids(c.entryIds)}`,
      `  class     ${cls.value}: ${why}; ${claimText(cls)}`,
    ];
  });
}
