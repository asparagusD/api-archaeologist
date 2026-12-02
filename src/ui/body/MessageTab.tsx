// The Request and Response tabs (C9.6a, SPEC F5, handoff S03d, S03f, S03g, S06d). A selector
// for the body group (status and content type, from the worker's schema view), a sample picker
// by find number, then the chosen entry: its head reconstructed from method or status and
// headers (a HAR keeps no raw message text), and its body. JSON is re-indented by token from the
// redacted text, never parsed into values (A15); other text is shown as captured; withheld
// values are hatched bars. A body without a schema says why, with its content type. Everything
// is text.
import { useEffect, useId, useState } from "react";
import type { EndpointDetail, EvidenceView, SchemaGroupView } from "../../engine/view/types";
import type { EvidenceState, SchemasState } from "../../state/store";
import { padFind } from "../primitives/FindNumber";
import { count } from "../detail/overviewText";
import { CodeViewer } from "./CodeViewer";
import { bodyLines, textLines, WITHHELD, type Line, type Token } from "./jsonLines";

export type Side = "request" | "response";

interface Props {
  side: Side;
  detail: EndpointDetail;
  schemas: SchemasState | undefined;
  evidenceOf: (entryId: number) => EvidenceState | undefined;
  loadSchemas: () => void;
  loadEvidence: (entryId: number) => void;
  largest: number;
}

const SIDE: Readonly<Record<Side, string>> = { request: "Request", response: "Response" };

function groupLabel(g: SchemaGroupView): string {
  const parts = [
    ...(g.status === undefined ? [] : [String(g.status)]),
    g.mediaType ?? "no content type",
    `${count(g.bodies)} ${g.bodies === 1 ? "body" : "bodies"}`,
  ];
  return parts.join(" · ");
}

/** "Name: value" lines; a withheld value is a withheld token, whatever its text, carrying its
 *  reveal reference when the worker gave one. */
export function headLines(
  first: string,
  headers: EvidenceView["request"]["headers"],
  entryId?: number,
): Line[] {
  const head: Line[] = textLines(first);
  for (const h of headers) {
    const tokens: Token[] = [{ kind: "text", text: `${h.name}: ` }];
    if (h.redacted)
      tokens.push({
        kind: "withheld",
        text: WITHHELD,
        ...(h.field === undefined || entryId === undefined
          ? {}
          : { reveal: { entryId, field: h.field } }),
      });
    else tokens.push(...(textLines(h.value)[0]?.tokens ?? []));
    head.push({ indent: 0, tokens });
  }
  return head;
}

export function MessageBody({ side, e }: { side: Side; e: EvidenceView }) {
  const body = side === "request" ? e.request.body : e.response?.body;
  const media = body?.mediaType;
  const what = `${SIDE[side]} body`;
  if (body === undefined || body.state === "empty")
    return <p className="body-note">No {side} body in this entry.</p>;
  if (body.state === "binary")
    return (
      <p className="body-note">
        Binary body ({media ?? "no content type"}): not shown; automatic schema inference
        unavailable.
      </p>
    );
  if (body.state === "too-large")
    return (
      <p className="body-note">
        Body over the size limit: not displayed or analysed ({media ?? "no content type"}).
      </p>
    );
  if (body.state === "too-deep")
    return <p className="body-note">Body nested deeper than the parsing limit: not displayed.</p>;
  const { lines, formatted } = bodyLines(body.text ?? "", media);
  const isJson = (media ?? "").toLowerCase().includes("json");
  return (
    <>
      <p className="body-note">
        {formatted
          ? "Captured text, re-indented."
          : isJson
            ? "Not valid JSON: shown as captured."
            : `${media ?? "No content type"}: automatic schema inference unavailable. Shown as captured text.`}
      </p>
      <CodeViewer label={what} lines={lines} />
    </>
  );
}

