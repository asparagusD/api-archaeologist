// No endpoint selected (C9.4, handoff S03-none, SPEC §6.6): a prompt to choose, the capture's
// context in counts, and a section drawing: one layer per listed endpoint, its length the
// request count on a log scale (stated beside the drawing), each layer a button that opens the
// endpoint. Layers are solid blocks, not grammar lines. The list's own order is kept; long
// lists draw their first layers and count the rest.
import type { EndpointRow } from "../../engine/view/types";
import { MethodLabel } from "../primitives/Chips";
import { TemplatePath } from "../sidebar/TemplatePath";
import { count } from "./overviewText";

/** Layers drawn; the drawing is a picture of the list's head, the list holds every row. */
const LAYERS = 40;

interface Props {
  /** The rows as listed (filtered and sorted). */
  rows: readonly EndpointRow[];
  entries: number;
  hidden: number;
  diagnostics: number;
  onSelect: (endpointId: string) => void;
  /** Opens the diagnostics panel (C9.9a); offered when there is any diagnostic. */
  onDiagnostics?: () => void;
}

export function NoSelection({
  rows,
  entries,
  hidden,
  diagnostics,
  onSelect,
  onDiagnostics,
}: Props) {
  const requests = rows.reduce((n, r) => n + r.requestCount, 0);
  const origins = new Set(rows.map((r) => r.origin)).size;
  const drawn = rows.slice(0, LAYERS);
  const most = Math.max(1, ...drawn.map((r) => r.requestCount));
  const scale = (n: number) => Math.log1p(n) / Math.log1p(most);
  const context = [
    `${count(rows.length)} ${rows.length === 1 ? "endpoint" : "endpoints"}`,
    `${count(requests)} ${requests === 1 ? "request" : "requests"} of ${count(entries)} ${entries === 1 ? "entry" : "entries"}`,
    `${count(origins)} ${origins === 1 ? "origin" : "origins"}`,
    `${count(hidden)} hidden`,
    `${count(diagnostics)} ${diagnostics === 1 ? "diagnostic" : "diagnostics"}`,
  ].join(" · ");
  return (
    <div className="no-selection">
      <h2 className="no-selection-title">Choose an endpoint</h2>
      <p className="no-selection-text">
        Pick one from the list, or move into the list with the arrow keys. Its parameters, bodies,
        schema and evidence open here.
      </p>
      <p className="no-selection-context">
        {context}
        {diagnostics > 0 && onDiagnostics !== undefined ? (
          <>
            {" "}
            <button type="button" className="text-action" onClick={onDiagnostics}>
              Show diagnostics
            </button>
          </>
        ) : null}
      </p>
      <div className="section-head">
        <h3 className="section-caption" id="section-title">
          Section of the capture
        </h3>
        <span className="section-scale">one layer per endpoint · length = requests, log scale</span>
      </div>
      <ul className="strata" aria-label="Section of the capture">
        {drawn.map((r) => (
          <li key={r.id}>
            {/* Named from its content (C11.1, WCAG 2.5.3): the visible method, path and count. */}
            <button type="button" className="stratum" onClick={() => onSelect(r.id)}>
              <MethodLabel method={r.method} />{" "}
              <span className="stratum-path">
                <span aria-hidden="true">
                  <TemplatePath
                    template={r.template}
                    level={r.templateLevel}
                    dynamic={r.dynamicSegments}
                  />
                </span>
                <span className="visually-hidden">{`${r.template},`}</span>
              </span>
              <span className="stratum-track" aria-hidden="true">
                <span
                  className="stratum-layer"
                  style={{ transform: `scaleX(${String(scale(r.requestCount))})` }}
                />
              </span>{" "}
              <span className="stratum-count">{count(r.requestCount)}</span>{" "}
              <span className="visually-hidden">
                {r.requestCount === 1 ? "request" : "requests"}
              </span>
            </button>
          </li>
        ))}
      </ul>
      {rows.length > drawn.length ? (
        <p className="no-selection-more">
          {count(rows.length - drawn.length)} more endpoints in the list.
        </p>
      ) : null}
    </div>
  );
}
