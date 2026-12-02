// A path template drawn with the line grammar: each `{name}` segment is a parameter the engine
// inferred, drawn in the template's own evidence level (dashed when inferred, dotted when
// uncertain) through the Evidence component; literal segments are plain observed text, as the
// handoff rows draw them. A literal the engine flags as possibly dynamic (N3, N4 without sibling
// evidence) is drawn dotted, as Uncertain. Braces captured in a URL arrive percent-encoded (A6),
// so a brace pair here can only be a parameter the engine made. Text only: never markup. The
// engine's withheld placeholders are drawn hatched, with their word (C10.7i).
import type { EvidenceLevel } from "../../engine/view/types";
import { Evidence, Withheld, type RedactedLabel } from "../primitives/Evidence";

/** The engine's placeholders for withheld values in a path (SPEC §5.2, ADR-0009). */
const WITHHELD = /(\[REDACTED\]|REDACTED-\d+)/;

/** Path text with its withheld placeholders drawn as Withheld marks (C10.7i). */
export function PathText({ text }: { text: string }) {
  if (!WITHHELD.test(text)) return text;
  return text
    .split(WITHHELD)
    .map((part, i) =>
      i % 2 === 1 ? <Withheld key={i} label={part as RedactedLabel} /> : part === "" ? null : part,
    );
}

export interface Segment {
  readonly kind: "literal" | "param";
  readonly text: string;
}

/** Splits `/a/{id}/b` on slashes, keeping empty segments so indexes match the engine's; a
 *  segment that is exactly `{…}` is a parameter. Linear. */
export function templateSegments(template: string): Segment[] {
  if (template === "/" || template === "") return [];
  return template
    .split("/")
    .slice(1)
    .map((text) =>
      text.length >= 2 &&
      text.startsWith("{") &&
      text.endsWith("}") &&
      !text.slice(1, -1).includes("{")
        ? { kind: "param" as const, text }
        : { kind: "literal" as const, text },
    );
}

interface Props {
  template: string;
  level: EvidenceLevel;
  /** Above three segments, show the first and the last with "…" between (list rows). */
  collapse?: boolean;
  /** Indexes of literal segments that may be dynamic (EndpointRow.dynamicSegments). */
  dynamic?: readonly number[];
}

type Placed = Segment & { readonly index: number | null };

export function TemplatePath({ template, level, collapse = false, dynamic = [] }: Props) {
  const all: Placed[] = templateSegments(template).map((s, index) => ({ ...s, index }));
  if (all.length === 0) return <span className="endpoint-path">/</span>;
  const first = all[0];
  const last = all.at(-1);
  const segments: Placed[] =
    collapse && all.length > 3 && first !== undefined && last !== undefined
      ? [first, { kind: "literal", text: "…", index: null }, last]
      : all;
  return (
    <span className="endpoint-path">
      {segments.map((s, i) => (
        <span key={i}>
          /
          {s.kind === "param" ? (
            <Evidence level={level}>{s.text}</Evidence>
          ) : s.index !== null && dynamic.includes(s.index) ? (
            <Evidence level="Uncertain">
              <PathText text={s.text} />
            </Evidence>
          ) : (
            <PathText text={s.text} />
          )}
        </span>
      ))}
    </span>
  );
}
