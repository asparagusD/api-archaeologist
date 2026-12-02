// The schema view's flat pre-order nodes as a tree (C9.6b): parent and child indexes, labels,
// the union text of a oneOf, and a JSON Schema projection of the tree for the raw view. Built
// iteratively with a stack (no recursion over captured shapes). Property maps use null-prototype
// objects, so a captured name such as "__proto__" stays an ordinary key (untrusted-input rule 3).
import type { SchemaGroupView, SchemaNodeView } from "../../engine/view/types";

export interface TreeNode {
  readonly index: number;
  readonly node: SchemaNodeView;
  readonly parent: number | null;
  readonly children: readonly number[];
  readonly label: string;
}

export function rootLabel(g: SchemaGroupView): string {
  return g.status === undefined ? g.direction : `${g.direction} ${String(g.status)}`;
}

function labelOf(n: SchemaNodeView, g: SchemaGroupView): string {
  if (n.role === "root") return rootLabel(g);
  if (n.role === "items") return "[items]";
  if (n.role === "branch") return n.type;
  return n.name ?? "";
}

export function buildTree(g: SchemaGroupView): TreeNode[] {
  const children: number[][] = g.nodes.map(() => []);
  const parents: (number | null)[] = [];
  const stack: number[] = [];
  g.nodes.forEach((n, i) => {
    while (stack.length > 0 && (g.nodes[stack.at(-1) as number]?.depth ?? 0) >= n.depth)
      stack.pop();
    const parent = stack.at(-1) ?? null;
    parents.push(parent);
    if (parent !== null) children[parent]?.push(i);
    stack.push(i);
  });
  return g.nodes.map((node, index) => ({
    index,
    node,
    parent: parents[index] ?? null,
    children: children[index] ?? [],
    label: labelOf(node, g),
  }));
}

/** "string | integer" for a oneOf; the type itself otherwise. */
export function typeText(t: TreeNode, all: readonly TreeNode[]): string {
  if (t.node.type !== "oneOf") return t.node.type;
  return t.children.map((c) => all[c]?.node.type ?? "").join(" | ");
}

type Json = { [key: string]: unknown };

/** A JSON Schema (2020-12) of the tree: types, properties, required, items and oneOf, exactly as
 *  the view states them. The export adds its x-archaeologist notes on top. */
export function jsonSchemaOf(all: readonly TreeNode[]): Json {
  const build = new Map<number, Json>();
  // Children come after their parent in pre-order, so walking backwards builds leaves first.
  for (let i = all.length - 1; i >= 0; i--) {
    const t = all[i] as TreeNode;
    const n = t.node;
    const kids = t.children.map((c) => ({ t: all[c] as TreeNode, s: build.get(c) ?? {} }));
    let s: Json;
    if (n.type === "any") s = {};
    else if (n.type === "oneOf") s = { oneOf: kids.map((k) => k.s) };
    else if (n.type === "object") {
      const properties = Object.create(null) as Json;
      const required: string[] = [];
      for (const k of kids) {
        if (k.t.node.role !== "property" || k.t.node.name === undefined) continue;
        properties[k.t.node.name] = k.s;
        if (k.t.node.required === true) required.push(k.t.node.name);
      }
      s = { type: "object", properties, ...(required.length > 0 ? { required } : {}) };
    } else if (n.type === "array") {
      const items = kids.find((k) => k.t.node.role === "items");
      s = { type: "array", ...(items === undefined ? {} : { items: items.s }) };
    } else s = { type: n.type };
    build.set(i, s);
  }
  return { $schema: "https://json-schema.org/draft/2020-12/schema", ...(build.get(0) ?? {}) };
}
