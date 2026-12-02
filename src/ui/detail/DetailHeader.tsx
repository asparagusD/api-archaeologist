// The endpoint header (C9.4, handoff S03a): method and the template in the serif with its
// grammar (parameters dashed or dotted by the template's level, possibly dynamic literals
// dotted), the path chain (origin, segments, method; parameters in dashed boxes), the evidence
// line, and the readouts: requests, the status distribution, and the median HAR time only when
// entries carried a time. All values are Safe; the time is the engine's lower median, an
// observed value, labelled as HAR time including queueing.
// Selection travel (C10.4b, storyboard 4, ADR-0035): when a click or Enter in the list opened
// this endpoint, a mono copy of the row's method and path travels from the row to the title
// (translate only, 260 ms) and the serif title fades in between 40% and 60%. The title is in
// the DOM throughout. Without a recorded origin the header swaps at once; reduced motion fades
// the title in 120 ms.
import { Fragment, useLayoutEffect, useRef, useState } from "react";
import type { EndpointDetail, EndpointRow, EvidenceLevel } from "../../engine/view/types";
import { interrupt, play } from "../../motion/play";
import { prefersReducedMotion } from "../../motion/reducedMotion";
import { DURATION } from "../../motion/tokens";
import { takeTravel } from "./selectionTravel";
import { MethodLabel } from "../primitives/Chips";
import { Evidence, EvidenceRule } from "../primitives/Evidence";
import { Corners } from "../primitives/Overlays";
import { StatusBar, statusReadout } from "../primitives/StatusBar";
import { TemplatePath } from "../sidebar/TemplatePath";
import { count, ms, observedLevel } from "./overviewText";

interface Props {
  row: EndpointRow;
  detail: EndpointDetail | null;
}

/** Above two segments the chain keeps the first and last with "…" between, like the list, so
 *  it stays on one row within its half of the header (C10.7f). */
function chainSegments(
  detail: EndpointDetail,
): readonly (EndpointDetail["segments"][number] | null)[] {
  const all = detail.segments;
  const first = all[0];
  const last = all.at(-1);
  return all.length > 2 && first !== undefined && last !== undefined ? [first, null, last] : all;
}

/** The chain's origin: the host when the scheme is https on its default port (the evidence
 *  line beside it and the box's title keep the whole origin); anything else as written. */
export function chainOrigin(origin: string): string {
  const m = /^https:\/\/([^/:]+)(?::443)?$/.exec(origin);
  return m?.[1] ?? origin;
}

/** A link between two boxes in the grammar (handoff S03a): solid where the next box was
 *  observed, the template's level into a parameter box. */
function ChainLink({ level }: { level: EvidenceLevel }) {
  return (
    <li className="chain-link" aria-hidden="true">
      <EvidenceRule level={level} length="md" />
    </li>
  );
}

function Chain({ row, detail }: { row: EndpointRow; detail: EndpointDetail }) {
  const observed = observedLevel(row.requestCount);
  const parts = chainSegments(detail);
  return (
    <ol className="chain" aria-label="Path chain">
      <li className="chain-box" title={row.origin}>
        <span className="chain-caption">Origin</span>
        <span className="chain-value">{chainOrigin(row.origin)}</span>
      </li>
      {parts.map((s, i) => (
        <Fragment key={i}>
          <ChainLink level={s !== null && s.kind === "param" ? row.templateLevel : observed} />
          {s === null ? (
            <li className="chain-gap" aria-label="more segments">
              …
            </li>
          ) : s.kind === "param" ? (
            <li className="chain-box chain-param">
              <Evidence level={row.templateLevel} shape="frame" className="chain-frame">
                <span className="chain-caption">Parameter</span>
                <span className="chain-value">{`{${s.name}}`}</span>
              </Evidence>
            </li>
          ) : (
            <li className="chain-box">
              <span className="chain-caption">Segment</span>
              <span className="chain-value">{s.text === "" ? "(empty)" : s.text}</span>
            </li>
          )}
        </Fragment>
      ))}
      <ChainLink level={observed} />
      <li className="chain-box">
        <span className="chain-caption">Method</span>
        <span className="chain-value">{row.method}</span>
      </li>
    </ol>
  );
}

/** The mono copy hands over to the serif title at 40% of the travel (storyboard 4). */
const HANDOVER_AT = DURATION.travel * 0.4;

