// No endpoints discovered (C9.9a, SPEC §6.6, §9.1, handoff S06c): the file was read, but no entry
// became an endpoint. It says so with the file's own counts, lists why entries were not used (the
// diagnostics that name entries, with their find numbers), explains the usual causes in plain
// words, and offers another file. Every string is app-authored, a count, a code's words or the
// name of the user's own file.
import type { SessionView } from "../../engine/view/types";
import { count } from "../detail/overviewText";
import { displayName, groupLabel } from "../importText";
import { Button } from "../primitives/Button";
import { padFind } from "../primitives/FindNumber";

const KIND: Readonly<Record<string, string>> = {
  skipped: "Skipped",
  warning: "Kept, with a warning",
  info: "Kept",
};

interface Props {
  fileName: string;
  summary: SessionView;
  largest: number;
  onImport: () => void;
  onDiagnostics: () => void;
}

export function NoEndpoints({ fileName, summary, largest, onImport, onDiagnostics }: Props) {
  const named = summary.diagnostics.filter((g) => g.entryIds.length > 0);
  const name = displayName(fileName);
  const n = summary.entries;
  return (
    <div className="no-selection no-endpoints">
      <h2 className="no-selection-title">No endpoints discovered</h2>
      <p className="no-selection-text">
        <span className="data">{name}</span>
        {n === 0
          ? " was read, but it has no entries: the browser recorded no requests before it was saved."
          : ` was read, but none of its ${count(n)} ${n === 1 ? "entry" : "entries"} could be used.`}
      </p>
      {named.length === 0 ? null : (
        <ul className="state-list" aria-label="Why entries were not used">
          {named.map((g) => {
            const more = g.count - g.entryIds.length;
            return (
              <li key={`${g.code}|${g.field ?? ""}`}>
                <span className="find">
                  {g.entryIds.map((id) => `№ ${padFind(id, largest)}`).join(", ")}
                  {more > 0 ? ` and ${count(more)} more` : ""}
                </span>
                <span>
                  {KIND[g.severity] ?? "Kept"}: {groupLabel(g)}
                </span>
              </li>
            );
          })}
        </ul>
      )}
      <p className="section-caption">Why this can happen</p>
      <ul className="state-why" aria-label="Why this can happen">
        <li>The Network panel was opened after the page loaded, so no requests were recorded.</li>
        {n === 0 ? null : (
          <>
            <li>
              Every request went to a non-web address, such as chrome-extension: or data:, which
              this tool does not analyse.
            </li>
            <li>
              The entries are missing their request, method or URL, or the URL cannot be read.
            </li>
          </>
        )}
      </ul>
      <p className="state-actions">
        <Button variant="primary" onClick={onImport}>
          Import another file
        </Button>
        {summary.diagnostics.length === 0 ? null : (
          <Button onClick={onDiagnostics}>Show diagnostics</Button>
        )}
      </p>
    </div>
  );
}
