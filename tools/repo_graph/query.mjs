// Prints what the graph knows about one file.
// Usage: node tools/repo_graph/query.mjs <file> [--root <dir>]
import path from "node:path";
import { buildGraph, parseArgs, toPosix } from "./lib.mjs";

const { root, positional } = parseArgs(process.argv.slice(2));
if (!positional[0]) {
  console.error("usage: npm run graph:query -- <file>");
  process.exit(2);
}
const rel = toPosix(path.relative(root, path.resolve(positional[0])));
const { graph, groups } = buildGraph(root);
const id = graph.nodes.some((n) => n.id === rel)
  ? rel
  : groups.find((g) => rel.startsWith(g.slice(0, -2)));
const node = graph.nodes.find((n) => n.id === id);
if (!node) {
  console.error(`not in the graph: ${rel}`);
  process.exit(1);
}

const out = graph.edges.filter((e) => e.from === id);
const inc = graph.edges.filter((e) => e.to === id);
const fmt = (e, side) => `${e[side]}${e.kind === "import" ? "" : ` (${e.label ?? e.kind})`}`;
const list = (xs) => (xs.length ? xs.join(", ") : "(none)");

const dependents = new Set();
const queue = [id];
while (queue.length) {
  const cur = queue.shift();
  for (const e of graph.edges) {
    if (e.to === cur && !dependents.has(e.from) && e.from !== id) {
      dependents.add(e.from);
      queue.push(e.from);
    }
  }
}

console.log(`File:                    ${rel}${id !== rel ? `  (inside ${id})` : ""}`);
console.log(`Purpose:                 ${node.purpose ?? "(missing purpose)"}`);
console.log(`Layer:                   ${node.layer}`);
console.log(`Imports:                 ${list(out.map((e) => fmt(e, "to")))}`);
console.log(`Imported by:             ${list(inc.map((e) => fmt(e, "from")))}`);
console.log(`Dependents (transitive): ${list([...dependents].sort())}`);
console.log(`Worker messages sent:    ${list(graph.workerMessages.sent[id] ?? [])}`);
console.log(`Worker messages handled: ${list(graph.workerMessages.handled[id] ?? [])}`);
