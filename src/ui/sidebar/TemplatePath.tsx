// A path template drawn with the line grammar: each `{name}` segment is a parameter the engine
// inferred, drawn in the template's own evidence level (dashed when inferred, dotted when
// uncertain) through the Evidence component; literal segments are plain observed text, as the
// handoff rows draw them. Braces captured in a URL arrive percent-encoded (A6), so a brace pair
// here can only be a parameter the engine made. Text only: never markup.
import type { EvidenceLevel } from "../../engine/view/types";
import { Evidence } from "../primitives/Evidence";

export interface Segment {
  readonly kind: "literal" | "param";
  readonly text: string;
}

/** Splits `/a/{id}/b` on slashes; a segment that is exactly `{…}` is a parameter. Linear. */
export function templateSegments(template: string): Segment[] {
  return template
    .split("/")
    .filter((s) => s !== "")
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
}

const ELLIPSIS: Segment = { kind: "literal", text: "…" };

export function TemplatePath({ template, level, collapse = false }: Props) {
  const all = templateSegments(template);
  if (all.length === 0) return <span className="endpoint-path">/</span>;
  const first = all[0];
  const last = all.at(-1);
  const segments =
    collapse && all.length > 3 && first !== undefined && last !== undefined
      ? [first, ELLIPSIS, last]
      : all;
  return (
    <span className="endpoint-path">
      {segments.map((s, i) => (
        <span key={i}>
          /{s.kind === "param" ? <Evidence level={level}>{s.text}</Evidence> : s.text}
        </span>
      ))}
    </span>
  );
}
