// Schemas per endpoint (SPEC F6, A2, C6.4): request bodies grouped by media type and response
// bodies by (status, media type), each group from that endpoint's entries. A group whose bodies
// are JSON gets a schema; any other group keeps its media type and the note "automatic schema
// inference unavailable" (SPEC F5). Entries without a body form no group: nothing is said about
// bodies that were not sent. Over policy.schema.maxSamples JSON bodies, the bodies are chosen
// before parsing, one per find-number window with the first and last fixed (ADR-0019), and the
// group records chosen, parsed and observed; every claim from a sampled group carries
// limit-samples, so it is Uncertain (SPEC F6). A chosen body that does not parse is counted, not
// replaced. Groups are sorted: request first, then status, then media type.
import type { EndpointCandidate } from "../endpoints/group.ts";
import type { EvidenceStore } from "../har/evidenceStore.ts";
import type { Claim, Provenance } from "../model/claim.ts";
import type { LimitCode } from "../model/diagnostic.ts";
import type { NormalizedEntry } from "../model/entry.ts";
import type { EntryId } from "../model/ids.ts";
import { policy } from "../policy.ts";
import {
  classifyBody,
  parseJsonGuarded,
  type BodyKind,
  type ClassifiedBody,
} from "./classifyBody.ts";
import { emitSchema, type PropertyNode, type SchemaNode } from "./emit.ts";
import { empty, merge, summarize, type TypeSummary } from "./summary.ts";

export interface SchemaGroup {
  readonly direction: "request" | "response";
  readonly status?: number;
  /** Lower-cased essence; absent when no content type was declared. */
  readonly mediaType?: string;
  readonly state: "inferred" | "unavailable";
  /** Not JSON (SPEC F5), or JSON of which no chosen body parsed (too deep, malformed; C7.G). */
  readonly note?: "automatic schema inference unavailable" | "no body could be parsed";
  /** Bodies in the group, and their find numbers. */
  readonly bodies: number;
  readonly entryIds: readonly EntryId[];
  /** Body kinds seen in the group, with counts, sorted by kind. */
  readonly kinds: readonly { readonly kind: BodyKind; readonly count: number }[];
  /** JSON groups: bodies observed, chosen for inference, and of those, parsed. */
  readonly sampled?: {
    readonly observed: number;
    readonly chosen: number;
    readonly parsed: number;
  };
  readonly schema?: SchemaNode;
}

/** A fixed integer mix (32-bit), so the in-window offset is deterministic and order-free. */
function mix(i: number): number {
  let x = Math.imul(i ^ 0x9e3779b9, 0x85ebca6b);
  x ^= x >>> 13;
  x = Math.imul(x, 0xc2b2ae35);
  x ^= x >>> 16;
  return x >>> 0;
}

/**
 * k items from a sorted list: all when there are at most k; else one per window of positions
 * [i·n/k, (i+1)·n/k), the first window's first item and the last window's last item, and a
 * fixed offset elsewhere, so a periodic pattern cannot line up with the picks (ADR-0019).
 */
export function sampleEvenly<T>(items: readonly T[], k: number): T[] {
  const n = items.length;
  if (n <= k) return [...items];
  if (k <= 0) return [];
  const out: T[] = [];
  for (let i = 0; i < k; i++) {
    const lo = Math.floor((i * n) / k);
    const hi = Math.floor(((i + 1) * n) / k);
    const at = i === 0 ? lo : i === k - 1 ? hi - 1 : lo + (mix(i) % (hi - lo));
    const item = items[at];
    if (item !== undefined) out.push(item);
  }
  return out;
}

const withLimit = (p: Provenance, limit: LimitCode): Provenance =>
  p.kind === "observed" || p.limits.includes(limit)
    ? p
    : { ...p, limits: [...p.limits, limit].sort() };

/** The same tree with `limit` on every node and every required claim (depth follows the summary). */
function markAll(n: SchemaNode, limit: LimitCode): SchemaNode {
  let properties: Map<string, PropertyNode> | undefined;
  if (n.properties !== undefined) {
    properties = new Map();
    for (const [name, p] of n.properties) {
      const required: Claim<boolean> = {
        ...p.required,
        provenance: withLimit(p.required.provenance, limit),
      };
      properties.set(name, { ...p, node: markAll(p.node, limit), required });
    }
  }
  return {
    ...n,
    evidence: withLimit(n.evidence, limit),
    ...(properties === undefined ? {} : { properties }),
    ...(n.items === undefined ? {} : { items: markAll(n.items, limit) }),
    ...(n.branches === undefined ? {} : { branches: n.branches.map((b) => markAll(b, limit)) }),
  };
}

interface Body {
  readonly id: EntryId;
  readonly classified: ClassifiedBody;
}

