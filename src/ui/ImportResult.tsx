// The summary of one finished import: counts, the soft-limit warning and the diagnostics by
// severity with find numbers. It stands in the detail area until the Explorer screens replace it
// (C9.3, C9.4, C9.9 diagnostics panel). Every string is app-authored or a number, code or HAR
// field name from the worker, rendered as React text (never markup).
import { useId } from "react";
import type { DiagnosticGroup, SessionSummary, Severity } from "../engine/view/types";
import { Banner } from "./primitives/Overlays";
import { aboveSupportedText, count, groupText } from "./importText";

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
      {above === undefined ? null : <Banner kind="warn">{aboveSupportedText(above)}</Banner>}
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
