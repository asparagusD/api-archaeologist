// The code viewer (C9.6a, handoff C03 code viewer, S03d, S03f): numbered lines, coloured by token
// class, withheld values as the Withheld bar, virtualized (ADR-0031) so a body of any length
// draws only its window. Lines are placed with `top` (transform stays free for motion). A line
// longer than LINE_CHARS shows its start and says how much more it holds, with a button that
// shows the whole line. Everything is text: no token is ever markup.
import { useVirtualizer } from "@tanstack/react-virtual";
import { useLayoutEffect, useRef, useState } from "react";
import { Withheld } from "../primitives/Evidence";
import { RevealValue } from "../reveal/RevealValue";
import { count } from "../detail/overviewText";
import type { Line, Token } from "./jsonLines";

/** Mirrors --size-code-line; used only where no stylesheet is loaded (unit tests). */
const LINE_HEIGHT_FALLBACK = 20;
/** Characters of one line drawn before "Show whole line" (display only; nothing is dropped). */
const LINE_CHARS = 4_000;

function TokenSpan({ t }: { t: Token }) {
  if (t.kind === "withheld")
    return t.reveal === undefined ? (
      <Withheld size="code" />
    ) : (
      <RevealValue entryId={t.reveal.entryId} field={t.reveal.field} size="code" />
    );
  return <span className={`tk tk-${t.kind}`}>{t.text}</span>;
}

function lineLength(line: Line): number {
  return line.tokens.reduce((n, t) => n + t.text.length, 0);
}

/** The line's tokens cut at `limit` characters (a token is cut, never split into markup). */
function clip(line: Line, limit: number): Token[] {
  const out: Token[] = [];
  let left = limit;
  for (const t of line.tokens) {
    if (left <= 0) break;
    if (t.kind === "withheld" || t.text.length <= left) {
      out.push(t);
      left -= t.text.length;
    } else {
      out.push({ ...t, text: t.text.slice(0, left) });
      left = 0;
    }
  }
  return out;
}

interface Props {
  /** "Response body", "Request head", …: the region's name, with the line count added. */
  label: string;
  lines: readonly Line[];
}

export function CodeViewer({ label, lines }: Props) {
  const scroller = useRef<HTMLDivElement>(null);
  const [lineHeight, setLineHeight] = useState(LINE_HEIGHT_FALLBACK);
  const [whole, setWhole] = useState<ReadonlySet<number>>(new Set());
  useLayoutEffect(() => {
    const el = scroller.current;
    if (el === null) return;
    const h = parseFloat(getComputedStyle(el).getPropertyValue("--size-code-line"));
    if (Number.isFinite(h) && h > 0) setLineHeight(h);
  }, []);
  const virtualizer = useVirtualizer({
    count: lines.length,
    getScrollElement: () => scroller.current,
    estimateSize: () => lineHeight,
    overscan: 20,
  });
  return (
    <div
      ref={scroller}
      className="code"
      role="region"
      aria-label={`${label}, ${count(lines.length)} ${lines.length === 1 ? "line" : "lines"}`}
      tabIndex={0}
    >
      <div className="code-body" style={{ height: virtualizer.getTotalSize() }}>
        {virtualizer.getVirtualItems().map((v) => {
          const line = lines[v.index];
          if (line === undefined) return null;
          const length = lineLength(line);
          const long = length > LINE_CHARS && !whole.has(v.index);
          return (
            <div key={v.index} className="code-line" style={{ top: v.start, minHeight: v.size }}>
              <span className="code-ln" aria-hidden="true">
                {v.index + 1}
              </span>
              <span className="code-src">
                {line.indent > 0 ? " ".repeat(line.indent * 2) : null}
                {(long ? clip(line, LINE_CHARS) : line.tokens).map((t, i) => (
                  <TokenSpan key={i} t={t} />
                ))}
                {long ? (
                  <button
                    type="button"
                    className="code-more"
                    onClick={() => setWhole((s) => new Set(s).add(v.index))}
                  >
                    {count(length - LINE_CHARS)} more characters: show whole line
                  </button>
                ) : null}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}
