// The Evidence tab (C9.7a, SPEC F7, handoff S03i): the endpoint's captured requests as strata in
// time order, newest on top, one row per entry (find number, the HAR's own clock, status, HAR
// time, redacted path). The list is a virtualized listbox (ADR-0031) that asks the worker for
// the pages it draws; selection follows the keyboard cursor and shows that entry's redacted
// request and response through the code viewer. Beside it: the original paths and the
// diagnostics that name this endpoint's entries. Everything is Safe text, rendered as text.
import { PathText } from "../sidebar/TemplatePath";
import { useVirtualizer } from "@tanstack/react-virtual";
import { useEffect, useId, useLayoutEffect, useRef, useState, type KeyboardEvent } from "react";
import type {
  EndpointDetail,
  EndpointRow,
  EvidenceView,
  StratumView,
} from "../../engine/view/types";
import type { EvidenceState, StrataState } from "../../state/store";
import { CodeViewer } from "../body/CodeViewer";
import { headLines, MessageBody } from "../body/MessageTab";
import { count, ms } from "../detail/overviewText";
import { diagnosticText } from "../importText";
import { EvidenceChip, statusClassOf } from "../primitives/Chips";
import { FindNumber, padFind } from "../primitives/FindNumber";

/** Mirrors --size-row; used only where no stylesheet is loaded (unit tests). */
const ROW_HEIGHT_FALLBACK = 30;
const OVERSCAN = 8;
/** Original paths beside the strata before "more in Overview" (display only, handoff S03i). */
const PATHS_SHOWN = 5;
/** Diagnostics listed before "Show all" (display only; every one sent stays reachable). */
const DIAGNOSTICS_SHOWN = 6;

interface Props {
  row: EndpointRow;
  detail: EndpointDetail;
  largest: number;
  strataOf: (offset: number) => StrataState | undefined;
  loadStrata: (offset: number) => void;
  /** The index in time order of a find number of this endpoint, or null. */
  jumpTo: (find: number) => Promise<number | null>;
  evidenceOf: (entryId: number) => EvidenceState | undefined;
  loadEvidence: (entryId: number) => void;
}

/** A visually hidden comma between the row's cells, so the name read from the row's content
 *  (C11.1, WCAG 2.5.3) has one part per cell. Positioned absolutely: it takes no grid cell. */
const Sep = () => <span className="visually-hidden">,</span>;

function Stratum({ r, largest }: { r: StratumView; largest: number }) {
  const cls = r.status === undefined ? null : statusClassOf(r.status);
  return (
    <>
      <FindNumber value={r.entryId} largest={largest} />
      <Sep />{" "}
      <span className="stratum-time" title={r.date}>
        {r.clock ?? "time not recorded"}
      </span>
      <Sep />{" "}
      <span className="stratum-status">
        {cls === null ? null : <span className="swatch" data-class={cls} aria-hidden="true" />}
        {r.status === undefined ? null : <span className="visually-hidden">status </span>}
        {r.status === undefined ? "no status" : String(r.status)}
      </span>
      <Sep />{" "}
      <span className="stratum-ms">
        {r.durationMs === undefined ? "no time" : ms(r.durationMs)}
      </span>
      <Sep />{" "}
      <span className="stratum-url" title={r.path}>
        <PathText text={r.path} />
      </span>
    </>
  );
}

function EntryView({ e, largest }: { e: EvidenceView; largest: number }) {
  const res = e.response;
  return (
    <section className="entry-view" aria-label={`Entry № ${padFind(e.entryId, largest)}`}>
      <p className="section-caption">
        Entry № {padFind(e.entryId, largest)} · request and response, redacted
      </p>
      <p className="entry-url">
        <span className="entry-url-caption">Original URL</span>
        <span className="entry-url-text">{e.request.url}</span>
      </p>
      <CodeViewer
        label="Request head"
        lines={headLines(`${e.request.method} ${e.request.url}`, e.request.headers, e.entryId)}
      />
      <MessageBody side="request" e={e} />
      {res === undefined ? (
        <p className="body-note">No response was observed for this entry.</p>
      ) : (
        <>
          <CodeViewer
            label="Response head"
            lines={headLines(
              `${res.status === undefined ? "status not readable" : String(res.status)} ${res.statusText ?? ""}`.trimEnd(),
              res.headers,
              e.entryId,
            )}
          />
          <MessageBody side="response" e={e} />
        </>
      )}
    </section>
  );
}

