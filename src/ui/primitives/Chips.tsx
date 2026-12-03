// Chips (C8.3a, handoff C03): method, status class, evidence level and traffic class. Evidence
// chips take their frame from the level (Evidence.tsx); traffic-class chips are always dashed,
// because a traffic class is the tool's classification, an inference (A3). Each chip carries its
// meaning in words, so no pattern or colour stands alone.
import type { EvidenceLevel, TrafficClass } from "../../engine/view/types";
import { grammarClass, EvidenceRule } from "./Evidence";

const KNOWN_METHODS = ["GET", "POST", "PUT", "PATCH", "DELETE", "HEAD", "OPTIONS"] as const;

/** A method word: told apart by weight and slant (SYSTEM.md), tint only as a second cue. An
 *  unknown method is shown as captured, in the plain style. */
export function MethodLabel({ method, framed = false }: { method: string; framed?: boolean }) {
  const upper = method.toUpperCase();
  const known = (KNOWN_METHODS as readonly string[]).includes(upper);
  const cls = `method method-${known ? upper.toLowerCase() : "other"}`;
  return <span className={framed ? `${cls} chip` : cls}>{method}</span>;
}

export type StatusClass = 1 | 2 | 3 | 4 | 5;

export function statusClassOf(status: number): StatusClass | null {
  const c = Math.floor(status / 100);
  return c >= 1 && c <= 5 ? (c as StatusClass) : null;
}

/** A status class chip: the swatch and "2xx". */
export function StatusClassChip({ cls }: { cls: StatusClass }) {
  return (
    <span className="chip">
      <span className="swatch" data-class={cls} aria-hidden="true" />
      {`${cls}xx`}
    </span>
  );
}

/** The status classes present, as digits with a gap ("2 4 5"), each in its class colour.
 *  `decorative`: the parent already says the classes in words, so the digits are hidden. */
export function StatusDigits({
  statuses,
  decorative = false,
}: {
  statuses: readonly number[];
  decorative?: boolean;
}) {
  const classes = [...new Set(statuses.map(statusClassOf))]
    .filter((c): c is StatusClass => c !== null)
    .sort();
  return (
    <span
      className="status-digits"
      aria-hidden={decorative || undefined}
      role={decorative ? undefined : "img"}
      aria-label={
        decorative ? undefined : `status classes ${classes.map((c) => `${c}xx`).join(", ")}`
      }
    >
      {classes.map((c) => (
        <span key={c} data-class={c} aria-hidden="true">
          {c}
        </span>
      ))}
    </span>
  );
}

/** The evidence level in words, framed in its own line style, with a sample line. */
export function EvidenceChip({ level }: { level: EvidenceLevel }) {
  return (
    <span className={`chip ${grammarClass(level, "frame")}`} data-level={level}>
      <EvidenceRule level={level} length="sm" />
      {level}
    </span>
  );
}

export const TRAFFIC_LABEL: Readonly<Record<TrafficClass, string>> = {
  api: "api",
  "static-asset": "static asset",
  preflight: "preflight",
  unsupported: "unsupported",
  "no-response": "no response",
  other: "other",
};

/** A traffic class in words; a class this build does not know is shown as sent. */
export function trafficLabel(cls: string): string {
  return (TRAFFIC_LABEL as Readonly<Record<string, string>>)[cls] ?? cls;
}

/** A traffic class: always an inference by the tool, so always dashed. */
export function TrafficChip({ cls }: { cls: TrafficClass }) {
  return (
    <span className={`chip ${grammarClass("Inferred from multiple samples", "frame")}`}>
      {TRAFFIC_LABEL[cls]}
    </span>
  );
}
