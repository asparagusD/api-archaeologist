// Shared, dependency-free core of the repo graph: file collection, edge
// extraction, rendering and rule checks. Used by build.mjs, query.mjs and
// check.mjs. Output is deterministic: sorted, forward slashes, LF endings.
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { builtinModules } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";

export const OUT_DIR = "docs/repo-graph";
export const GRAPH_FILE = `${OUT_DIR}/graph.json`;
export const MAP_FILE = `${OUT_DIR}/REPO_MAP.md`;
export const PURPOSES_FILE = `${OUT_DIR}/purposes.json`;
export const DEFAULT_RULES = path.join(path.dirname(fileURLToPath(import.meta.url)), "rules.json");

const SKIP_DIRS = /(^|\/)(\.git|node_modules|target|dist)\//;
const JS_EXT = /\.(ts|tsx|js|jsx|mjs|cjs|mts|cts)$/;
const RESOLVE_EXTS = [".ts", ".tsx", ".mts", ".js", ".jsx", ".mjs", ".cjs", ".json"];
const CODE_LAYERS = [
  "ui",
  "state",
  "worker-client",
  "worker",
  "engine",
  "platform",
  "app",
  "tools",
  "tests",
];
const FLOW = ["ui", "state", "worker-client", "worker", "engine"];

export const toPosix = (p) => p.replace(/\\/g, "/");
const byString = (a, b) => (a < b ? -1 : a > b ? 1 : 0);

// ---------------------------------------------------------------- arguments
export function parseArgs(argv) {
  const opts = { root: null, rules: DEFAULT_RULES, positional: [] };
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === "--root") opts.root = argv[++i];
    else if (argv[i] === "--rules") opts.rules = argv[++i];
    else opts.positional.push(argv[i]);
  }
  const cwd = opts.root ? path.resolve(opts.root) : process.cwd();
  opts.root = toPosix(
    execFileSync("git", ["rev-parse", "--show-toplevel"], { cwd, encoding: "utf8" }).trim(),
  );
  return opts;
}

// ---------------------------------------------------------------- globs
const globCache = new Map();
export function globToRegExp(glob) {
  if (globCache.has(glob)) return globCache.get(glob);
  let re = "";
  for (let i = 0; i < glob.length; i++) {
    const c = glob[i];
    if (c === "*" && glob[i + 1] === "*") {
      i++;
      if (glob[i + 1] === "/") {
        i++;
        re += "(?:.*/)?";
      } else re += ".*";
    } else if (c === "*") re += "[^/]*";
    else if (c === "?") re += "[^/]";
    else re += c.replace(/[.+^${}()|[\]\\]/g, "\\$&");
  }
  const rx = new RegExp(`^${re}$`);
  globCache.set(glob, rx);
  return rx;
}
export const matchAny = (globs = [], s) => globs.some((g) => globToRegExp(g).test(s));

// ---------------------------------------------------------------- files
export function listFiles(root) {
  const git = (args) =>
    execFileSync("git", args, { cwd: root, encoding: "utf8", maxBuffer: 256 * 1024 * 1024 });
  const raw = git(["ls-files", "-z"]) + git(["ls-files", "--others", "--exclude-standard", "-z"]);
  const files = new Set(raw.split("\0").filter(Boolean).map(toPosix));
  for (const f of [...files])
    if (SKIP_DIRS.test(f) || !existsSync(path.join(root, f))) files.delete(f);
  // Generated outputs are always part of the map, so the first build equals every later one.
  files.add(GRAPH_FILE);
  files.add(MAP_FILE);
  return [...files].sort(byString);
}

export function loadPurposes(root) {
  const p = path.join(root, PURPOSES_FILE);
  return existsSync(p) ? JSON.parse(readFileSync(p, "utf8")) : {};
}

