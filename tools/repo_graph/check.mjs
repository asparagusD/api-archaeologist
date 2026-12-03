// Regenerates the graph in memory and fails on drift, missing or empty purposes,
// purposes for paths that do not exist, unresolved imports, unparsable
// capability files and forbidden edges.
// Usage: node tools/repo_graph/check.mjs [--root <dir>] [--rules <file>]
import path from "node:path";
import {
  GRAPH_FILE,
  MAP_FILE,
  buildGraph,
  checkPurposes,
  checkRules,
  parseArgs,
  readNormalized,
  renderGraphJson,
  renderMap,
} from "./lib.mjs";

const { root, rules } = parseArgs(process.argv.slice(2));
const built = buildGraph(root);
const { graph } = built;
const failures = [];

if (readNormalized(path.join(root, GRAPH_FILE)) !== renderGraphJson(graph))
  failures.push(`drift: ${GRAPH_FILE} is out of date (run npm run graph)`);
if (readNormalized(path.join(root, MAP_FILE)) !== renderMap(graph))
  failures.push(`drift: ${MAP_FILE} is out of date (run npm run graph)`);

const p = checkPurposes(built);
for (const f of p.missing) failures.push(`purpose missing: ${f}`);
for (const f of p.stale) failures.push(`purpose for a path that does not exist: ${f}`);
for (const f of p.empty) failures.push(`purpose empty: ${f}`);
for (const u of p.unresolved) failures.push(`unresolved import: ${u}`);
for (const f of built.unparsable) failures.push(`unparsable capability file: ${f}`);

const violations = checkRules(graph, rules);
for (const v of violations) failures.push(`forbidden edge: ${v}`);

for (const f of failures) console.log(`  ✗ ${f}`);
const summary = `${graph.fileCount} files, ${graph.edges.length} edges, ${p.missing.length} missing purposes, ${violations.length} rule violations`;
if (failures.length) {
  console.log(`graph:check FAILED: ${failures.length} problem(s); ${summary}`);
  process.exit(1);
}
console.log(`graph:check OK: ${summary}`);
