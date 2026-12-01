// Traceability (C7.5, evidence-integrity rules 1-2, SPEC F7/F8, gate G5): every operation, status
// code, parameter, observed header, body and schema node of every exported OpenAPI document
// carries x-archaeologist evidence, and every find number in it names an entry of the capture
// that shows the thing claimed: the operation's own entries, the entries that returned that
// status, the entries that sent that query parameter or header. And the exported operations are
// exactly the endpoint candidates that should be exported: none missing, none invented.
import { describe, expect, it } from "vitest";
import { analyze } from "../../src/engine/analyze.ts";
import { hiddenByDefault } from "../../src/engine/classify/trafficClass.ts";
import type { EndpointCandidate } from "../../src/engine/endpoints/group.ts";
import { originKey } from "../../src/engine/endpoints/url.ts";
import { buildOpenApi } from "../../src/engine/export/openapi.ts";
import type { NormalizedEntry } from "../../src/engine/model/entry.ts";
import type { EntryId } from "../../src/engine/model/ids.ts";
import { policy } from "../../src/engine/policy.ts";
import { ViewContext } from "../../src/engine/view/safe.ts";
import { FIXTURES } from "../fixtures/index.ts";

type Obj = Record<string, unknown>;
const obj = (v: unknown): Obj => (v !== null && typeof v === "object" ? (v as Obj) : {});
const list = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
const STANDARD = ["GET", "PUT", "POST", "DELETE", "OPTIONS", "HEAD", "PATCH", "TRACE"];

interface Check {
  readonly where: string;
  readonly problems: string[];
}

/** The evidence of one item: present, capped by policy, and every find number in `allowed`. */
function evidence(
  item: unknown,
  allowed: ReadonlySet<number>,
  c: Check,
  where: string,
  inline = false,
): number[] {
  // Entries of observedHeaders sit inside x-archaeologist already: their evidence is inline.
  const ev = inline ? obj(item) : obj(obj(item)["x-archaeologist"]);
  if (Object.keys(ev).length === 0) {
    c.problems.push(`${c.where} ${where}: no x-archaeologist`);
    return [];
  }
  const ids = list(ev.findNumbers).map(Number);
  if (!["observed", "inferred"].includes(String(ev.classification)))
    c.problems.push(`${c.where} ${where}: classification ${String(ev.classification)}`);
  if (typeof ev.indicator !== "string") c.problems.push(`${c.where} ${where}: no indicator`);
  if (ids.length > policy.export.findNumbersPerClaim)
    c.problems.push(`${c.where} ${where}: ${ids.length} find numbers, over the cap`);
  if (ids.length === 0 && Number(ev.observations) > 0)
    c.problems.push(`${c.where} ${where}: observations without find numbers`);
  for (const id of ids)
    if (!allowed.has(id))
      c.problems.push(`${c.where} ${where}: find number ${id} does not show it`);
  return ids;
}

/** Every node of a schema, with a readable path. */
function* schemaNodes(schema: unknown, at: string): Generator<[unknown, string]> {
  const s = obj(schema);
  yield [schema, at];
  for (const [i, b] of list(s.oneOf).entries()) yield* schemaNodes(b, `${at}.oneOf[${i}]`);
  for (const [name, p] of Object.entries(obj(s.properties)))
    yield* schemaNodes(p, `${at}.properties[${JSON.stringify(name)}]`);
  if (s.items !== undefined) yield* schemaNodes(s.items, `${at}.items`);
}

const ids = (entries: readonly NormalizedEntry[]) => new Set<number>(entries.map((e) => e.id));

function content(map: unknown, allowed: readonly NormalizedEntry[], c: Check, where: string) {
  for (const [media, m] of Object.entries(obj(map))) {
    const withBody = allowed.filter((e) =>
      where.startsWith("requestBody")
        ? e.request.postData?.text !== undefined
        : e.response?.content?.text !== undefined,
    );
    const bodies = ids(withBody);
    evidence(m, bodies, c, `${where}[${media}]`);
    const schema = obj(m).schema;
    if (schema !== undefined)
      for (const [node, at] of schemaNodes(schema, `${where}[${media}].schema`))
        evidence(node, bodies, c, at);
  }
}

