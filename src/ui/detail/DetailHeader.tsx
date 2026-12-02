// The endpoint header (C9.4, handoff S03a): method and the template in the serif with its
// grammar (parameters dashed or dotted by the template's level, possibly dynamic literals
// dotted), the path chain (origin, segments, method; parameters in dashed boxes), the evidence
// line, and the readouts: requests, the status distribution, and the median HAR time only when
// entries carried a time. All values are Safe; the time is the engine's lower median, an
// observed value, labelled as HAR time including queueing.
import type { EndpointDetail, EndpointRow } from "../../engine/view/types";
import { MethodLabel } from "../primitives/Chips";
import { Evidence, EvidenceRule } from "../primitives/Evidence";
import { Corners } from "../primitives/Overlays";
import { StatusBar, statusReadout } from "../primitives/StatusBar";
import { TemplatePath } from "../sidebar/TemplatePath";
import { count, ms } from "./overviewText";

interface Props {
  row: EndpointRow;
  detail: EndpointDetail | null;
}

/** Above three segments the chain keeps the first and last with "…" between, like the list. */
function chainSegments(
  detail: EndpointDetail,
): readonly (EndpointDetail["segments"][number] | null)[] {
  const all = detail.segments;
  const first = all[0];
  const last = all.at(-1);
  return all.length > 3 && first !== undefined && last !== undefined ? [first, null, last] : all;
}

function Chain({ row, detail }: { row: EndpointRow; detail: EndpointDetail }) {
  return (
    <ol className="chain" aria-label="Path chain">
      <li className="chain-box">
        <span className="chain-caption">Origin</span>
        <span className="chain-value">{row.origin}</span>
      </li>
      {chainSegments(detail).map((s, i) =>
        s === null ? (
          <li key={i} className="chain-gap" aria-label="more segments">
            …
          </li>
        ) : s.kind === "param" ? (
          <li key={i} className="chain-box chain-param">
            <Evidence level={row.templateLevel} shape="frame" className="chain-frame">
              <span className="chain-caption">Parameter</span>
              <span className="chain-value">{`{${s.name}}`}</span>
            </Evidence>
          </li>
        ) : (
          <li key={i} className="chain-box">
            <span className="chain-caption">Segment</span>
            <span className="chain-value">{s.text === "" ? "(empty)" : s.text}</span>
          </li>
        ),
      )}
      <li className="chain-box">
        <span className="chain-caption">Method</span>
        <span className="chain-value">{row.method}</span>
      </li>
    </ol>
  );
}

export function DetailHeader({ row, detail }: Props) {
  const level = row.templateLevel;
  return (
    <section className="detail-head" aria-label="Endpoint summary">
      <div className="detail-title-row">
        <h2 className="detail-title">
          <MethodLabel method={row.method} />{" "}
          <span className="detail-template">
            <TemplatePath template={row.template} level={level} dynamic={row.dynamicSegments} />
          </span>
        </h2>
        {detail === null ? null : <Chain row={row} detail={detail} />}
      </div>
      <p className="detail-evidence">
        <EvidenceRule level={level} length="sm" />
        <span className="detail-level">{level}</span>
        <span>{`${count(row.requestCount)} ${row.requestCount === 1 ? "request" : "requests"}`}</span>
        {detail === null ? null : (
          <span>{`${count(detail.originalPathCount)} original ${detail.originalPathCount === 1 ? "path" : "paths"}`}</span>
        )}
        {row.dynamicSegments.length > 0 ? (
          <span className="detail-dynamic">
            <EvidenceRule level="Uncertain" length="sm" />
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
