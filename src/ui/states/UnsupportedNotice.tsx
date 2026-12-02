// Unsupported traffic noticed (C9.9a, handoff S06h, A3, SPEC §10): the endpoints the tool
// labelled "unsupported" (WebSocket upgrades, GraphQL) counted, with what the tool does and does
// not do with them, as it is today: they are listed and exported like other endpoints, but
// WebSocket messages are not read and GraphQL is grouped by URL, not by operation.
import type { EndpointRow } from "../../engine/view/types";
import { count } from "../detail/overviewText";
import { Banner } from "../primitives/Overlays";

export function UnsupportedNotice({ rows }: { rows: readonly EndpointRow[] }) {
  const unsupported = rows.filter((r) => r.trafficClass === "unsupported");
  if (unsupported.length === 0) return null;
  const requests = unsupported.reduce((n, r) => n + r.requestCount, 0);
  const endpoints = unsupported.length;
  return (
    <Banner kind="warn">
      <strong>
        {`${count(requests)} ${requests === 1 ? "request" : "requests"} on ${count(endpoints)} ${endpoints === 1 ? "endpoint" : "endpoints"} ${requests === 1 ? "uses" : "use"} traffic this version does not analyse.`}
      </strong>{" "}
      WebSocket messages are not read, and GraphQL requests are grouped by URL, not by operation.
      These endpoints carry the unsupported label in the list and are exported like other endpoints.
    </Banner>
  );
}
