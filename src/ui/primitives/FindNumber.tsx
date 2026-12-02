// Find number (C8.3a, CLAUDE.md shared concepts): an entry's stable 1-based position in the HAR,
// set as "№" + a space + digits padded to the capture's largest find number (at least 4), in
// tabular figures, so every number in a capture lines up. A range shows first–last.

const MIN_DIGITS = 4;

export function padFind(value: number, largest: number): string {
  const digits = Math.max(MIN_DIGITS, String(Math.max(largest, value)).length);
  return String(value).padStart(digits, "0");
}

interface Props {
  value: number;
  /** The capture's largest find number (its entry count). */
  largest: number;
  /** Last find number of a range. */
  to?: number;
  /** Framed, for a tag that stands alone. */
  tag?: boolean;
}

export function FindNumber({ value, largest, to, tag = false }: Props) {
  const text =
    to === undefined
      ? `№ ${padFind(value, largest)}`
      : `№ ${padFind(value, largest)}–${padFind(to, largest)}`;
  const label = to === undefined ? `find number ${value}` : `find numbers ${value} to ${to}`;
  return (
    <span className={tag ? "find find-tag" : "find"} title={label}>
      {text}
    </span>
  );
}
