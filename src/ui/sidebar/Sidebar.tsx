// The sidebar (C9.3, SPEC F3 and §6.3, handoff S03, S06g, S06j): search, origin and method
// filters, sort, the "k of n" count, the virtualized endpoint list or the no-matches state, and
// the traffic-class switches with their counts (A3: classes are the tool's inference, said in
// the group's name; hidden classes stay countable, so nothing seems to vanish). The rows arrive
// filtered and sorted from the store's selectors; this component only changes filters and sort.
// Search text is the user's own input. Ctrl+K, Ctrl+F and "/" focus the search; Escape clears it;
// ArrowDown moves into the list.
import { useEffect, useMemo, useRef, type ChangeEvent, type KeyboardEvent } from "react";
import type { EndpointRow, SafeText } from "../../engine/view/types";
import {
  classCounts,
  DEFAULT_FILTERS,
  methodsOf,
  originsOf,
  type Filters,
  type SortOrder,
} from "../../state/selectors";
import { Button, Kbd } from "../primitives/Button";
import { trafficLabel } from "../primitives/Chips";
import { SearchField } from "../primitives/Fields";
import { EndpointList } from "./EndpointList";
import { captureOrder } from "./reorder";
import { lastInput } from "../../motion/input";
import type { Point } from "../../motion/flip";

interface Props {
  /** Every row of the capture (for facets and counts). */
  allRows: readonly EndpointRow[];
  /** The rows to list: filtered and sorted. */
  rows: readonly EndpointRow[];
  filters: Filters;
  sort: SortOrder;
  selectedId: string | null;
  onSelect: (endpointId: string) => void;
  onFilter: (patch: Partial<Filters>) => void;
  onSort: (sort: SortOrder) => void;
  /** The first rows settle after an import (C10.2). */
  settle?: boolean;
  /** The worker's search of every original path for the current text (ADR-0043): still
   *  running, or it did not answer. Absent when not needed or done. */
  deepSearch?: "pending" | "failed" | undefined;
}

const count = (n: number) => n.toLocaleString("en-US");

const SORT_LABEL: Readonly<Record<SortOrder, string>> = {
  "requests-desc": "Requests, most first",
  "requests-asc": "Requests, fewest first",
  path: "Path",
  method: "Method",
};

/** True when the key event is typing into a field, where "/" is text, not a shortcut. */
function typing(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  return target.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName);
}