function operation(op: Obj, cand: EndpointCandidate, entries: NormalizedEntry[], c: Check) {
  const own = ids(entries);
  evidence(op, own, c, "operation");
  for (const [status, r] of Object.entries(obj(op.responses))) {
    const returned = entries.filter((e) => e.response?.status === Number(status));
    const shown = evidence(r, ids(returned), c, `responses[${status}]`);
    const observations = Number(obj(obj(r)["x-archaeologist"]).observations);
    if (returned.length === 0 || observations !== returned.length)
      c.problems.push(`${c.where} responses[${status}]: ${observations} of ${returned.length}`);
    if (shown.length === 0) c.problems.push(`${c.where} responses[${status}]: no find number`);
    content(obj(r).content, returned, c, `responses[${status}]`);
  }
  if (op.requestBody !== undefined) content(obj(op.requestBody).content, entries, c, "requestBody");
  for (const p of list(op.parameters).map(obj)) {
    const name = String(p.name);
    const shows = (e: NormalizedEntry) =>
      p.in === "query"
        ? e.request.query.some((q) => q.name === name)
        : p.in === "header"
          ? e.request.headers.some((h) => h.lname === name.toLowerCase())
          : cand.template.value.segments.some((s) => s.kind === "param" && s.name === name);
    // A redacted name cannot be compared with the raw one; its evidence must still be the operation's.
    const allowed = name.includes(policy.redact.placeholder) ? own : ids(entries.filter(shows));
    evidence(p, allowed, c, `parameters[${p.in as string}:${name}]`);
    evidence(p.schema, allowed, c, `parameters[${p.in as string}:${name}].schema`);
  }
  for (const h of list(obj(op["x-archaeologist"]).observedHeaders).map(obj)) {
    const name = String(h.name).toLowerCase();
    const sent = ids(entries.filter((e) => e.request.headers.some((x) => x.lname === name)));
    evidence(h, sent, c, `observedHeaders[${name}]`, true);
  }
  const ev = obj(op["x-archaeologist"]);
  if (ev.endpoint !== cand.id) c.problems.push(`${c.where}: endpoint ${String(ev.endpoint)}`);
}

const exported = (cand: EndpointCandidate, includeHidden: boolean) =>
  (includeHidden || !hiddenByDefault(cand.trafficClass.value)) &&
  STANDARD.includes(cand.method.value) &&
  cand.statuses.counts.length > 0;

describe.each(Object.keys(FIXTURES))("traceability: %s", (name) => {
  const text = (FIXTURES[name] as () => string)();
  const r = analyze(text, text.length);

  it.each([false, true])(
    "every exported item traces back to entries (includeHidden %s)",
    (hidden) => {
      if (!r.ok) return; // a fixture that does not open exports nothing
      const byId = new Map(r.endpoints.map((cand) => [cand.id as string, cand]));
      const entriesOf = (cand: EndpointCandidate) =>
        cand.entryIds
          .map((id: EntryId) => r.store.entry(id))
          .filter((e): e is NormalizedEntry => e !== undefined);
      const exports = buildOpenApi({ ...r, sourceName: `${name}.har` }, new ViewContext(), {
        includeHidden: hidden,
      });
      const problems: string[] = [];
      const written = new Set<string>();
      for (const x of exports) {
        const origins = new Set<string>();
        for (const [path, item] of Object.entries(obj(x.document.paths)))
          for (const [method, op] of Object.entries(obj(item))) {
            const id = String(obj(obj(op)["x-archaeologist"]).endpoint);
            const cand = byId.get(id);
            const where = `${x.origin} ${method.toUpperCase()} ${path}`;
            if (cand === undefined) {
              problems.push(`${where}: names no endpoint candidate`);
              continue;
            }
            if (cand.method.value.toLowerCase() !== method) problems.push(`${where}: method`);
            written.add(id);
            origins.add(originKey(cand.origin.value));
            operation(obj(op), cand, entriesOf(cand), { where, problems });
          }
        if (origins.size > 1) problems.push(`${x.origin}: operations from ${origins.size} origins`);
      }
      const expected = r.endpoints.filter((cand) => exported(cand, hidden)).map((cand) => cand.id);
      expect([...written].sort()).toEqual([...expected].sort());
      expect(problems).toEqual([]);
      if (name === "spec-examples" || name === "two-origins")
        expect(written.size).toBeGreaterThan(3);
    },
  );
});