export function EvidenceTab(props: Props) {
  const { row, detail, largest, strataOf, loadStrata, jumpTo, evidenceOf, loadEvidence } = props;
  const scroller = useRef<HTMLDivElement>(null);
  const listId = useId();
  const jumpId = useId();
  const [rowHeight, setRowHeight] = useState(ROW_HEIGHT_FALLBACK);
  const [active, setActive] = useState<number | null>(null);
  const [selected, setSelected] = useState<number | null>(null);
  const [jump, setJump] = useState("");
  const [jumpNote, setJumpNote] = useState<string | null>(null);
  const [allDiagnostics, setAllDiagnostics] = useState(false);
  useLayoutEffect(() => {
    const el = scroller.current;
    if (el === null) return;
    const h = parseFloat(getComputedStyle(el).getPropertyValue("--size-row"));
    if (Number.isFinite(h) && h > 0) setRowHeight(h);
  }, []);

  const first = strataOf(0);
  // Asks only for pages not yet asked: a failed page is not retried in a loop.
  useEffect(() => {
    if (first === undefined) loadStrata(0);
  }, [first, loadStrata]);
  const firstPage = first?.kind === "ready" ? first.page : null;
  const total = firstPage?.total ?? 0;
  /** The worker's page size: every page but the last is full. */
  const size = Math.max(1, firstPage?.rows.length ?? 1);
  const pageOf = (index: number) => Math.floor(index / size) * size;
  const rowAt = (index: number): StratumView | undefined => {
    const p = strataOf(pageOf(index));
    return p?.kind === "ready" ? p.page.rows[index - p.page.offset] : undefined;
  };

  const virtualizer = useVirtualizer({
    count: total,
    getScrollElement: () => scroller.current,
    estimateSize: () => rowHeight,
    overscan: OVERSCAN,
  });
  const items = virtualizer.getVirtualItems();
  const fromPage = items.length === 0 ? 0 : pageOf(items[0]?.index ?? 0);
  const toPage = items.length === 0 ? 0 : pageOf(items[items.length - 1]?.index ?? 0);
  useEffect(() => {
    if (firstPage === null) return;
    for (let o = fromPage; o <= toPage; o += size) if (strataOf(o) === undefined) loadStrata(o);
  }, [firstPage, fromPage, toPage, size, strataOf, loadStrata]);

  const chosen = selected === null ? undefined : rowAt(selected);
  const chosenId = chosen?.entryId;
  useEffect(() => {
    if (chosenId !== undefined) loadEvidence(chosenId);
  }, [chosenId, loadEvidence]);
  const ev = chosenId === undefined ? undefined : evidenceOf(chosenId);

  const moveTo = (index: number, select = true) => {
    if (total === 0) return;
    const next = Math.min(total - 1, Math.max(0, index));
    setActive(next);
    if (select) setSelected(next);
    virtualizer.scrollToIndex(next, { align: "auto" });
  };
  const current = active ?? selected ?? 0;
  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.altKey || e.ctrlKey || e.metaKey) return;
    const pageRows = Math.max(1, Math.floor((scroller.current?.clientHeight ?? 0) / rowHeight) - 1);
    const keys: Record<string, () => void> = {
      ArrowDown: () => moveTo(current + 1),
      ArrowUp: () => moveTo(current - 1),
      PageDown: () => moveTo(current + pageRows),
      PageUp: () => moveTo(current - pageRows),
      Home: () => moveTo(0),
      End: () => moveTo(total - 1),
    };
    const run = keys[e.key];
    if (run === undefined) return;
    e.preventDefault();
    run();
  };
  const goTo = async (find: number) => {
    const at = await jumpTo(find);
    if (at === null) {
      setJumpNote(`№ ${padFind(find, largest)} is not one of this endpoint's requests.`);
      return;
    }
    setJumpNote(null);
    moveTo(at);
  };
  const onJump = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key !== "Enter") return;
    const find = Number.parseInt(jump, 10);
    if (Number.isSafeInteger(find) && find > 0) void goTo(find);
    else setJumpNote("Type a find number: the entry's position in the HAR file.");
  };

  // The rows in view, not the overscan drawn around them.
  const top = virtualizer.scrollOffset ?? 0;
  const height = virtualizer.scrollRect?.height ?? 0;
  const shown =
    total === 0 || height === 0
      ? null
      : [Math.floor(top / rowHeight), Math.min(total, Math.ceil((top + height) / rowHeight)) - 1];
  const claim = detail.templateClaim;
  const paths = detail.originalPaths.slice(0, PATHS_SHOWN);
  const morePaths = detail.originalPathCount - paths.length;

  return (
    <div className="evidence">
      <div className="evidence-main">
        <p className="section-caption">
          Captured requests in time order · origin{" "}
          <span className="evidence-origin">{row.origin}</span>
        </p>
        <p className="strata-key">
          <span>Each row:</span>
          <EvidenceChip level="Observed once" />
          <span>Grouping:</span>
          <span className="strata-key-claim">
            <EvidenceChip level={claim.level} />
            <span className="claim-support">
              {count(claim.support)} of {count(claim.outOf)} requests
            </span>
          </span>
        </p>
        <div className="strata-frame">
          <div
            ref={scroller}
            className="strata-list"
            role="listbox"
            aria-label={`Captured requests, newest first, ${count(total)}`}
            tabIndex={0}
            aria-activedescendant={active === null ? undefined : `${listId}-${String(active)}`}
            onKeyDown={onKeyDown}
            onFocus={() => {
              if (active === null && total > 0) moveTo(current, false);
            }}
          >
            {first === undefined || first.kind === "loading" ? (
              <p className="body-note">Reading the requests of this endpoint…</p>
            ) : first.kind === "failed" ? (
              <p className="body-note">The requests of this endpoint could not be read.</p>
            ) : (
              <div className="strata-body" style={{ height: virtualizer.getTotalSize() }}>
                {items.map((v) => {
                  const r = rowAt(v.index);
                  return (
                    <div
                      key={v.index}
                      id={`${listId}-${String(v.index)}`}
                      className="strata-option"
                      role="option"
                      style={{ top: v.start, height: v.size }}
                      data-active={v.index === active || undefined}
                      aria-selected={v.index === selected}
                      aria-setsize={total}
                      aria-posinset={v.index + 1}
                      onClick={() => moveTo(v.index)}
                    >
                      {r === undefined ? (
                        <span className="stratum-reading">Reading…</span>
                      ) : (
                        <Stratum r={r} largest={largest} />
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
          <div className="strata-foot">
            <p>
              Oldest at the bottom, newest on top.
              {shown === null
                ? null
                : ` Rows ${count((shown[0] ?? 0) + 1)}–${count((shown[1] ?? 0) + 1)} of ${count(total)}.`}
            </p>
            <label className="strata-jump" htmlFor={jumpId}>
              Jump to
            </label>
            <span className="field strata-field">
              <span aria-hidden="true">№</span>
              <input
                id={jumpId}
                inputMode="numeric"
                autoComplete="off"
                value={jump}
                onChange={(e) => setJump(e.currentTarget.value)}
                onKeyDown={onJump}
              />
            </span>
          </div>
          <p className="strata-note" role="status">
            {jumpNote}
          </p>
        </div>
        {chosenId === undefined ? (
          <p className="body-note">Select a request to see its redacted request and response.</p>
        ) : ev === undefined || ev.kind === "loading" ? (
          <p className="body-note">Reading this entry…</p>
        ) : ev.kind === "failed" ? (
          <p className="body-note">This entry could not be read.</p>
        ) : (
          <EntryView e={ev.evidence} largest={largest} />
        )}
      </div>
      <aside className="evidence-aside">
        <p className="section-caption">Original paths · {count(detail.originalPathCount)}</p>
        <ul className="evidence-paths">
          {paths.map((p) => (
            <li key={p.path}>
              <PathText text={p.path} />
            </li>
          ))}
        </ul>
        {morePaths > 0 ? (
          <p className="originals-more">{count(morePaths)} more in Overview</p>
        ) : null}
        <section aria-label="Diagnostics for this endpoint">
          <p className="section-caption">
            Diagnostics for this endpoint · {count(firstPage?.diagnosticCount ?? 0)}
          </p>
          {firstPage === null ? null : firstPage.diagnostics.length === 0 ? (
            <p className="originals-more">None of this endpoint&rsquo;s entries has one.</p>
          ) : (
            <ul className="evidence-diagnostics">
              {(allDiagnostics
                ? firstPage.diagnostics
                : firstPage.diagnostics.slice(0, DIAGNOSTICS_SHOWN)
              ).map((d, i) => (
                <li key={i}>
                  {d.entryId === undefined ? (
                    <span />
                  ) : (
                    <button
                      type="button"
                      className="diag-find"
                      aria-label={`№ ${padFind(d.entryId, largest)}, show this entry`}
                      onClick={() => void goTo(d.entryId as number)}
                    >
                      № {padFind(d.entryId, largest)}
                    </button>
                  )}
                  <span>{diagnosticText(d)}</span>
                </li>
              ))}
            </ul>
          )}
          {firstPage !== null && firstPage.diagnostics.length > DIAGNOSTICS_SHOWN ? (
            <button
              type="button"
              className="values-more"
              aria-expanded={allDiagnostics}
              onClick={() => setAllDiagnostics((v) => !v)}
            >
              {allDiagnostics ? "Show fewer" : `Show all ${count(firstPage.diagnostics.length)}`}
            </button>
          ) : null}
          {firstPage !== null && firstPage.diagnosticCount > firstPage.diagnostics.length ? (
            <p className="originals-more">
              The first {count(firstPage.diagnostics.length)} of {count(firstPage.diagnosticCount)}{" "}
              are listed (view limit).
            </p>
          ) : null}
        </section>
      </aside>
    </div>
  );
}
