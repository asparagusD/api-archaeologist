// Presence pie (C8.3a, handoff Components): how many of n samples contained something, as a
// small pie beside the "k/n" count. Full only when k = n (otherwise at most 94%, so "almost
// always" never looks like "always"); a dotted ring when seen in exactly one sample (uncertain).
// Drawn only where n is a real whole of more than one sample: with n < 1 there is no whole,
// and with n = 1 no share to draw (a disc in a dotted ring read as a sunburst, an empty one as
// "absent"; ADR-0037), so only the count is shown.
// radius = size/2 - 1, a 1 px non-scaling ring, the wedge clockwise from 12 o'clock; for one
// sample the fill stays inside the dotted ring.

const FULL_CAP = 0.94;
const format = new Intl.NumberFormat("en");

export type PieSize = "sm" | "md" | "lg";
const PX: Record<PieSize, number> = { sm: 12, md: 14, lg: 16 };

/** The wedge's share of the circle: exact at k = n, capped below a full circle otherwise. */
export function pieFraction(k: number, n: number): number {
  if (n < 1 || k <= 0) return 0;
  if (k >= n) return 1;
  return Math.min(k / n, FULL_CAP);
}

/** The fill's radius: the ring's, or 2.5 px inside it for one sample, so the dotted ring
 *  (1 px stroke) keeps a 1 px gap and stays readable (C10.7b). */
const fillRadius = (c: number, once: boolean) => (once ? c - 2.5 : c - 1);

function wedgePath(size: number, fraction: number, once: boolean): string {
  const c = size / 2;
  const r = fillRadius(c, once);
  const angle = fraction * 2 * Math.PI;
  const x = c + r * Math.sin(angle);
  const y = c - r * Math.cos(angle);
  const large = fraction > 0.5 ? 1 : 0;
  return `M ${c} ${c} L ${c} ${c - r} A ${r} ${r} 0 ${large} 1 ${x} ${y} Z`;
}

interface Props {
  /** Samples that contained it. */
  k: number;
  /** Samples read (the whole). */
  n: number;
  size?: PieSize;
  /** What was counted, for the accessible name: "samples" unless told otherwise. */
  noun?: string;
}

function PieMark({ size, fraction, once }: { size: PieSize; fraction: number; once: boolean }) {
  const px = PX[size];
  const c = px / 2;
  return (
    <svg
      className="pie-mark"
      data-size={size}
      viewBox={`0 0 ${px} ${px}`}
      aria-hidden="true"
      focusable="false"
    >
      {fraction === 1 ? (
        <circle cx={c} cy={c} r={fillRadius(c, once)} className="pie-wedge" />
      ) : fraction > 0 ? (
        <path d={wedgePath(px, fraction, once)} className="pie-wedge" />
      ) : null}
      <circle
        cx={c}
        cy={c}
        r={c - 1}
        className="pie-ring"
        strokeDasharray={once ? "1 2" : undefined}
        vectorEffect="non-scaling-stroke"
      />
    </svg>
  );
}

export function PresencePie({ k, n, size = "md", noun = "samples" }: Props) {
  const text = `${format.format(k)}/${format.format(n)}`;
  if (!Number.isInteger(k) || !Number.isInteger(n) || n <= 1 || k < 0 || k > n) {
    return <span className="pie-count">{text}</span>;
  }
  return (
    <span className="pie" role="img" aria-label={`present in ${text.replace("/", " of ")} ${noun}`}>
      <PieMark size={size} fraction={pieFraction(k, n)} once={k === 1} />
      <span className="pie-count" aria-hidden="true">
        {text}
      </span>
    </span>
  );
}

/** The Key's sample pie (16 px, handoff D01): a drawing beside the words "Present in k/n
 *  samples", so it carries no number of its own; a made-up count could be read as data. */
export function PresenceKeySample({
  fraction = 0.75,
  once = false,
}: { fraction?: number; once?: boolean } = {}) {
  return (
    <span className="pie" aria-hidden="true">
      <PieMark size="lg" fraction={fraction} once={once} />
    </span>
  );
}