function requestBody(e: NormalizedEntry): Body | undefined {
  const post = e.request.postData;
  const mimeType =
    post?.mimeType ?? e.request.headers.find((h) => h.lname === "content-type")?.value;
  const source = {
    ...(post?.text === undefined ? {} : { text: post.text }),
    ...(mimeType === undefined ? {} : { mimeType }),
    base64: false,
  };
  const classified = classifyBody(
    source,
    { entryId: e.id, field: "request.postData.text" },
    { parse: false },
  );
  if (classified.kind.value !== "empty") return { id: e.id, classified };
  // Form parameters without text are still a body (SPEC F5: its type is kept, no schema).
  if ((post?.params?.length ?? 0) > 0)
    return {
      id: e.id,
      classified: {
        ...classified,
        kind: { ...classified.kind, value: "form" },
        note: "automatic schema inference unavailable",
      },
    };
  return undefined;
}

function responseBody(e: NormalizedEntry): Body | undefined {
  const c = e.response?.content;
  if (c === undefined) return undefined;
  const source = {
    ...(c.text === undefined ? {} : { text: c.text }),
    ...(c.mimeType === undefined ? {} : { mimeType: c.mimeType }),
    base64: c.base64,
    ...(c.size === undefined ? {} : { size: c.size }),
  };
  const classified = classifyBody(
    source,
    { entryId: e.id, field: "response.content.text" },
    { parse: false },
  );
  return classified.kind.value === "empty" ? undefined : { id: e.id, classified };
}

function buildGroup(
  direction: "request" | "response",
  status: number | undefined,
  bodies: readonly Body[],
): SchemaGroup {
  const first = bodies[0]?.classified;
  const kinds = new Map<BodyKind, number>();
  for (const b of bodies)
    kinds.set(b.classified.kind.value, (kinds.get(b.classified.kind.value) ?? 0) + 1);
  const base = {
    direction,
    ...(status === undefined ? {} : { status }),
    ...(first?.mediaType === undefined ? {} : { mediaType: first.mediaType }),
    bodies: bodies.length,
    entryIds: bodies.map((b) => b.id),
    kinds: [...kinds]
      .sort(([a], [b]) => (a < b ? -1 : 1))
      .map(([kind, count]) => ({ kind, count })),
  };
  const json = bodies.filter((b) => b.classified.kind.value === "json");
  if (json.length === 0)
    return { ...base, state: "unavailable", note: "automatic schema inference unavailable" };
  const chosen = sampleEvenly(json, policy.schema.maxSamples);
  let summary: TypeSummary = empty();
  let parsed = 0;
  for (const b of chosen) {
    const text = b.classified.text;
    const r = text === undefined ? undefined : parseJsonGuarded(text);
    if (r?.ok !== true) continue;
    parsed++;
    summary = merge(summary, summarize(r.value, b.id));
  }
  const sampled = { observed: json.length, chosen: chosen.length, parsed };
  // No sample, no claim: an empty schema from zero bodies would say "anything" without evidence.
  if (parsed === 0)
    return { ...base, state: "unavailable", note: "no body could be parsed", sampled };
  const emitted = emitSchema(summary);
  const schema = json.length > chosen.length ? markAll(emitted, "limit-samples") : emitted;
  return {
    ...base,
    state: "inferred",
    sampled,
    schema,
  };
}

/** Every schema group of one endpoint, from the store's entries (find-number order). */
export function endpointSchemas(c: EndpointCandidate, store: EvidenceStore): SchemaGroup[] {
  const groups = new Map<
    string,
    { direction: "request" | "response"; status?: number; media: string; bodies: Body[] }
  >();
  const add = (direction: "request" | "response", status: number | undefined, b: Body) => {
    const media = b.classified.mediaType ?? "";
    const key = `${direction}\u0000${status ?? ""}\u0000${media}`;
    let g = groups.get(key);
    if (g === undefined)
      groups.set(
        key,
        (g = { direction, ...(status === undefined ? {} : { status }), media, bodies: [] }),
      );
    g.bodies.push(b);
  };
  const ids = [...c.entryIds].sort((a, b) => a - b);
  for (const id of ids) {
    const e = store.entry(id);
    if (e === undefined) continue;
    const req = requestBody(e);
    if (req !== undefined) add("request", undefined, req);
    const status = e.response?.status;
    if (status === undefined) continue;
    const res = responseBody(e);
    if (res !== undefined) add("response", status, res);
  }
  return [...groups.values()]
    .sort(
      (a, b) =>
        (a.direction === b.direction ? 0 : a.direction === "request" ? -1 : 1) ||
        (a.status ?? 0) - (b.status ?? 0) ||
        (a.media < b.media ? -1 : a.media > b.media ? 1 : 0),
    )
    .map((g) => buildGroup(g.direction, g.status, g.bodies));
}
