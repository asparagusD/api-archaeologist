// Determinate progress (C8.3a, handoff C03): a solid ink fill in a bordered 8 px block, so it can
// never read as a dashed (inferred) line. It shows only real counts from the worker
// (evidence-integrity rule 9); there is no indeterminate or simulated mode.

interface Props {
  value: number;
  max: number;
  /** What is being counted, for the accessible name ("entries read"). */
  label: string;
  mini?: boolean;
}

export function Progress({ value, max, label, mini = false }: Props) {
  const safeMax = max > 0 ? max : 1;
  const clamped = Math.min(Math.max(value, 0), safeMax);
  return (
    <span
      className={mini ? "progress progress-mini" : "progress"}
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={safeMax}
      aria-valuenow={clamped}
    >
      <span className="progress-fill" style={{ transform: `scaleX(${clamped / safeMax})` }} />
    </span>
  );
}
