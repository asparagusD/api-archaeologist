// Builds docs/repo-graph/graph.json and docs/repo-graph/REPO_MAP.md.
// Usage: node tools/repo_graph/build.mjs [--root <dir>]
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import {
  GRAPH_FILE,
  MAP_FILE,
  OUT_DIR,
  buildGraph,
  parseArgs,
  renderGraphJson,
  renderMap,
} from "./lib.mjs";

const { root } = parseArgs(process.argv.slice(2));
const { graph } = buildGraph(root);
mkdirSync(path.join(root, OUT_DIR), { recursive: true });
writeFileSync(path.join(root, GRAPH_FILE), renderGraphJson(graph));
writeFileSync(path.join(root, MAP_FILE), renderMap(graph));
const loose = graph.nodes.filter((n) => n.type === "file").length;
const groups = graph.nodes.filter((n) => n.type === "group").length;
console.log(
  `graph: ${graph.fileCount} files (${loose} listed, ${groups} collapsed folders), ${graph.edges.length} edges -> ${GRAPH_FILE}, ${MAP_FILE}`,
);
