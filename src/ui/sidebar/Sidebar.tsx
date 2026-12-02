// The sidebar (C9.3, SPEC §6.3, handoff S03): the count line and the virtualized endpoint list.
// Search, filters and sort join it in C9.3b. The rows come filtered and sorted from the store's
// selectors; the list never changes data, it only shows it.
import type { EndpointRow } from "../../engine/view/types";
import { EndpointList } from "./EndpointList";

interface Props {
  rows: readonly EndpointRow[];
  /** Rows the filters let through out of the rows in scope (SPEC F3: "k of n"). */
  matching: number;
  total: number;
  selectedId: string | null;
  onSelect: (endpointId: string) => void;
}

const count = (n: number) => n.toLocaleString("en-US");

export function Sidebar({ rows, matching, total, selectedId, onSelect }: Props) {
  const origins = new Set(rows.map((r) => r.origin)).size;
  return (
    <div className="sidebar">
      <p className="sidebar-count">
        <span>
          {matching === total
            ? `${count(total)} ${total === 1 ? "endpoint" : "endpoints"}`
            : `${count(matching)} of ${count(total)} endpoints`}
          {origins > 1 ? ` · ${count(origins)} origins` : ""}
        </span>
        <span aria-hidden="true">Req · Classes · Ev</span>
      </p>
      <EndpointList rows={rows} selectedId={selectedId} onSelect={onSelect} />
    </div>
  );
}
