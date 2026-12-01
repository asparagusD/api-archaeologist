// Value-free CLI lines for schemas (C6.4, `npm run analyze -- --summary` and `--explain`): counts
// per endpoint, and each node of each group with its support, level and limits. Property names
// and media types are printed visibly escaped, and withheld when they have a secret's shape; no
// body value is ever read here (hard constraint 4).
import { evidenceLevel, type Provenance } from "../model/claim.ts";
import { detectSecretValue } from "../redact/valuePatterns.ts";
import { visible } from "../view/visible.ts";
import type { SchemaGroup } from "./endpointSchemas.ts";
import type { SchemaNode } from "./emit.ts";

const shown = (text: string) =>
  detectSecretValue(text) === undefined ? visible(text) : "[withheld]";

function support(p: Provenance): string {
  const level = evidenceLevel(p);
  if (p.kind === "observed") return `observed ${p.entryIds.length} (${level})`;
  const limits = p.limits.length > 0 ? `, ${p.limits.join(", ")}` : "";
  const conflict = p.conflict ? ", conflict" : "";
  return `${p.rule} ${p.support} of ${p.outOf} (${level})${conflict}${limits}`;
}

/** "3 groups: 2 inferred, 1 unavailable" for the summary table. */
export function schemaCounts(groups: readonly SchemaGroup[]): string {
  const inferred = groups.filter((g) => g.state === "inferred").length;
  return `${groups.length} group${groups.length === 1 ? "" : "s"}: ${inferred} inferred, ${groups.length - inferred} unavailable`;
}

/** One header line per group, then one line per node in pre-order (iterative). */
export function schemaLines(groups: readonly SchemaGroup[]): string[] {
  const lines: string[] = [];
  for (const g of groups) {
    const where = `${g.direction}${g.status === undefined ? "" : ` ${g.status}`} ${g.mediaType === undefined ? "(no content type)" : shown(g.mediaType)}`;
    const s = g.sampled;
    const sampled =
      s === undefined
        ? ""
        : `, ${s.parsed} parsed of ${s.chosen} sampled of ${s.observed} observed`;
    lines.push(
      `  schema    ${where}: ${g.state}${g.note === undefined ? "" : ` (${g.note})`}, ${g.bodies} bod${g.bodies === 1 ? "y" : "ies"}${sampled}`,
    );
    if (g.schema === undefined) continue;
    const stack: { node: SchemaNode; path: string; extra: string }[] = [
      { node: g.schema, path: "$", extra: "" },
    ];
    for (let top = stack.pop(); top !== undefined; top = stack.pop()) {
      const { node, path, extra } = top;
      const type = node.kind === "type" ? (node.type ?? "any") : node.kind;
      const notes = node.notes.length > 0 ? `; ${node.notes.join(", ")}` : "";
      lines.push(`    ${path}  ${type}  ${support(node.evidence)}${extra}${notes}`);
      const next: typeof stack = [];
      (node.branches ?? []).forEach((b, i) =>
        next.push({ node: b, path: `${path}|${i + 1}`, extra: "" }),
      );
      for (const [name, p] of node.properties ?? []) {
        const req = p.required.value
          ? ", required"
          : p.requiredWithheld
            ? ", required withheld (too few bodies)"
            : "";
        next.push({
          node: p.node,
          path: `${path}.${shown(name)}`,
          extra: `; present ${p.present} of ${p.of}${req}`,
        });
      }
      if (node.items !== undefined) next.push({ node: node.items, path: `${path}[]`, extra: "" });
      for (let i = next.length - 1; i >= 0; i--) {
        const n = next[i];
        if (n !== undefined) stack.push(n);
      }
    }
  }
  return lines;
}
