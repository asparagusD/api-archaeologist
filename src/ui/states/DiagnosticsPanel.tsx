// The diagnostics panel (C9.9a, handoff S06i, SPEC §6.2): every diagnostic group of the capture,
// docked under the main panel. A segmented filter by kind (skipped, warnings, notes), then one
// row per group: its kind in words, what happened, how many entries and their first find numbers
// (the engine sends a few per group; the count stays exact). File-level groups name the whole
// file. Close with its button or Escape. Value-free: codes, field names, counts.
import { useEffect, useRef, useState } from "react";
import type { DiagnosticGroup, SessionView, Severity } from "../../engine/view/types";
import { count } from "../detail/overviewText";
import { groupLabel } from "../importText";
import { Button } from "../primitives/Button";
import { Segmented } from "../primitives/Fields";
import { padFind } from "../primitives/FindNumber";
import { Icon } from "../primitives/Icon";

type Kind = Exclude<Severity, "fatal">;
const KINDS: readonly (readonly [Kind, string, string])[] = [
  ["skipped", "Skipped", "Skipped"],
  ["warning", "Warnings", "Warning"],
  ["info", "Notes", "Note"],
];

function entriesText(g: DiagnosticGroup, largest: number): string {
  if (g.entryIds.length === 0) return "the whole file";
  const more = g.count - g.entryIds.length;
  const ids = g.entryIds.map((id) => `№ ${padFind(id, largest)}`).join(", ");
  return more > 0 ? `${ids} and ${count(more)} more` : ids;
}

export function DiagnosticsPanel({
  summary,
  largest,
  onClose,
}: {
  summary: SessionView;
  largest: number;
  onClose: () => void;
}) {
  const [kind, setKind] = useState<"all" | Kind>("all");
  // Opening moves focus into the panel, so Tab and Escape act on it at once.
  const self = useRef<HTMLElement>(null);
  useEffect(() => self.current?.focus(), []);
  const groups = summary.diagnostics.filter((g) => g.severity !== "fatal");
  const shown = kind === "all" ? groups : groups.filter((g) => g.severity === kind);
  const sum = (list: readonly DiagnosticGroup[]) => list.reduce((n, g) => n + g.count, 0);
  const total = sum(groups);
  const countOf = (k: Kind) => sum(groups.filter((g) => g.severity === k));
  return (
    <section
      ref={self}
      tabIndex={-1}
      className="diagnostics"
      aria-label="Diagnostics"
      onKeyDown={(e) => {
        if (e.key !== "Escape") return;
        e.preventDefault();
        onClose();
      }}
    >
      <header className="diagnostics-head">
        <h2 className="diagnostics-title">
          Diagnostics <span className="diagnostics-count">{count(total)}</span>
        </h2>
        {groups.length === 0 ? null : (
          <Segmented
            label="Show diagnostics of kind"
            value={kind}
            onValueChange={(v) => setKind(v as "all" | Kind)}
            options={[
              { value: "all", label: `All ${count(total)}` },
              ...KINDS.map(([k, plural]) => ({
                value: k,
                label: `${plural} ${count(countOf(k))}`,
                disabled: countOf(k) === 0,
              })),
            ]}
          />
        )}
        <Button variant="ghost" icon size="sm" aria-label="Close diagnostics" onClick={onClose}>
          <Icon name="close" />
        </Button>
      </header>
      {groups.length === 0 ? (
        <p className="diagnostics-empty">Every entry was read without a diagnostic.</p>
      ) : (
        <div className="diagnostics-body">
          <table className="diagnostics-table" aria-label="Diagnostics">
            <thead>
              <tr>
                <th scope="col">Kind</th>
                <th scope="col">What happened</th>
                <th scope="col" className="num">
                  Entries
                </th>
                <th scope="col">Find numbers</th>
              </tr>
            </thead>
            <tbody>
              {shown.map((g) => (
                <tr key={`${g.code}|${g.field ?? ""}`}>
                  <td>
                    <span className="chip">
                      {KINDS.find(([k]) => k === g.severity)?.[2] ?? "Note"}
                    </span>
                  </td>
                  <td>{groupLabel(g)}</td>
                  <td className="num">{g.entryIds.length === 0 ? "" : count(g.count)}</td>
                  <td className="find">{entriesText(g, largest)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
