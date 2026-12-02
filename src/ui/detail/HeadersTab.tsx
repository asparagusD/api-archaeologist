// The Headers tab (C9.5, handoff S03c): request and response header names with presence, the
// values seen (sensitive ones withheld as hatched bars) and the first find number. Request
// headers are grouped: application-specific first, then the ones the browser sets (A21, an
// inferred grouping, said in the heading). Response headers are not grouped: A21's list is about
// request headers, so no group is claimed for them.
import type { EndpointDetail } from "../../engine/view/types";
import { columns, rowKey, rowLabel } from "./paramColumns";
import { SortableTable } from "./SortableTable";

export function HeadersTab({ detail, largest }: { detail: EndpointDetail; largest: number }) {
  const request = detail.parameters.filter((p) => p.location === "header");
  const app = request.filter((p) => p.group !== "standard");
  const browser = request.filter((p) => p.group === "standard");
  const cols = columns(largest, { location: false, type: false, evidence: false });
  return (
    <div className="headers">
      <section className="headers-side" aria-labelledby="request-headers-title">
        <h3 id="request-headers-title" className="section-caption">
          Request headers
        </h3>
        {request.length === 0 ? (
          <p className="tab-empty">No request header was captured for this endpoint.</p>
        ) : (
          <SortableTable
            label="Request headers"
            columns={cols}
            groups={[
              { rows: app },
              ...(browser.length > 0
                ? [{ heading: "Set by the browser (inferred, A21)", rows: browser }]
                : []),
            ]}
            rowKey={rowKey}
            rowLabel={rowLabel}
          />
        )}
      </section>
      <section className="headers-side" aria-labelledby="response-headers-title">
        <h3 id="response-headers-title" className="section-caption">
          Response headers
        </h3>
        {detail.responseHeaders.length === 0 ? (
          <p className="tab-empty">No response header was captured for this endpoint.</p>
        ) : (
          <SortableTable
            label="Response headers"
            columns={cols}
            groups={[{ rows: detail.responseHeaders }]}
            rowKey={rowKey}
            rowLabel={rowLabel}
          />
        )}
      </section>
    </div>
  );
}
