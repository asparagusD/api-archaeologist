// Unsupported traffic noticed (C9.9a, handoff S06h, A3, SPEC §10): the endpoints the tool
// labelled "unsupported" (WebSocket upgrades, GraphQL) counted, with what the tool does and does
// not do with them: they are listed and analysed as plain HTTP, but left out of exports (SPEC
// §10); WebSocket messages are not read and GraphQL operations at one URL merge into one endpoint.
// Rows carry no class mark; the Traffic filter's "unsupported" chip is where the class shows.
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
        {`${count(requests)} ${requests === 1 ? "request" : "requests"} on ${count(endpoints)} ${endpoints === 1 ? "endpoint" : "endpoints"} ${requests === 1 ? "uses" : "use"} traffic this version analyses only as plain HTTP.`}
      </strong>{" "}
      WebSocket messages are not read, and GraphQL operations sent to one URL are merged into one
      endpoint. The Traffic filter counts them as &quot;unsupported&quot;, and they are left out of
      exports.
    </Banner>
  );
}
