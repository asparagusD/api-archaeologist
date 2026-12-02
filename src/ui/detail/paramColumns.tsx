// Table columns shared by the Parameters and Headers tabs (C9.5). Each cell draws one claim:
// the name as observed, the type through its evidence level, presence as a pie with k of n, the
// observed values (withheld ones hatched), the first find number, and the row's level in words.
// Sorting compares Safe text by code point (case folded for names), counts numerically.
import type { ParameterView } from "../../engine/view/types";
import { Evidence, EvidenceRule } from "../primitives/Evidence";
import { FindNumber } from "../primitives/FindNumber";
import { PresencePie } from "../primitives/PresencePie";
import type { Column } from "./SortableTable";
import { ValuesCell } from "./ValuesCell";

const byText = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);
const firstFind = (p: ParameterView) => p.nameClaim.entryIds[0] ?? Number.MAX_SAFE_INTEGER;
const LOCATION_ORDER = ["path", "query", "header"];

/** The Key's short word for a level; the full level is in the cell's title. */
const SHORT: Readonly<Record<string, string>> = {
  "Observed once": "Observed",
  "Observed multiple times": "Observed",
  "Inferred from multiple samples": "Inferred",
  Uncertain: "Uncertain",
};

export function columns(
  largest: number,
  which: { location: boolean; type: boolean; evidence: boolean },
): Column<ParameterView>[] {
  const all: (Column<ParameterView> | false)[] = [
    which.location && {
      key: "in",
      label: "In",
      render: (p) => p.location,
      compare: (a, b) => LOCATION_ORDER.indexOf(a.location) - LOCATION_ORDER.indexOf(b.location),
    },
    {
      key: "name",
      label: "Name",
      render: (p) => <span className="cell-name">{p.name}</span>,
      compare: (a, b) => byText(a.name.toLowerCase(), b.name.toLowerCase()),
    },
    which.type && {
      key: "type",
      label: "Type",
      render: (p) => <Evidence level={p.typeClaim.level}>{p.type}</Evidence>,
      compare: (a, b) => byText(a.type, b.type),
    },
    {
      key: "presence",
      label: "Presence",
      render: (p) => <PresencePie k={p.seenIn} n={p.of} size="sm" noun="requests" />,
      compare: (a, b) => a.seenIn / Math.max(1, a.of) - b.seenIn / Math.max(1, b.of),
    },
    {
      key: "values",
      label: "Values seen",
      render: (p) => <ValuesCell values={p.values} more={p.moreValues} />,
    },
    {
      key: "first",
      label: "First",
      render: (p) =>
        p.nameClaim.entryIds[0] === undefined ? null : (
          <FindNumber value={p.nameClaim.entryIds[0]} largest={largest} />
        ),
      compare: (a, b) => firstFind(a) - firstFind(b),
    },
    which.evidence && {
      key: "evidence",
      label: "Evidence",
      render: (p) => (
        <span className="cell-ev" title={p.typeClaim.level}>
          <EvidenceRule level={p.typeClaim.level} length="sm" />
          {SHORT[p.typeClaim.level]}
        </span>
      ),
    },
  ];
  return all.filter((c): c is Column<ParameterView> => c !== false);
}

export const rowKey = (p: ParameterView) => `${p.location}:${p.name}`;
export const rowLabel = (p: ParameterView) => `${p.location} ${p.name}`;
