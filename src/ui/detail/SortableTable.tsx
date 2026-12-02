// A data table with sortable columns (C9.5): native table semantics (caption via aria-label,
// column headers, aria-sort on the sorted column), a button per sortable header so Tab and
// Enter sort it, and stable sorting from the given order, so ties keep the engine's order.
// Rows may be split into groups, each after a heading row spanning the table (A21). The first
// press sorts ascending, the next descending; another column starts again from ascending.
import { useState, type ReactNode } from "react";
import { Icon } from "../primitives/Icon";

export interface Column<T> {
  readonly key: string;
  readonly label: string;
  readonly render: (row: T) => ReactNode;
  /** Present for sortable columns. */
  readonly compare?: (a: T, b: T) => number;
  readonly numeric?: boolean;
}

export interface RowGroup<T> {
  /** Heading row text; omitted for the first, ungrouped rows. */
  readonly heading?: ReactNode;
  readonly rows: readonly T[];
}

interface Props<T> {
  label: string;
  columns: readonly Column<T>[];
  groups: readonly RowGroup<T>[];
  rowKey: (row: T) => string;
  /** The row's accessible name (the parameter or header name). */
  rowLabel: (row: T) => string;
}

type Sort = { readonly key: string; readonly dir: "ascending" | "descending" } | null;

export function SortableTable<T>({ label, columns, groups, rowKey, rowLabel }: Props<T>) {
  const [sort, setSort] = useState<Sort>(null);
  const column = sort === null ? undefined : columns.find((c) => c.key === sort.key);
  const order = (rows: readonly T[]) => {
    if (column?.compare === undefined || sort === null) return rows;
    const sign = sort.dir === "ascending" ? 1 : -1;
    const cmp = column.compare;
    return [...rows].sort((a, b) => sign * cmp(a, b));
  };
  const press = (key: string) =>
    setSort((s) =>
      s?.key === key && s.dir === "ascending"
        ? { key, dir: "descending" }
        : { key, dir: "ascending" },
    );
  return (
    <table className="data-table" aria-label={label}>
      <thead>
        <tr>
          {columns.map((c) => (
            <th
              key={c.key}
              scope="col"
              data-col={c.key}
              className={c.numeric === true ? "num" : undefined}
              aria-sort={
                c.compare === undefined ? undefined : sort?.key === c.key ? sort.dir : "none"
              }
            >
              {c.compare === undefined ? (
                c.label
              ) : (
                <button type="button" className="sort" onClick={() => press(c.key)}>
                  {c.label}
                  {/* One chevron that turns (C10.4d): the rows themselves reorder at once. */}
                  <span
                    className="sort-mark"
                    aria-hidden="true"
                    data-dir={sort?.key === c.key ? sort.dir : undefined}
                  >
                    {sort?.key === c.key ? <Icon name="chevronDown" /> : null}
                  </span>
                </button>
              )}
            </th>
          ))}
        </tr>
      </thead>
      {groups.map((g, i) => (
        <tbody key={i}>
          {g.heading === undefined ? null : (
            <tr className="data-group">
              <th scope="colgroup" colSpan={columns.length}>
                {g.heading}
              </th>
            </tr>
          )}
          {order(g.rows).map((r) => (
            <tr key={rowKey(r)} aria-label={rowLabel(r)}>
              {columns.map((c) => (
                <td key={c.key} data-col={c.key} className={c.numeric === true ? "num" : undefined}>
                  {c.render(r)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      ))}
    </table>
  );
}
