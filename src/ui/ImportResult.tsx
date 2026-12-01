// The outcome of one import: progress while it runs, then the summary or the error. Plain HTML
// for legibility until the C8 design system; every string is app-authored or a number, code or
// HAR field name from the worker, rendered as React text (never markup).
import { useId } from "react";
import type { DiagnosticGroup, SessionSummary, Severity } from "../engine/view/types";
import type { ImportOutcome } from "../worker/client";
import type { Progress } from "../worker/protocol";
import { aboveSupportedText, count, errorText, formatSize, groupText } from "./importText";

export function ImportProgress({ progress }: { progress: Progress | null }) {
  if (progress === null) return null;
  const { phase, done, total } = progress;
  const amount =
    total === null
      ? null
      : phase === "read"
        ? `${formatSize(done)} of ${formatSize(total)}`
        : `${count(done)} of ${count(total)} entries`;
  return (
    <p>
      {total === null ? (
        <progress aria-label="Import progress" />
      ) : (
        <progress aria-label="Import progress" value={done} max={Math.max(total, 1)} />
      )}
      {amount === null ? null : <> {amount}</>}
    </p>
  );
}

const SECTIONS: readonly [Exclude<Severity, "fatal">, string][] = [
  ["skipped", "Skipped entries"],
  ["warning", "Warnings"],
  ["info", "Notes"],
];

function GroupList({ title, groups }: { title: string; groups: readonly DiagnosticGroup[] }) {
  const id = useId();
  return (
    <>
      <h3 id={id}>{title}</h3>
      <ul aria-labelledby={id}>
        {groups.map((g) => (
          <li key={`${g.code}|${g.field ?? ""}`}>{groupText(g)}</li>
        ))}
      </ul>
    </>
  );
}

export function ImportSummary({ summary }: { summary: SessionSummary }) {
  const id = useId();
  const above = summary.diagnostics.find((g) => g.code === "file-above-supported");
  const listed = summary.diagnostics.filter((g) => g !== above);
  return (
    <section aria-labelledby={id}>
      <h2 id={id}>Summary</h2>
      {above === undefined ? null : <p role="note">{aboveSupportedText(above)}</p>}
      <dl>
        <dt>Entries in the file</dt>
        <dd>{count(summary.entries)}</dd>
        <dt>Kept</dt>
        <dd>{count(summary.kept)}</dd>
        <dt>Skipped</dt>
        <dd>{count(summary.skipped)}</dd>
      </dl>
      {summary.entries === 0 ? (
        <p>No endpoints discovered: this HAR file has no entries.</p>
      ) : listed.length === 0 ? (
        <p>Every entry was read without a diagnostic.</p>
      ) : null}
      {SECTIONS.map(([severity, title]) => {
        const groups = listed.filter((g) => g.severity === severity);
        return groups.length === 0 ? null : (
          <GroupList key={severity} title={title} groups={groups} />
        );
      })}
    </section>
  );
}

export function ImportError({
  outcome,
}: {
  outcome: Extract<ImportOutcome, { kind: "invalid" | "failed" }>;
}) {
  const id = useId();
  const { reason, advice } = errorText(outcome);
  return (
    <section aria-labelledby={id}>
      <h2 id={id}>This file could not be opened</h2>
      <p>{reason}</p>
      <p>{advice}</p>
    </section>
  );
}
