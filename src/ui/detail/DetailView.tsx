// The endpoint detail (C9.4): header, then seven numbered tabs (Alt+1…7). The header draws from
// the list row at once and fills its readouts when the worker's detail arrives; while it is read
// the panel says so, and a failed read offers to try again.
import type { EndpointRow } from "../../engine/view/types";
import type { DetailState, EvidenceState, SchemasState, StrataState } from "../../state/store";
import { useState } from "react";
import { MessageTab } from "../body/MessageTab";
import { EvidenceTab } from "../evidence/EvidenceTab";
import { SchemaTab } from "../schema/SchemaTab";
import { Button } from "../primitives/Button";
import { Tabs, type TabItem } from "../primitives/Fields";
import { DetailHeader } from "./DetailHeader";
import { HeadersTab } from "./HeadersTab";
import { OverviewTab } from "./OverviewTab";
import { ParametersTab } from "./ParametersTab";

interface Props {
  row: EndpointRow;
  state: DetailState;
  /** The capture's entry count, for padding find numbers. */
  largest: number;
  onRetry: () => void;
  /** Body groups and schemas for this endpoint, and one entry's evidence (C9.6). */
  schemas?: SchemasState | undefined;
  evidenceOf?: (entryId: number) => EvidenceState | undefined;
  loadSchemas?: () => void;
  loadEvidence?: (entryId: number) => void;
  /** Pages of this endpoint's strata and the jump to a find number (C9.7a). */
  strataOf?: (offset: number) => StrataState | undefined;
  loadStrata?: (offset: number) => void;
  jumpTo?: (find: number) => Promise<number | null>;
  /** Endpoints whose reconstruction already played this session, and this one's key (C10.3). */
  played?: Set<string>;
  playKey?: string;
}

const none = () => undefined;
const nowhere = () => Promise.resolve(null);

export function DetailView({
  row,
  state,
  largest,
  onRetry,
  schemas,
  evidenceOf = none,
  loadSchemas = none,
  loadEvidence = none,
  strataOf = none,
  loadStrata = none,
  jumpTo = nowhere,
  played,
  playKey,
}: Props) {
  const [tab, setTab] = useState("overview");
  const detail = state.kind === "ready" ? state.detail : null;
  let body;
  if (state.kind === "loading")
    body = (
      <p className="detail-note" role="status">
        Reading this endpoint from the capture…
      </p>
    );
  else if (state.kind === "failed")
    body = (
      <div className="detail-note" role="alert">
        <p>This endpoint could not be read from the capture.</p>
        <Button size="sm" onClick={onRetry}>
          Try again
        </Button>
      </div>
    );
  else {
    const d = state.detail;
    const reported = (n: string) => ["authorization", "cookie"].includes(n.toLowerCase());
    const params = d.parameters.filter(
      (p) => !(p.location === "header" && reported(p.name)),
    ).length;
    const headers =
      d.parameters.filter((p) => p.location === "header").length + d.responseHeaders.length;
    const items: TabItem[] = [
      {
        value: "overview",
        label: "Overview",
        panel: (
          <OverviewTab
            detail={d}
            largest={largest}
            {...(played === undefined || playKey === undefined ? {} : { played, playKey })}
          />
        ),
      },
      {
        value: "parameters",
        label: "Parameters",
        count: params,
        panel: <ParametersTab detail={d} largest={largest} />,
      },
      {
        value: "headers",
        label: "Headers",
        count: headers,
        panel: <HeadersTab detail={d} largest={largest} />,
      },
      {
        value: "request",
        label: "Request",
        panel: (
          <MessageTab
            side="request"
            detail={d}
            schemas={schemas}
            evidenceOf={evidenceOf}
            loadSchemas={loadSchemas}
            loadEvidence={loadEvidence}
            largest={largest}
          />
        ),
      },
      {
        value: "response",
        label: "Response",
        count: d.statusCounts.length,
        panel: (
          <MessageTab
            side="response"
            detail={d}
            schemas={schemas}
            evidenceOf={evidenceOf}
            loadSchemas={loadSchemas}
            loadEvidence={loadEvidence}
            largest={largest}
          />
        ),
      },
      {
        value: "schema",
        label: "Schema",
        panel: (
          <SchemaTab
            schemas={schemas}
            loadSchemas={loadSchemas}
            onShowBodies={(side) => setTab(side)}
            largest={largest}
          />
        ),
      },
      {
        value: "evidence",
        label: "Evidence",
        count: row.requestCount,
        panel: (
          <EvidenceTab
            row={row}
            detail={d}
            largest={largest}
            strataOf={strataOf}
            loadStrata={loadStrata}
            jumpTo={jumpTo}
            evidenceOf={evidenceOf}
            loadEvidence={loadEvidence}
          />
        ),
      },
    ];
    body = <Tabs label="Endpoint" items={items} shortcuts value={tab} onValueChange={setTab} />;
  }
  return (
    <article className="detail" aria-label={`${row.method} ${row.template}`}>
      <DetailHeader row={row} detail={detail} />
      {body}
    </article>
  );
}