function useSelectionTravel(id: string) {
  const title = useRef<HTMLHeadingElement>(null);
  const clone = useRef<HTMLDivElement>(null);
  // The record is read when the endpoint changes (during render, so the copy is drawn in the
  // same commit); the layout effect only places and animates it.
  const [seen, setSeen] = useState<string | null>(null);
  const [from, setFrom] = useState<{ left: number; top: number } | null>(null);
  if (seen !== id) {
    setSeen(id);
    // A new endpoint while a copy is still travelling swaps at once (ADR-0035): restarting from
    // the new row would make the copy in flight vanish mid-air.
    setFrom(from === null ? takeTravel(id) : null);
  }
  const reduced = prefersReducedMotion();

  useLayoutEffect(() => {
    const t = title.current;
    if (t === null) return;
    if (from === null) {
      // Opened without a click or Enter, or a new endpoint mid-travel: swap at once.
      interrupt(t);
      return;
    }
    // Enter is a deliberate opening, exempt from the keyboard gate like the reveal wipe.
    const event = { input: "event" as const };
    if (reduced) {
      const fade = play(t, [{ opacity: 0 }, { opacity: 1 }], {
        duration: "enter",
        easing: "out",
        ...event,
      });
      // Clear the origin as the travel does, or the next pick reads as "mid-travel" and swaps
      // without its fade.
      const done = setTimeout(() => setFrom(null), DURATION.enter);
      return () => {
        clearTimeout(done);
        fade?.cancel();
      };
    }
    const c = clone.current;
    if (c === null) return;
    const r = t.getBoundingClientRect();
    c.style.left = `${String(r.left)}px`;
    c.style.top = `${String(r.top)}px`;
    const text = c.firstElementChild instanceof HTMLElement ? c.firstElementChild : c;
    const dx = from.left - r.left;
    const dy = from.top - r.top;
    const started = [
      play(
        c,
        [{ transform: `translate(${String(dx)}px, ${String(dy)}px)` }, { transform: "none" }],
        {
          duration: "travel",
          easing: "inOut",
          hold: true,
          ...event,
        },
      ),
      play(text, [{ opacity: 1 }, { opacity: 0 }], {
        duration: "crossfade",
        easing: "out",
        delay: HANDOVER_AT,
        hold: true,
        ...event,
      }),
      play(t, [{ opacity: 0 }, { opacity: 1 }], {
        duration: "crossfade",
        easing: "out",
        delay: HANDOVER_AT,
        ...event,
      }),
    ];
    // A timer, not the animation, removes the copy (MOTION.md).
    const timer = setTimeout(() => setFrom(null), DURATION.travel);
    return () => {
      clearTimeout(timer);
      for (const a of started) a?.cancel();
    };
  }, [from, reduced]);

  return { title, clone, travelling: from !== null && !reduced };
}

export function DetailHeader({ row, detail }: Props) {
  const level = row.templateLevel;
  const { title, clone, travelling } = useSelectionTravel(row.id);
  return (
    <section className="detail-head" aria-label="Endpoint summary">
      {!travelling ? null : (
        <div ref={clone} className="travel-clone" aria-hidden="true">
          <span className="travel-clone-text">
            <MethodLabel method={row.method} />{" "}
            <TemplatePath template={row.template} level={level} dynamic={row.dynamicSegments} />
          </span>
        </div>
      )}
      <div className="detail-title-row">
        <h2 ref={title} className="detail-title">
          <MethodLabel method={row.method} />{" "}
          <span className="detail-template">
            <TemplatePath template={row.template} level={level} dynamic={row.dynamicSegments} />
          </span>
        </h2>
        {detail === null ? null : <Chain row={row} detail={detail} />}
      </div>
      <p className="detail-evidence">
        <EvidenceRule level={level} length="md" />
        <span className="detail-level">{level}</span>
        <span>{`${count(row.requestCount)} ${row.requestCount === 1 ? "request" : "requests"}`}</span>
        {detail === null ? null : (
          <span>{`${count(detail.originalPathCount)} original ${detail.originalPathCount === 1 ? "path" : "paths"}`}</span>
        )}
        {row.dynamicSegments.length > 0 ? (
          <span className="detail-dynamic">
            <EvidenceRule level="Uncertain" length="md" />
            {`${count(row.dynamicSegments.length)} ${row.dynamicSegments.length === 1 ? "segment" : "segments"} may be dynamic`}
          </span>
        ) : null}
        <span className="detail-origin">{row.origin}</span>
      </p>
      {detail === null ? null : (
        <div className="raised readouts">
          <Corners />
          <div className="readout">
            <span className="readout-caption">Requests</span>
            <span className="readout-value">{count(row.requestCount)}</span>
          </div>
          <div className="readout readout-status">
            <span className="readout-caption">Status</span>
            <span className="readout-status-line">
              <StatusBar counts={detail.statusCounts} />
              <span className="readout-value" aria-hidden="true">
                {statusReadout(detail.statusCounts)}
              </span>
            </span>
          </div>
          {detail.durations === undefined ? null : (
            <div className="readout">
              <span className="readout-caption">Median HAR time</span>
              <span className="readout-value">
                {ms(detail.durations.median)}{" "}
                <span className="readout-note">
                  incl. queueing · {ms(detail.durations.min)}–{ms(detail.durations.max)} over{" "}
                  {count(detail.durations.count)}
                </span>
              </span>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
