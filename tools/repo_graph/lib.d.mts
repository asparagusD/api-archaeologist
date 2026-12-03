// Types for the parts of lib.mjs that TypeScript code imports (tests/tools/repoGraph.test.ts).
// lib.mjs stays plain, dependency-free JavaScript for `node tools/repo_graph/*.mjs`.
export interface GraphEdge {
  from: string;
  to: string;
  kind: string;
  label?: string;
}

export interface EdgeSink {
  edges: GraphEdge[];
}

/** Edges from an HTML entry page: script and stylesheet tags (import), other links (asset). */
export function htmlEdges(file: string, text: string, fileSet: Set<string>, out: EdgeSink): void;

/** Edges from a stylesheet: `@import` (import; a bare name is a package) and `url()` (asset). */
export function cssEdges(file: string, text: string, fileSet: Set<string>, out: EdgeSink): void;

/** Points edges at a file inside a collapsed folder to that folder's node. */
export function collapseTargets<E extends GraphEdge>(
  edges: readonly E[],
  groupOf: (file: string) => string | undefined,
): E[];