export function Sidebar(props: Props) {
  const { allRows, rows, filters, sort, onFilter } = props;
  const root = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  /** Row positions captured before a pointer-chosen sort (C10.4d). */
  const reorderFrom = useRef<Map<string, Point> | null>(null);
  const classes = useMemo(() => classCounts(allRows, filters.traffic), [allRows, filters.traffic]);
  const inScope = classes.reduce((n, c) => (c.shown ? n + c.count : n), 0);
  // Methods and origins are offered for the rows in the shown traffic classes only, so no
  // choice leads to a hidden-by-default origin with nothing listed.
  const scoped = useMemo(() => {
    const shown = new Set(classes.filter((c) => c.shown).map((c) => c.cls));
    return allRows.filter((r) => shown.has(r.trafficClass));
  }, [allRows, classes]);
  const methods = useMemo(() => methodsOf(scoped), [scoped]);
  const origins = useMemo(() => originsOf(scoped), [scoped]);
  const listedOrigins = new Set(rows.map((r) => r.origin)).size;

  useEffect(() => {
    const onKey = (e: globalThis.KeyboardEvent) => {
      const ctrl = e.ctrlKey && !e.altKey && !e.metaKey && !e.shiftKey;
      const key = e.key.toLowerCase();
      if ((ctrl && (key === "k" || key === "f")) || (e.key === "/" && !typing(e.target))) {
        e.preventDefault();
        searchRef.current?.focus();
        searchRef.current?.select();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const focusList = () => root.current?.querySelector<HTMLElement>(".endpoint-list")?.focus();

  const onSearchKey = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Escape" && filters.text !== "") {
      e.preventDefault();
      onFilter({ text: "" });
    } else if (e.key === "ArrowDown" && rows.length > 0) {
      e.preventDefault();
      focusList();
    }
  };

  /** All pressed means every method; a method switched off leaves the others listed. The last
   *  method still on stays on (an empty filter means "every method"). */
  const methodOn = (m: SafeText) => filters.methods.length === 0 || filters.methods.includes(m);
  const toggleMethod = (m: SafeText) => {
    const on = methods.filter((x) => (x === m ? !methodOn(x) : methodOn(x)));
    if (on.length === 0) return;
    onFilter({ methods: on.length === methods.length ? [] : on });
  };

  const onOrigin = (e: ChangeEvent<HTMLSelectElement>) => {
    const chosen = origins.find((o) => o === e.currentTarget.value);
    onFilter({ origins: chosen === undefined ? [] : [chosen] });
  };

  const clearSearch = () => {
    onFilter({ text: "" });
    searchRef.current?.focus();
  };
  const clearFilters = () => {
    onFilter({ ...DEFAULT_FILTERS, traffic: filters.traffic });
    searchRef.current?.focus();
  };

  return (
    <div className="sidebar" ref={root}>
      <div className="sidebar-filters">
        <SearchField
          ref={searchRef}
          label="Filter endpoints"
          name="endpoint-search"
          hint="Ctrl K"
          value={filters.text}
          onChange={(e) => onFilter({ text: e.currentTarget.value })}
          onKeyDown={onSearchKey}
          aria-keyshortcuts="Control+K Control+F /"
        />
        {origins.length > 1 ? (
          <label className="sidebar-row">
            <span className="sidebar-caption">Origin</span>
            <select
              className="select"
              name="origin"
              aria-label="Origin"
              value={filters.origins[0] ?? ""}
              onChange={onOrigin}
            >
              <option value="">All origins · {count(origins.length)}</option>
              {origins.map((o) => (
                <option key={o} value={o}>
                  {o}
                </option>
              ))}
            </select>
          </label>
        ) : null}
        <div className="sidebar-row">
          <span className="sidebar-caption" aria-hidden="true">
            Method
          </span>
          <div className="toggles" role="group" aria-label="Method">
            {methods.map((m) => (
              <button
                key={m}
                type="button"
                className="toggle method-toggle"
                aria-pressed={methodOn(m)}
                onClick={() => toggleMethod(m)}
              >
                {m}
              </button>
            ))}
          </div>
        </div>
        <label className="sidebar-row">
          <span className="sidebar-caption">Sort</span>
          <select
            className="select"
            name="sort"
            aria-label="Sort"
            value={sort}
            onChange={(e) => {
              // A sort chosen with the pointer reorders with motion; from the keyboard at once.
              const list = e.currentTarget
                .closest(".sidebar")
                ?.querySelector<HTMLElement>(".endpoint-list");
              if (lastInput() === "pointer" && list !== null && list !== undefined)
                reorderFrom.current = captureOrder(list);
              props.onSort(e.currentTarget.value as SortOrder);
            }}
          >
            {(Object.keys(SORT_LABEL) as SortOrder[]).map((s) => (
              <option key={s} value={s}>
                {SORT_LABEL[s]}
              </option>
            ))}
          </select>
        </label>
      </div>
      <p className="sidebar-count">
        {/* A status message (C11.1, WCAG 4.1.3): the count after each filter change is
            announced politely, without moving focus out of the search field. */}
        <span role="status">
          {rows.length === inScope
            ? `${count(inScope)} ${inScope === 1 ? "endpoint" : "endpoints"}`
            : `${count(rows.length)} of ${count(inScope)} endpoints`}
          {listedOrigins > 1 ? ` · ${count(listedOrigins)} origins` : ""}
        </span>
        <span aria-hidden="true">Req · Classes · Ev</span>
      </p>
      {rows.length === 0 && inScope > 0 && props.deepSearch === "pending" ? (
        <div className="sidebar-none" role="status" aria-label="Searching">
          <h3 className="sidebar-none-title">Searching every original path</h3>
          <p className="sidebar-none-text">
            Some endpoints have more original paths than the list holds; their full search is still
            running.
          </p>
        </div>
      ) : rows.length === 0 && inScope > 0 ? (
        <NoMatches
          text={filters.text.trim()}
          incomplete={props.deepSearch === "failed"}
          onClearSearch={clearSearch}
          onClearFilters={clearFilters}
        />
      ) : (
        <EndpointList
          rows={rows}
          selectedId={props.selectedId}
          onSelect={props.onSelect}
          settle={props.settle ?? false}
          reorderFrom={reorderFrom}
        />
      )}
      <div className="sidebar-traffic">
        <span className="sidebar-caption" aria-hidden="true">
          Traffic
        </span>
        <div className="toggles" role="group" aria-label="Traffic classes, inferred">
          {classes.map((c) => (
            <button
              key={c.cls}
              type="button"
              className="toggle"
              aria-pressed={c.shown}
              onClick={() => onFilter({ traffic: { ...filters.traffic, [c.cls]: !c.shown } })}
            >
              {trafficLabel(c.cls)} <span className="toggle-count">{count(c.count)}</span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

function NoMatches({
  text,
  incomplete,
  onClearSearch,
  onClearFilters,
}: {
  text: string;
  /** The full search of every original path did not answer (ADR-0043). */
  incomplete: boolean;
  onClearSearch: () => void;
  onClearFilters: () => void;
}) {
  const searched = text !== "";
  return (
    <div className="sidebar-none" role="status" aria-label="No matches">
      <h3 className="sidebar-none-title">
        {searched ? `No endpoint matches “${text}”` : "No endpoint matches these filters"}
      </h3>
      <p className="sidebar-none-text">
        {searched
          ? "Search looks at methods, paths, original paths and origins, within the filters above."
          : "The method, origin and traffic switches leave no endpoint listed."}
        {incomplete
          ? " The search of every original path did not answer, so original paths beyond the ones the list holds were not searched."
          : ""}
      </p>
      {searched ? (
        <Button size="sm" onClick={onClearSearch}>
          Clear search <Kbd>Esc</Kbd>
        </Button>
      ) : (
        <Button size="sm" onClick={onClearFilters}>
          Clear filters
        </Button>
      )}
    </div>
  );
}
