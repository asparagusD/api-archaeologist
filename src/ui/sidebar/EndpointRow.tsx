// One endpoint row (C9.3, handoff C03 list row): method word, the template (inferred parameters
// in the template's evidence level), request count in tabular figures, the status classes seen,
// and the template's evidence glyph with its level in words for assistive tech. A path longer
// than three segments shows its first and last with "…" between; the full path is in the
// option's accessible name and its title. Every value is from the Safe row; text only.
import type { EndpointRow as Row } from "../../engine/view/types";
import { MethodLabel, statusClassOf, StatusDigits } from "../primitives/Chips";
import { EvidenceRule } from "../primitives/Evidence";
import { TemplatePath } from "./TemplatePath";

const count = (n: number) => n.toLocaleString("en-US");

/** The option's accessible name: everything the row shows, in words. */
export function rowLabel(row: Row): string {
  const classes = [...new Set(row.statuses.map(statusClassOf))]
    .filter((c) => c !== null)
    .sort()
    .map((c) => `${String(c)}xx`);
  const requests = `${count(row.requestCount)} ${row.requestCount === 1 ? "request" : "requests"}`;
  const status = classes.length === 0 ? "no status" : `status classes ${classes.join(", ")}`;
  return `${row.method} ${row.template}, ${row.origin}, ${requests}, ${status}, path ${row.templateLevel}`;
}

export function EndpointRow({ row }: { row: Row }) {
  return (
    <>
      <MethodLabel method={row.method} />
      <span className="endpoint-template" title={row.template}>
        <TemplatePath
          template={row.template}
          level={row.templateLevel}
          dynamic={row.dynamicSegments}
          collapse
        />
      </span>
      <span className="endpoint-count">{count(row.requestCount)}</span>
      <StatusDigits statuses={row.statuses} />
      <span className="endpoint-ev">
        <EvidenceRule level={row.templateLevel} length="sm" />
        <span className="visually-hidden">{row.templateLevel}</span>
      </span>
    </>
  );
}
