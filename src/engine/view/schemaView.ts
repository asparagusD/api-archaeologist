// The Safe schema view (C6.4, I2): an endpoint's schema groups as display data. The tree is
// flattened in pre-order with an explicit stack and capped at policy.view.maxSchemaNodes (the
// rest counted). Property names go through safeToken (shape test, escaping); media types too.
// Only types, counts, rules, limits and find numbers cross: never a body value.
import type { SchemaGroup } from "../schema/endpointSchemas.ts";
import type { SchemaNode } from "../schema/emit.ts";
import { policy } from "../policy.ts";
import { claimView } from "./build.ts";
import { safeToken, type ViewContext } from "./safe.ts";
import type { SchemaGroupView, SchemaNodeView } from "./types.ts";

type Item = {
  node: SchemaNode;
  depth: number;
  role: SchemaNodeView["role"];
  extra: Partial<SchemaNodeView>;
};

function flatten(root: SchemaNode, side: "request" | "response", ctx: ViewContext) {
  const nodes: SchemaNodeView[] = [];
  let omitted = 0;
  const stack: Item[] = [{ node: root, depth: 0, role: "root", extra: {} }];
  for (let top = stack.pop(); top !== undefined; top = stack.pop()) {
    const { node, depth, role, extra } = top;
    if (nodes.length >= policy.view.maxSchemaNodes) {
      omitted++;
    } else {
      nodes.push({
        depth,
        role,
        type: node.kind === "type" ? (node.type ?? "any") : node.kind,
        ...extra,
        ...(node.withheld === undefined ? {} : { withheld: node.withheld }),
        notes: [...node.notes],
        claim: claimView({ value: null, provenance: node.evidence }),
      });
    }
    // Children pushed in reverse so they pop in order.
    const children: Item[] = [];
    for (const b of node.branches ?? [])
      children.push({ node: b, depth: depth + 1, role: "branch", extra: {} });
    for (const [name, p] of node.properties ?? []) {
      children.push({
        node: p.node,
        depth: depth + 1,
        role: "property",
        extra: {
          name: safeToken(name, ctx, `${side}.body`),
          presence: { present: p.present, of: p.of },
          required: p.required.value,
          requiredWithheld: p.requiredWithheld,
          requiredClaim: claimView(p.required),
        },
      });
    }
    if (node.items !== undefined)
      children.push({ node: node.items, depth: depth + 1, role: "items", extra: {} });
    for (let i = children.length - 1; i >= 0; i--) {
      const c = children[i];
      if (c !== undefined) stack.push(c);
    }
  }
  return { nodes, omitted };
}

export function buildSchemaGroups(
  groups: readonly SchemaGroup[],
  ctx: ViewContext,
): SchemaGroupView[] {
  return groups.map((g) => {
    const { nodes, omitted } =
      g.schema === undefined ? { nodes: [], omitted: 0 } : flatten(g.schema, g.direction, ctx);
    return {
      direction: g.direction,
      ...(g.status === undefined ? {} : { status: g.status }),
      ...(g.mediaType === undefined
        ? {}
        : { mediaType: safeToken(g.mediaType, ctx, `${g.direction}.body`) }),
      state: g.state,
      ...(g.note === undefined ? {} : { note: g.note }),
      bodies: g.bodies,
      entryIds: g.entryIds.slice(0, policy.view.maxEntryIdsPerView),
      entryCount: g.entryIds.length,
      kinds: g.kinds.map((k) => ({ kind: k.kind, count: k.count })),
      ...(g.sampled === undefined ? {} : { sampled: { ...g.sampled } }),
      nodes,
      omittedNodes: omitted,
    };
  });
}
