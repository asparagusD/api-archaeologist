// One endpoint row (C9.3, handoff C03 list row): method word, the template (inferred parameters
// in the template's evidence level), request count in tabular figures, the status classes seen,
// and the template's evidence glyph. A path longer than three segments shows its first and last
// with "…" between; the full path is in the option's title and accessible name. Every value is
// from the Safe row; text only.
//
// The option is named from its content (C11.1, WCAG 2.5.3 Label in Name): the visible method and
// count are part of the name, the drawn path is hidden from assistive tech and its full text is
// read instead, and the words the row draws as digits, marks or colour are visually hidden text.
// An aria-label would replace the visible words with different ones, which speech input cannot
// match.
import type { EndpointRow as Row } from "../../engine/view/types";
import { MethodLabel, statusClassOf, StatusDigits } from "../primitives/Chips";
import { EvidenceRule } from "../primitives/Evidence";
import { TemplatePath } from "./TemplatePath";

const count = (n: number) => n.toLocaleString("en-US");

/** What the row draws as digits, marks and colour, in words. */
function rowDetails(row: Row): string {
  const classes = [...new Set(row.statuses.map(statusClassOf))]
    .filter((c) => c !== null)
    .sort()
    .map((c) => `${String(c)}xx`);
  const requests = row.requestCount === 1 ? "request" : "requests";
  const status = classes.length === 0 ? "no status" : `status classes ${classes.join(", ")}`;
  // The dotted segments in the drawn path, in words (the grammar never carries meaning alone).
  const n = row.dynamicSegments.length;
  const dynamic = n === 0 ? "" : `, ${count(n)} ${n === 1 ? "segment" : "segments"} may be dynamic`;
  return `${requests}, ${status}, path ${row.templateLevel}${dynamic}, ${row.origin}`;
}

/** The option's accessible name: everything the row shows, in words, visible words first. */
export function rowLabel(row: Row): string {
  return `${row.method} ${row.template}, ${count(row.requestCount)} ${rowDetails(row)}`;
}

export function EndpointRow({ row }: { row: Row }) {
  return (
    <>
      <MethodLabel method={row.method} />{" "}
      <span className="endpoint-template" title={row.template}>
        <span aria-hidden="true">
          <TemplatePath
            template={row.template}
            level={row.templateLevel}
            dynamic={row.dynamicSegments}
            collapse
          />
        </span>
        <span className="visually-hidden">{`${row.template},`}</span>
      </span>{" "}
      <span className="endpoint-count">{count(row.requestCount)}</span>{" "}
      <span className="visually-hidden">{rowDetails(row)}</span>
      <StatusDigits statuses={row.statuses} decorative />
      <span className="endpoint-ev" aria-hidden="true">
        <EvidenceRule level={row.templateLevel} length="v" />
      </span>
    </>
  );
}
