// Tests for the repo graph builder's edge extraction (tools/repo_graph/lib.mjs, C11.4): HTML entry
// pages and stylesheets produce edges, root-relative URLs resolve as Vite serves them (repo root,
// then public/), and an edge into a collapsed folder points at that folder's node.
import { describe, expect, it } from "vitest";
import { collapseTargets, cssEdges, htmlEdges } from "../../tools/repo_graph/lib.mjs";

interface Edge {
  from: string;
  to: string;
  kind: string;
}
const FILES = new Set([
  "index.html",
  "src/main.tsx",
  "src/styles/index.css",
  "src/styles/tokens.css",
  "src/styles/fonts.css",
  "src/styles/fonts/a/A.woff2",
  "src/ui/shell/shell.css",
  "public/theme-init.js",
  "public/favicon.png",
]);
const run = (fn: typeof htmlEdges, file: string, text: string): Edge[] => {
  const out = { edges: [] as Edge[] };
  fn(file, text, FILES, out);
  return out.edges;
};

describe("htmlEdges", () => {
  it("links module scripts and stylesheets as imports, other links as assets, from root or public/", () => {
    const html = [
      '<link rel="icon" type="image/png" href="/favicon.png" />',
      '<script src="/theme-init.js"></script>',
      '<link rel="stylesheet" href="/src/styles/index.css" />',
      '<script type="module" src="/src/main.tsx"></script>',
    ].join("\n");
    expect(run(htmlEdges, "index.html", html)).toEqual([
      { from: "index.html", to: "public/theme-init.js", kind: "import" },
      { from: "index.html", to: "src/main.tsx", kind: "import" },
      { from: "index.html", to: "public/favicon.png", kind: "asset" },
      { from: "index.html", to: "src/styles/index.css", kind: "import" },
    ]);
  });

  it("skips remote URLs and reports a missing local one", () => {
    const html =
      '<script src="https://cdn.example.test/x.js"></script><script src="/nope.js"></script>';
    expect(run(htmlEdges, "index.html", html)).toEqual([
      { from: "index.html", to: "missing:/nope.js", kind: "import" },
    ]);
  });
});

describe("cssEdges", () => {
  it("turns @import into imports (a bare name is a package) and url() into assets", () => {
    const css = [
      '@import "tailwindcss";',
      '@import "./tokens.css";',
      "@import url('../ui/shell/shell.css');",
      '/* @import "./commented.css"; */',
    ].join("\n");
    expect(run(cssEdges, "src/styles/index.css", css)).toEqual([
      { from: "src/styles/index.css", to: "pkg:tailwindcss", kind: "import" },
      { from: "src/styles/index.css", to: "src/styles/tokens.css", kind: "import" },
      { from: "src/styles/index.css", to: "src/ui/shell/shell.css", kind: "import" },
    ]);
  });

  it("resolves url() relative to the stylesheet, drops query and hash, skips data and remote URLs", () => {
    const css = [
      'src: url("./fonts/a/A.woff2?v=1") format("woff2");',
      "background: url(data:image/png;base64,AAAA);",
      'background: url("https://example.test/x.png");',
    ].join("\n");
    expect(run(cssEdges, "src/styles/fonts.css", css)).toEqual([
      { from: "src/styles/fonts.css", to: "src/styles/fonts/a/A.woff2", kind: "asset" },
    ]);
  });
});

describe("collapseTargets", () => {
  it("points an edge into a collapsed folder at the folder and leaves the rest alone", () => {
    const groupOf = (f: string) =>
      f.startsWith("src/styles/fonts/") ? "src/styles/fonts/**" : undefined;
    const edges: Edge[] = [
      { from: "src/styles/fonts.css", to: "src/styles/fonts/a/A.woff2", kind: "asset" },
      { from: "src/styles/index.css", to: "pkg:tailwindcss", kind: "import" },
      { from: "src/styles/index.css", to: "src/styles/tokens.css", kind: "import" },
    ];
    expect(collapseTargets(edges, groupOf).map((e: Edge) => e.to)).toEqual([
      "src/styles/fonts/**",
      "pkg:tailwindcss",
      "src/styles/tokens.css",
    ]);
  });
});
