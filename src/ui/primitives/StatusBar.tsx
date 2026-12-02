// Status distribution (C8.3a, handoff C03): a 6 px continuous bar whose segments are exactly
// proportional to the responses in each status class (no cells, no rounding up: three errors in
// 48 stay small), with the counts spelled out as its text alternative ("200 ×44 · 404 ×3").
import { statusClassOf, type StatusClass } from "./Chips";

export interface StatusCount {
  status: number;
  count: number;
}

const format = new Intl.NumberFormat("en");

/** The readout: each status with its count, in status order. */
export function statusReadout(counts: readonly StatusCount[]): string {
  return [...counts]
    .filter((c) => c.count > 0)
    .sort((a, b) => a.status - b.status)
    .map((c) => `${c.status} ×${format.format(c.count)}`)
    .join(" · ");
}

export function StatusBar({ counts }: { counts: readonly StatusCount[] }) {
  const total = counts.reduce((s, c) => s + c.count, 0);
  const byClass = new Map<StatusClass, number>();
  for (const c of counts) {
    const cls = statusClassOf(c.status);
    if (cls !== null && c.count > 0) byClass.set(cls, (byClass.get(cls) ?? 0) + c.count);
  }
  const segments = [...byClass].sort(([a], [b]) => a - b);
  return (
    <span className="status-bar" role="img" aria-label={`statuses: ${statusReadout(counts)}`}>
      {total > 0 &&
        segments.map(([cls, n]) => (
          <span
            key={cls}
            className="status-bar-seg"
            data-class={cls}
            style={{ flexGrow: n, flexBasis: 0 }}
          />
        ))}
    </span>
  );
}
