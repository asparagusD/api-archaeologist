// The endpoint list (C9.3, SPEC F3 rows, handoff sidebar S03, S06j): a virtualized listbox
// (ADR-0031). The listbox keeps focus and points at the active row with aria-activedescendant;
// the active row is always kept mounted, and every option carries its position in the real total,
// so a screen reader hears "3 of 2,000" however few rows are drawn. Rows are placed with `top`,
// leaving `transform` to motion (C10). With several origins the rows are grouped under an origin
// header, in the order the origins first appear in the sorted list. Text only, never markup.
import { defaultRangeExtractor, useVirtualizer, type Range } from "@tanstack/react-virtual";
import {
  useCallback,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
  type RefObject,
} from "react";
import type { EndpointRow as Row } from "../../engine/view/types";
import { SETTLE_ROWS } from "../../motion/tokens";
import { markTravel } from "../detail/selectionTravel";
import type { Point } from "../../motion/flip";
import { playReorder } from "./reorder";
import { EndpointRow, rowLabel } from "./EndpointRow";

/** Mirrors --size-row; used only where no stylesheet is loaded (unit tests). */
const ROW_HEIGHT_FALLBACK = 30;
const OVERSCAN = 8;

type Item =
  | { readonly kind: "header"; readonly origin: string; readonly count: number }
  | { readonly kind: "row"; readonly row: Row; readonly pos: number };

interface Layout {
  readonly items: readonly Item[];
  /** Item index of each option, in option order. */
  readonly optionAt: readonly number[];
  /** Option index of each endpoint id. */
  readonly optionOf: ReadonlyMap<string, number>;
}

/** Rows in list order; with several origins, grouped under headers (first appearance first). */
function layoutOf(rows: readonly Row[]): Layout {
  const origins = new Map<string, Row[]>();
  for (const r of rows) {
    const group = origins.get(r.origin);
    if (group === undefined) origins.set(r.origin, [r]);
    else group.push(r);
  }
  const items: Item[] = [];
  const optionAt: number[] = [];
  const optionOf = new Map<string, number>();
  for (const [origin, group] of origins) {
    if (origins.size > 1) items.push({ kind: "header", origin, count: group.length });
    for (const row of group) {
      optionOf.set(row.id, optionAt.length);
      optionAt.push(items.length);
      items.push({ kind: "row", row, pos: optionAt.length });
    }
  }
  return { items, optionAt, optionOf };
}

interface Props {
  rows: readonly Row[];
  selectedId: string | null;
  onSelect: (endpointId: string) => void;
  /** The first rows settle after an import (C10.2, storyboard 1); CSS plays it once. */
  settle?: boolean;
  /** Where the drawn rows were before a pointer-chosen sort (C10.4d); taken once. */
  reorderFrom?: RefObject<Map<string, Point> | null>;
}

export function EndpointList(props: Props) {
  const scroller = useRef<HTMLDivElement>(null);
  const [rowHeight, setRowHeight] = useState(ROW_HEIGHT_FALLBACK);
  // The row height comes from the token, so a density change re-keys the virtualizer.
  useLayoutEffect(() => {
    const el = scroller.current;
    if (el === null) return;
    const h = parseFloat(getComputedStyle(el).getPropertyValue("--size-row"));
    if (Number.isFinite(h) && h > 0) setRowHeight(h);
  }, []);
  return <VirtualList key={rowHeight} {...props} scroller={scroller} rowHeight={rowHeight} />;
}