export function layerOf(id) {
  if (id.startsWith("pkg:") || id.startsWith("node:")) return "external";
  if (id.startsWith("perm:")) return "platform";
  if (id.startsWith("missing:")) return "missing";
  if (id.startsWith("src/ui/")) return "ui";
  if (id.startsWith("src/state/")) return "state";
  if (id === "src/worker/client.ts") return "worker-client";
  if (id.startsWith("src/worker/")) return "worker";
  if (id.startsWith("src/engine/")) return "engine";
  if (id.startsWith("src/platform/") || id.startsWith("src-tauri/")) return "platform";
  if (id.startsWith("src/")) return "app";
  if (id.startsWith("tools/")) return "tools";
  if (id.startsWith("tests/")) return "tests";
  if (id.startsWith("docs/") || id.startsWith("design/")) return "docs";
  if (id.startsWith(".claude/")) return "agent";
  return "config";
}

// ---------------------------------------------------------------- edges
function externalId(spec) {
  if (spec.startsWith("node:")) return `node:${spec.slice(5).split("/")[0]}`;
  const name = spec.startsWith("@") ? spec.split("/").slice(0, 2).join("/") : spec.split("/")[0];
  return builtinModules.includes(name) ? `node:${name}` : `pkg:${name}`;
}

function resolveSpec(from, spec, fileSet) {
  let base;
  if (spec.startsWith("./") || spec.startsWith("../"))
    base = path.posix.normalize(path.posix.join(path.posix.dirname(from), spec));
  else if (spec.startsWith("@/")) base = `src/${spec.slice(2)}`;
  else if (spec.startsWith("/") || /^[a-z]+:\/\//i.test(spec)) return `missing:${spec}`;
  else return externalId(spec);
  const cands = [
    base,
    ...RESOLVE_EXTS.map((e) => base + e),
    ...RESOLVE_EXTS.map((e) => `${base}/index${e}`),
  ];
  if (/\.(m?js|jsx)$/.test(base)) {
    const stem = base.replace(/\.(m?js|jsx)$/, "");
    cands.push(`${stem}.ts`, `${stem}.tsx`, `${stem}.mts`);
  }
  return cands.find((c) => fileSet.has(c)) ?? `missing:${base}`;
}

const STATIC_IMPORT = /^[ \t]*import\s+(type\s+)?([^'";]*?)\s*from\s*['"]([^'"\n]+)['"]/gm;
const SIDE_EFFECT_IMPORT = /^[ \t]*import\s*['"]([^'"\n]+)['"]/gm;
const RE_EXPORT = /^[ \t]*export\s+(type\s+)?(\*[^'";]*?|\{[^}]*\})\s*from\s*['"]([^'"\n]+)['"]/gm;
const DYNAMIC_IMPORT = /\bimport\(\s*['"]([^'"\n]+)['"]\s*\)/g;
const REQUIRE = /\brequire\(\s*['"]([^'"\n]+)['"]\s*\)/g;
const WORKER_URL =
  /new\s+(?:Shared)?Worker\s*\(\s*new\s+URL\(\s*['"]([^'"\n]+)['"]\s*,\s*import\.meta\.url\s*\)/g;
const WORKER_NEW = /\bnew\s+(?:Shared)?Worker\s*\(/;
const MSG_SENT = /\btype\s*:\s*['"]([\w:./-]+)['"]/g;
const MSG_HANDLED = [/\bcase\s+['"]([\w:./-]+)['"]\s*:/g, /\btype\s*===?\s*['"]([\w:./-]+)['"]/g];

const isTypeOnlyClause = (clause) => {
  const m = clause.trim().match(/^\{([\s\S]*)\}$/);
  if (!m) return false;
  const items = m[1]
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  return items.length > 0 && items.every((s) => s.startsWith("type "));
};

function stripLineComments(text) {
  return text
    .split("\n")
    .filter((l) => !/^\s*(\/\/|\/\*|\*)/.test(l))
    .join("\n");
}

function jsEdges(file, text, fileSet, out) {
  const src = stripLineComments(text);
  const add = (spec, kind) =>
    out.edges.push({ from: file, to: resolveSpec(file, spec, fileSet), kind });
  for (const m of src.matchAll(STATIC_IMPORT))
    add(m[3], m[1] || isTypeOnlyClause(m[2]) ? "type-import" : "import");
  for (const m of src.matchAll(SIDE_EFFECT_IMPORT)) add(m[1], "import");
  for (const m of src.matchAll(RE_EXPORT))
    add(m[3], m[1] || isTypeOnlyClause(m[2]) ? "type-import" : "import");
  for (const m of src.matchAll(DYNAMIC_IMPORT)) add(m[1], "import");
  for (const m of src.matchAll(REQUIRE)) add(m[1], "import");
  for (const m of src.matchAll(WORKER_URL)) add(m[1], "worker");
  if (WORKER_NEW.test(src)) out.workerConstructors.push(file);
  if (file === "src/worker/client.ts") {
    // The constructor's own options ({ type: 'module' }) are not protocol messages.
    const body = src.replace(/new\s+(?:Shared)?Worker\s*\([^;]*?\)\s*\)?\s*;/g, ";");
    out.sent[file] = [...new Set([...body.matchAll(MSG_SENT)].map((m) => m[1]))].sort(byString);
  }
  if (/^src\/worker\/[^/]+\.worker\.ts$/.test(file)) {
    const names = MSG_HANDLED.flatMap((re) => [...src.matchAll(re)].map((m) => m[1]));
    out.handled[file] = [...new Set(names)].sort(byString);
  }
}

/** A root-relative URL as Vite serves it: the repo root first, then `public/`. */
function resolveRootUrl(spec, fileSet) {
  const rel = spec.replace(/^\//, "").split(/[?#]/)[0];
  return [rel, `public/${rel}`].find((c) => fileSet.has(c)) ?? `missing:${spec}`;
}

const HTML_SCRIPT = /<script\b[^>]*?\bsrc\s*=\s*["']([^"']+)["']/gi;
const HTML_LINK = /<link\b[^>]*>/gi;
const isRemote = (spec) => /^([a-z][a-z0-9+.-]*:|\/\/|#)/i.test(spec);

/** Edges from an HTML entry page: script and stylesheet tags (import), other links (asset). */
export function htmlEdges(file, text, fileSet, out) {
  const resolve = (spec) =>
    spec.startsWith("/") ? resolveRootUrl(spec, fileSet) : resolveSpec(file, `./${spec}`, fileSet);
  const add = (spec, kind) => {
    if (!isRemote(spec)) out.edges.push({ from: file, to: resolve(spec), kind });
  };
  for (const m of text.matchAll(HTML_SCRIPT)) add(m[1], "import");
  for (const [tag] of text.matchAll(HTML_LINK)) {
    const href = /\bhref\s*=\s*["']([^"']+)["']/i.exec(tag)?.[1];
    if (href !== undefined)
      add(href, /\brel\s*=\s*["']stylesheet["']/i.test(tag) ? "import" : "asset");
  }
}

const CSS_IMPORT = /@import\s+(?:url\(\s*)?["']([^"']+)["']/g;
const CSS_URL = /\burl\(\s*["']?([^"')\s]+)["']?\s*\)/g;

/** Edges from a stylesheet: `@import` (import; a bare name is a package) and `url()` (asset). */
export function cssEdges(file, text, fileSet, out) {
  const src = text.replace(/\/\*[\s\S]*?\*\//g, "");
  const local = (spec) => {
    const s = spec.split(/[?#]/)[0];
    if (s.startsWith("/")) return resolveRootUrl(s, fileSet);
    return resolveSpec(file, s.startsWith(".") ? s : `./${s}`, fileSet);
  };
  for (const m of src.matchAll(CSS_IMPORT)) {
    const spec = m[1];
    if (isRemote(spec)) continue;
    const isLocal = spec.startsWith(".") || spec.startsWith("/");
    out.edges.push({ from: file, to: isLocal ? local(spec) : externalId(spec), kind: "import" });
  }
  for (const m of src.matchAll(CSS_URL)) {
    // `@import url("x")` is an import, already added above.
    if (isRemote(m[1]) || /@import\s+$/.test(src.slice(0, m.index))) continue;
    out.edges.push({ from: file, to: local(m[1]), kind: "asset" });
  }
}

/** Points edges at a file inside a collapsed folder to that folder's node. */
export function collapseTargets(edges, groupOf) {
  return edges.map((e) => {
    const g = e.to.includes(":") ? undefined : groupOf(e.to);
    return g === undefined ? e : { ...e, to: g };
  });
}

function rustEdges(file, text, fileSet, out) {
  const dir = path.posix.dirname(file);
  const stem = path.posix.basename(file, ".rs");
  const modDir = ["main", "lib", "mod"].includes(stem) ? dir : `${dir}/${stem}`;
  for (const m of text.matchAll(/^\s*(?:pub(?:\([^)]*\))?\s+)?mod\s+(\w+)\s*;/gm)) {
    const c = [`${modDir}/${m[1]}.rs`, `${modDir}/${m[1]}/mod.rs`].find((p) => fileSet.has(p));
    out.edges.push({ from: file, to: c ?? `missing:${modDir}/${m[1]}.rs`, kind: "rust-mod" });
  }
  const crateRoot = file.includes("/src/") ? file.slice(0, file.indexOf("/src/") + 4) : dir;
  const names = new Set();
  for (const m of text.matchAll(/\buse\s+crate::(\w+)/g)) names.add(m[1]);
  for (const m of text.matchAll(/\buse\s+crate::\{([^}]*)\}/g))
    for (const s of m[1].split(",")) if (s.trim()) names.add(s.trim().split("::")[0]);
  for (const n of names) {
    const c = [`${crateRoot}/${n}.rs`, `${crateRoot}/${n}/mod.rs`].find((p) => fileSet.has(p));
    out.edges.push({ from: file, to: c ?? `missing:${crateRoot}/${n}.rs`, kind: "rust-use" });
  }
}

function capabilityEdges(file, text, out) {
  let json;
  try {
    json = JSON.parse(text);
  } catch {
    out.unparsable.push(file);
    return;
  }
  for (const p of json.permissions ?? []) {
    const id = typeof p === "string" ? p : p?.identifier;
    if (id) out.edges.push({ from: file, to: `perm:${id}`, kind: "permission" });
  }
}

// ---------------------------------------------------------------- build
export function buildGraph(root) {
  const files = listFiles(root);
  const purposes = loadPurposes(root);
  const groups = Object.keys(purposes)
    .filter((k) => k.endsWith("/**"))
    .sort((a, b) => b.length - a.length);
  const groupOf = (f) => groups.find((g) => f.startsWith(g.slice(0, -2)));
  const fileSet = new Set(files);
  const out = { edges: [], workerConstructors: [], sent: {}, handled: {}, unparsable: [] };
  const groupCounts = {};
  const loose = [];
  for (const f of files) {
    const g = groupOf(f);
    if (g) {
      groupCounts[g] = (groupCounts[g] ?? 0) + 1;
      continue;
    }
    loose.push(f);
    if (!existsSync(path.join(root, f))) continue;
    if (JS_EXT.test(f)) jsEdges(f, readFileSync(path.join(root, f), "utf8"), fileSet, out);
    else if (f.endsWith(".html"))
      htmlEdges(f, readFileSync(path.join(root, f), "utf8"), fileSet, out);
    else if (f.endsWith(".css"))
      cssEdges(f, readFileSync(path.join(root, f), "utf8"), fileSet, out);
    else if (f.endsWith(".rs"))
      rustEdges(f, readFileSync(path.join(root, f), "utf8"), fileSet, out);
    else if (/^src-tauri\/capabilities\/[^/]+\.json$/.test(f))
      capabilityEdges(f, readFileSync(path.join(root, f), "utf8"), out);
  }
  for (const [client, names] of Object.entries(out.sent)) {
    for (const [worker, handled] of Object.entries(out.handled)) {
      for (const n of names)
        if (handled.includes(n))
          out.edges.push({ from: client, to: worker, kind: "message", label: n });
    }
  }
  out.edges = collapseTargets(out.edges, groupOf);
  const nodes = new Map();
  for (const f of loose)
    nodes.set(f, { id: f, type: "file", layer: layerOf(f), purpose: purposes[f] ?? null });
  for (const g of Object.keys(groupCounts))
    nodes.set(g, {
      id: g,
      type: "group",
      layer: layerOf(g),
      purpose: purposes[g],
      fileCount: groupCounts[g],
    });
  for (const e of out.edges) {
    if (nodes.has(e.to)) continue;
    const type = e.to.startsWith("pkg:")
      ? "package"
      : e.to.startsWith("node:")
        ? "builtin"
        : e.to.startsWith("perm:")
          ? "permission"
          : "missing";
    nodes.set(e.to, { id: e.to, type, layer: layerOf(e.to) });
  }
  const edgeKey = (e) => `${e.from}\0${e.to}\0${e.kind}\0${e.label ?? ""}`;
  const edges = [...new Map(out.edges.map((e) => [edgeKey(e), e])).values()].sort((a, b) =>
    byString(edgeKey(a), edgeKey(b)),
  );
  return {
    graph: {
      generatedBy: "tools/repo_graph/build.mjs",
      fileCount: files.length,
      nodes: [...nodes.values()].sort((a, b) => byString(a.id, b.id)),
      edges,
      workerConstructors: [...new Set(out.workerConstructors)].sort(byString),
      workerMessages: { sent: out.sent, handled: out.handled },
    },
    files,
    purposes,
    groups,
    unparsable: out.unparsable,
  };
}

// ---------------------------------------------------------------- render
const plural = (n, word) => `${n} ${word}${n === 1 ? "" : "s"}`;
const cell = (s) => String(s).replace(/\|/g, "\\|").replace(/\n/g, " ");

function renderTree(graph) {
  const tree = {};
  for (const n of graph.nodes) {
    if (n.type !== "file" && n.type !== "group") continue;
    const parts = n.id.split("/");
    let cur = tree;
    for (const p of parts.slice(0, -1)) cur = cur[`${p}/`] ??= {};
    cur[parts.at(-1) === "**" ? "**" : parts.at(-1)] = n;
  }
  const lines = ["."];
  const walk = (obj, prefix) => {
    const keys = Object.keys(obj).sort(byString);
    keys.forEach((k, i) => {
      const last = i === keys.length - 1;
      const v = obj[k];
      const branch = last ? "└── " : "├── ";
      if (v.id && v.type === "group") {
        lines[lines.length - 1] += `  (${plural(v.fileCount, "file")}, collapsed)`;
      } else if (v.id) {
        lines.push(`${prefix}${branch}${k}`);
      } else {
        lines.push(`${prefix}${branch}${k}`);
        walk(v, prefix + (last ? "    " : "│   "));
      }
    });
  };
  walk(tree, "");
  return lines.join("\n");
}

function renderMermaid(graph) {
  const code = graph.nodes.filter((n) => n.type === "file" && CODE_LAYERS.includes(n.layer));
  const ids = new Map(code.map((n, i) => [n.id, `n${i}`]));
  const sg = (l) => l.replace(/-/g, "_");
  const lines = ["```mermaid", "flowchart LR"];
  const layers = CODE_LAYERS.filter(
    (l) => FLOW.includes(l) || l === "platform" || l === "tools" || code.some((n) => n.layer === l),
  );
  for (const l of layers) {
    lines.push(`  subgraph ${sg(l)}["${l}"]`);
    const members = code.filter((n) => n.layer === l);
    if (!members.length) lines.push(`    ${sg(l)}_empty["(no files yet)"]`);
    for (const n of members) lines.push(`    ${ids.get(n.id)}["${n.id.replace(/"/g, "'")}"]`);
    lines.push("  end");
  }
  for (let i = 0; i + 1 < FLOW.length; i++) lines.push(`  ${sg(FLOW[i])} -.-> ${sg(FLOW[i + 1])}`);
  for (const e of graph.edges) {
    if (!ids.has(e.from) || !ids.has(e.to)) continue;
    const label = e.kind === "import" ? "" : `|${e.label ?? e.kind}|`;
    lines.push(`  ${ids.get(e.from)} -->${label} ${ids.get(e.to)}`);
  }
  lines.push("```");
  return lines.join("\n");
}

function renderInventory(graph) {
  const out = new Map();
  const inc = new Map();
  for (const e of graph.edges) {
    (out.get(e.from) ?? out.set(e.from, new Set()).get(e.from)).add(e.to);
    (inc.get(e.to) ?? inc.set(e.to, new Set()).get(e.to)).add(e.from);
  }
  const list = (s) =>
    s && s.size
      ? [...s]
          .sort(byString)
          .map((x) => `\`${x}\``)
          .join(", ")
      : "—";
  const rows = ["| Path | Layer | Purpose | Imports | Imported by |", "|---|---|---|---|---|"];
  for (const n of graph.nodes) {
    if (n.type !== "file" && n.type !== "group") continue;
    const label =
      n.type === "group" ? `\`${n.id}\` (${plural(n.fileCount, "file")})` : `\`${n.id}\``;
    rows.push(
      `| ${label} | ${n.layer} | ${cell(n.purpose ?? "(missing purpose)")} | ${list(out.get(n.id))} | ${list(inc.get(n.id))} |`,
    );
  }
  return rows.join("\n");
}

export function renderGraphJson(graph) {
  return `${JSON.stringify(graph, null, 2)}\n`;
}

export function renderMap(graph) {
  const files = graph.nodes.filter((n) => n.type === "file").length;
  const groups = graph.nodes.filter((n) => n.type === "group");
  const grouped = groups.reduce((s, g) => s + g.fileCount, 0);
  return [
    "# Repository map",
    "",
    "Generated by `npm run graph` from `docs/repo-graph/purposes.json` and the source.",
    "Do not edit by hand: `npm run graph:check` fails when this file is out of date.",
    "",
    `${graph.fileCount} files: ${files} listed individually, ${grouped} in ${groups.length} collapsed vendored or asset folders. ${graph.edges.length} edges.`,
    "",
    "## Directory tree",
    "",
    "```text",
    renderTree(graph),
    "```",
    "",
    "## Layers",
    "",
    "Intended flow: ui → state → worker client → worker → engine; platform and tools beside it. Dotted arrows show the intended layer order; solid arrows are real edges.",
    "",
    renderMermaid(graph),
    "",
    "## Inventory",
    "",
    renderInventory(graph),
    "",
  ].join("\n");
}

// ---------------------------------------------------------------- checks
export function checkRules(graph, rulesFile) {
  const { rules } = JSON.parse(readFileSync(rulesFile, "utf8"));
  const violations = [];
  for (const r of rules) {
    if (r.kind === "worker-construct") {
      for (const f of graph.workerConstructors) {
        if (matchAny(r.from, f) && !matchAny(r.except, f))
          violations.push(`${r.id}: ${f} constructs a Worker`);
      }
      continue;
    }
    for (const e of graph.edges) {
      if (!["import", "type-import", "worker"].includes(e.kind)) continue;
      if (!matchAny(r.from, e.from) || matchAny(r.except, e.from) || !matchAny(r.to, e.to))
        continue;
      if (e.kind === "type-import" && matchAny(r.allowTypeOnlyTo, e.to)) continue;
      violations.push(`${r.id}: ${e.from} -> ${e.to} (${e.kind})`);
    }
  }
  return violations.sort(byString);
}

export function checkPurposes(built) {
  const { files, purposes, groups, graph } = built;
  const missing = files.filter(
    (f) => !purposes[f] && !groups.some((g) => f.startsWith(g.slice(0, -2))),
  );
  const stale = Object.keys(purposes).filter((k) =>
    k.endsWith("/**") ? !files.some((f) => f.startsWith(k.slice(0, -2))) : !files.includes(k),
  );
  const empty = Object.entries(purposes)
    .filter(([, v]) => typeof v !== "string" || !v.trim())
    .map(([k]) => k);
  const unresolved = graph.edges
    .filter((e) => e.to.startsWith("missing:"))
    .map((e) => `${e.from} -> ${e.to.slice(8)}`);
  return { missing, stale: stale.sort(byString), empty: empty.sort(byString), unresolved };
}

export function readNormalized(file) {
  return existsSync(file) ? readFileSync(file, "utf8").replace(/\r\n/g, "\n") : null;
}
