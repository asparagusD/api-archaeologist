// Line-grammar wrappers (C8.3a). A mark's style follows from the claim's evidence level, never
// from the caller: Observed once / multiple times -> solid, Inferred from multiple samples ->
// dashed, Uncertain -> dotted. Withheld (a redacted value) is always the hatch with the text
// [REDACTED]; it takes no children, so a raw value can never be put inside it.
// These, Chips.tsx, Overlays.tsx (Banner) and PresencePie.tsx are the only components allowed
// to draw the grammar.
import type { ReactNode } from "react";
import type { EvidenceLevel } from "../../engine/view/types";

export type LineStyle = "observed" | "inferred" | "uncertain";

/** The one mapping from evidence level to line style (SPEC Feature 7, line grammar). */
export function lineStyleFor(level: EvidenceLevel): LineStyle {
  switch (level) {
    case "Observed once":
    case "Observed multiple times":
      return "observed";
    case "Inferred from multiple samples":
      return "inferred";
    case "Uncertain":
      return "uncertain";
  }
}

/** How the mark is drawn: under inline text, as a box around content, or as a bare rule. */
export type MarkShape = "underline" | "frame" | "rule";

export function grammarClass(level: EvidenceLevel, shape: MarkShape): string {
  return `g-${shape} g-${lineStyleFor(level)}`;
}

interface EvidenceProps {
  level: EvidenceLevel;
  shape?: Exclude<MarkShape, "rule">;
  children: ReactNode;
  className?: string;
}

/** Wraps content in the mark for its evidence level. The level is also given in words by the
 *  caller nearby (a chip, the Key, a k/n count): meaning is never carried by the line alone. */
export function Evidence({ level, shape = "underline", children, className }: EvidenceProps) {
  const cls = grammarClass(level, shape);
  return (
    <span className={className === undefined ? cls : `${cls} ${className}`} data-level={level}>
      {children}
    </span>
  );
}

/** A sample line of the level's style, for keys and legends (always next to its word). */
export function EvidenceRule({
  level,
  length = "md",
}: {
  level: EvidenceLevel;
  /** "v": an upright mark for a column of marks (the sidebar's EV), ADR-0037. */
  length?: "sm" | "md" | "full" | "v";
}) {
  return <span className={`${grammarClass(level, "rule")} g-rule-${length}`} aria-hidden="true" />;
}

/** The engine's numbered placeholder for a withheld path value (ADR-0009): the only other
 *  word a withheld mark may carry. Typed, so no raw value can be passed as a label. */
export type RedactedLabel = "[REDACTED]" | `REDACTED-${number}`;

/** A withheld (redacted) value: the hatch and the word, never the value. */
export function Withheld({
  size = "inline",
  label = "[REDACTED]",
}: {
  size?: "inline" | "code";
  label?: RedactedLabel;
}) {
  return (
    <span className="g-withheld" data-size={size}>
      <span className="g-hatch" aria-hidden="true" />
      <span className="g-withheld-text">{label}</span>
    </span>
  );
}

/** The withheld hatch as a legend sample (the Key): always beside the word "Withheld". */
export function WithheldRule() {
  return <span className="g-withheld-rule" aria-hidden="true" />;
}