function VirtualList({
  rows,
  selectedId,
  onSelect,
  scroller,
  rowHeight,
  settle = false,
  reorderFrom,
}: Props & { scroller: RefObject<HTMLDivElement | null>; rowHeight: number }) {
  const listId = useId();
  const { items, optionAt, optionOf } = useMemo(() => layoutOf(rows), [rows]);
  const count = optionAt.length;
  /** The keyboard cursor, by endpoint id: it survives filtering and sorting while listed. */
  const [activeId, setActiveId] = useState<string | null>(null);
  const activeIndex = activeId === null ? undefined : optionOf.get(activeId);
  const activeItem = activeIndex === undefined ? undefined : optionAt[activeIndex];

  const rangeExtractor = useCallback(
    (range: Range) => {
      const base = defaultRangeExtractor(range);
      if (activeItem === undefined || base.includes(activeItem)) return base;
      return [...base, activeItem].sort((a, b) => a - b);
    },
    [activeItem],
  );
  const virtualizer = useVirtualizer({
    count: items.length,
    getScrollElement: () => scroller.current,
    estimateSize: () => rowHeight,
    overscan: OVERSCAN,
    rangeExtractor,
  });

  // A pointer-chosen sort: the rows drawn in both orders slide to their new places.
  useLayoutEffect(() => {
    const before = reorderFrom?.current ?? null;
    const el = scroller.current;
    if (before === null || reorderFrom === undefined || el === null) return;
    reorderFrom.current = null;
    playReorder(el, before);
  }, [rows, reorderFrom, scroller]);

  const optionId = (pos: number) => `${listId}-o${String(pos)}`;
  const rowAt = (index: number): Row | undefined => {
    const item = items[optionAt[index] ?? -1];
    return item?.kind === "row" ? item.row : undefined;
  };
  /** Where the cursor starts: the active row, else the selection, else the first row. */
  const current = activeIndex ?? (selectedId === null ? undefined : optionOf.get(selectedId)) ?? 0;

  const moveTo = (index: number) => {
    if (count === 0) return;
    const next = Math.min(count - 1, Math.max(0, index));
    const row = rowAt(next);
    if (row === undefined) return;
    setActiveId(row.id);
    const item = optionAt[next];
    if (item !== undefined) virtualizer.scrollToIndex(item, { align: "auto" });
  };
  const select = (index: number, travel = false) => {
    const row = rowAt(index);
    if (row === undefined) return;
    // Enter travels the row into the header (ADR-0035); Space and arrows never do.
    const option = travel ? document.getElementById(optionId(index + 1)) : null;
    if (option !== null) markTravel(row.id, option.querySelector(".endpoint-path") ?? option);
    onSelect(row.id);
  };
  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.altKey || e.ctrlKey || e.metaKey) return;
    const page = Math.max(1, Math.floor((scroller.current?.clientHeight ?? 0) / rowHeight) - 1);
    const keys: Record<string, () => void> = {
      ArrowDown: () => moveTo(current + 1),
      ArrowUp: () => moveTo(current - 1),
      PageDown: () => moveTo(current + page),
      PageUp: () => moveTo(current - page),
      Home: () => moveTo(0),
      End: () => moveTo(count - 1),
      Enter: () => select(current, true),
      " ": () => select(current),
    };
    const run = keys[e.key];
    if (run === undefined) return;
    e.preventDefault();
    run();
  };

  const activePos = activeIndex === undefined ? null : activeIndex + 1;

  return (
    <div
      ref={scroller}
      className="endpoint-list"
      role="listbox"
      aria-label="Endpoints"
      tabIndex={0}
      aria-activedescendant={activePos === null ? undefined : optionId(activePos)}
      data-settle={settle || undefined}
      onKeyDown={onKeyDown}
      onFocus={() => {
        if (activeIndex === undefined && count > 0) moveTo(current);
      }}
    >
      <div className="endpoint-list-body" style={{ height: virtualizer.getTotalSize() }}>
        {virtualizer.getVirtualItems().map((v) => {
          const item = items[v.index];
          if (item === undefined) return null;
          // The first rows settle one after another; the index sets each one's delay.
          const settleAt = settle && v.index < SETTLE_ROWS ? v.index : null;
          const style = {
            top: v.start,
            height: v.size,
            ...(settleAt === null ? {} : { "--settle-i": settleAt }),
          } as CSSProperties;
          if (item.kind === "header")
            return (
              <div
                key={`h:${item.origin}`}
                className="endpoint-origin"
                data-origin={item.origin}
                style={style}
                data-settle-row={settleAt === null ? undefined : true}
                aria-hidden="true"
              >
                <span className="endpoint-origin-name">{item.origin}</span>
                <span className="endpoint-origin-count">
                  {item.count.toLocaleString("en-US")} {item.count === 1 ? "endpoint" : "endpoints"}
                </span>
              </div>
            );
          const { row, pos } = item;
          return (
            <div
              key={row.id}
              id={optionId(pos)}
              className="endpoint-option"
              role="option"
              style={style}
              data-settle-row={settleAt === null ? undefined : true}
              data-id={row.id}
              data-active={pos === activePos || undefined}
              aria-selected={row.id === selectedId}
              aria-setsize={count}
              aria-posinset={pos}
              aria-label={rowLabel(row)}
              onClick={(e) => {
                setActiveId(row.id);
                markTravel(
                  row.id,
                  e.currentTarget.querySelector(".endpoint-path") ?? e.currentTarget,
                );
                onSelect(row.id);
              }}
            >
              <EndpointRow row={row} />
            </div>
          );
        })}
      </div>
    </div>
  );
}
