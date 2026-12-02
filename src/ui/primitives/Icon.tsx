// Icons (handoff Components: one family on a 14 px grid, 1 px strokes, square caps, mitred joins,
// straight strokes on half-pixels). Drawn here as inline SVG; decorative unless the caller names
// the control. The set grows with the screens that need it.

const PATHS = {
  close: "M3.5 3.5 L10.5 10.5 M10.5 3.5 L3.5 10.5",
  search: "M9.5 9.5 L12.5 12.5 M6 1.5 A4.5 4.5 0 1 0 6.001 1.5",
  copy: "M4.5 4.5 H11.5 V11.5 H4.5 Z M2.5 9.5 V2.5 H9.5",
  chevronDown: "M3.5 5.5 L7 9 L10.5 5.5",
  chevronUp: "M3.5 8.5 L7 5 L10.5 8.5",
  chevronRight: "M5.5 3.5 L9 7 L5.5 10.5",
  chevronLeft: "M8.5 3.5 L5 7 L8.5 10.5",
  download: "M7 1.5 V9.5 M4 6.5 L7 9.5 L10 6.5 M2.5 12.5 H11.5",
  file: "M3.5 1.5 H8.5 L10.5 3.5 V12.5 H3.5 Z M8.5 1.5 V3.5 H10.5",
  export: "M7 1.5 V9.5 M4 4.5 L7 1.5 L10 4.5 M2.5 8.5 V12.5 H11.5 V8.5",
  theme: "M7 1.5 A5.5 5.5 0 1 0 7.001 1.5",
  minimize: "M2.5 7.5 H11.5",
  maximize: "M2.5 2.5 H11.5 V11.5 H2.5 Z",
  restore: "M2.5 4.5 H9.5 V11.5 H2.5 Z M4.5 4.5 V2.5 H11.5 V9.5 H9.5",
  check: "M2.5 7.5 L5.5 10.5 L11.5 3.5",
  lock: "M3.5 6.5 H10.5 V12.5 H3.5 Z M5 6.5 V4.5 A2 2 0 0 1 9 4.5 V6.5",
} as const;

export type IconName = keyof typeof PATHS;

/** Solid parts drawn under the strokes. Theme is a half-filled disc (handoff S07, C01): lines
 *  inside the circle would read as the withheld hatch. */
const FILLS: Partial<Record<IconName, string>> = {
  theme: "M7 1.5 A5.5 5.5 0 0 1 7 12.5 Z",
};

export function Icon({ name }: { name: IconName }) {
  return (
    <svg className="icon" viewBox="0 0 14 14" aria-hidden="true" focusable="false">
      {FILLS[name] !== undefined && <path className="icon-fill" d={FILLS[name]} />}
      <path d={PATHS[name]} />
    </svg>
  );
}