export function MessageTab(props: Props) {
  const { side, detail, schemas, evidenceOf, loadSchemas, loadEvidence, largest } = props;
  const groupId = useId();
  const sampleId = useId();
  useEffect(() => {
    if (schemas === undefined) loadSchemas();
  }, [schemas, loadSchemas]);
  const groups =
    schemas?.kind === "ready" ? schemas.groups.filter((g) => g.direction === side) : [];
  const [groupIndex, setGroupIndex] = useState(0);
  const group = groups[groupIndex] ?? groups[0];
  // Without a body group, any entry of the endpoint still shows the head.
  const ids: readonly number[] =
    group?.entryIds ?? (schemas?.kind === "ready" ? detail.templateClaim.entryIds : []);
  const total = group?.entryCount ?? detail.templateClaim.entryCount;
  const [chosen, setChosen] = useState<number | null>(null);
  const entryId = chosen !== null && ids.includes(chosen) ? chosen : (ids[0] ?? null);
  useEffect(() => {
    if (entryId !== null) loadEvidence(entryId);
  }, [entryId, loadEvidence]);
  const ev = entryId === null ? undefined : evidenceOf(entryId);

  if (schemas === undefined || schemas.kind === "loading")
    return <p className="body-note">Reading the bodies of this endpoint…</p>;
  if (schemas.kind === "failed")
    return <p className="body-note">The bodies of this endpoint could not be read.</p>;

  return (
    <div className="message">
      <div className="message-pickers">
        <span className="sidebar-caption">{SIDE[side]} sample</span>
        {groups.length > 0 ? (
          <select
            className="select"
            name={`${side}-group`}
            aria-label="Status and content type"
            id={groupId}
            value={String(groups.indexOf(group as SchemaGroupView))}
            onChange={(e) => {
              setGroupIndex(Number(e.currentTarget.value));
              setChosen(null);
            }}
          >
            {groups.map((g, i) => (
              <option key={i} value={String(i)}>
                {groupLabel(g)}
              </option>
            ))}
          </select>
        ) : null}
        {ids.length > 0 ? (
          <select
            className="select"
            name={`${side}-sample`}
            aria-label="Sample"
            id={sampleId}
            value={String(entryId)}
            onChange={(e) => setChosen(Number(e.currentTarget.value))}
          >
            {ids.map((id, i) => (
              <option key={id} value={String(id)}>
                № {padFind(id, largest)} · {count(i + 1)} of {count(total)}
              </option>
            ))}
          </select>
        ) : null}
      </div>
      {groups.length === 0 ? (
        <p className="body-note">
          No {side} body was captured for this endpoint (
          {side === "request"
            ? `${count(detail.bodies.request)} of ${count(detail.bodies.of)}`
            : `${count(detail.bodies.response)} of ${count(detail.bodies.of)}`}{" "}
          entries carried one).
        </p>
      ) : null}
      {ev === undefined || ev.kind === "loading" ? (
        <p className="body-note">Reading this entry…</p>
      ) : ev.kind === "failed" ? (
        <p className="body-note">This entry could not be read.</p>
      ) : (
        <>
          <p className="body-note">
            Reconstructed from the entry&rsquo;s{" "}
            {side === "request" ? "method, URL and headers" : "status and headers"}: a HAR keeps no
            raw message text.
          </p>
          <CodeViewer
            label={`${SIDE[side]} head`}
            lines={
              side === "request"
                ? headLines(
                    `${ev.evidence.request.method} ${ev.evidence.request.url}`,
                    ev.evidence.request.headers,
                    ev.evidence.entryId,
                  )
                : headLines(
                    `${ev.evidence.response?.status === undefined ? "status not readable" : String(ev.evidence.response.status)} ${ev.evidence.response?.statusText ?? ""}`.trimEnd(),
                    ev.evidence.response?.headers ?? [],
                    ev.evidence.entryId,
                  )
            }
          />
          {groups.length > 0 ? <MessageBody side={side} e={ev.evidence} /> : null}
        </>
      )}
    </div>
  );
}
