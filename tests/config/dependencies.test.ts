// Configuration tests for the desktop shell's dependencies: Cargo.toml dependency sections equal
// an allow-list; the dialog plugin is the only Tauri plugin, initialised in Rust only, with no
// JavaScript package and no webview permission (THREAT_MODEL T12, T14; ADR-0002, C7.4).
import { describe, expect, it } from "vitest";
import { listDir, readJson, readText } from "./read";

const CARGO_ALLOWED: Record<string, string[]> = {
  dependencies: ["tauri", "tauri-plugin-dialog"],
  "build-dependencies": ["tauri-build"],
  // ADR-0040: the shell creates the main window's WebView2 environment (custom crash reporting).
  "target.'cfg(windows)'.dependencies": ["webview2-com", "windows-core"],
};

/** Dependency names per `[...dependencies]` section of a Cargo.toml (flat tables only). */
function cargoDependencySections(toml: string): Map<string, string[]> {
  const sections = new Map<string, string[]>();
  let current: string | null = null;
  for (const raw of toml.split(/\r?\n/)) {
    const line = raw.replace(/#.*$/, "").trim();
    if (line === "") continue;
    const header = /^\[([^\]]+)\]$/.exec(line)?.[1];
    if (header !== undefined) {
      const name = header.trim();
      current = /(^|\.)(dev-|build-)?dependencies(\.|$)/.test(name) ? name : null;
      if (current !== null && !sections.has(current)) sections.set(current, []);
      continue;
    }
    const key = /^([A-Za-z0-9_-]+)\s*=/.exec(line)?.[1];
    if (current !== null && key !== undefined) sections.get(current)?.push(key);
  }
  return sections;
}

describe("Cargo.toml", () => {
  const sections = cargoDependencySections(readText("src-tauri/Cargo.toml"));

  it("has only the allow-listed dependency sections and crates", () => {
    expect(Object.fromEntries(sections)).toEqual(CARGO_ALLOWED);
  });

  it("pins every crate exactly (two-week age rule, constraint 8)", () => {
    const toml = readText("src-tauri/Cargo.toml");
    for (const crates of Object.values(CARGO_ALLOWED)) {
      for (const c of crates) {
        expect(toml, c).toMatch(new RegExp(`^${c} = \\{ version = "=\\d+\\.\\d+\\.\\d+"`, "m"));
      }
    }
  });
});

describe("Tauri plugins", () => {
  it("are only the dialog plugin, initialised in the shell for save_export", () => {
    const lib = readText("src-tauri/src/lib.rs");
    expect(lib.match(/\.plugin\s*\([^)]*\)/g)).toEqual([".plugin(tauri_plugin_dialog::init()"]);
    expect([...new Set(lib.match(/tauri_plugin_[a-z_]+/g))]).toEqual(["tauri_plugin_dialog"]);
  });

  it("are not installed on the JavaScript side", () => {
    const pkg = readJson("package.json") as Record<string, Record<string, string> | undefined>;
    const names = [
      ...Object.keys(pkg.dependencies ?? {}),
      ...Object.keys(pkg.devDependencies ?? {}),
    ];
    expect(names.filter((n) => /^@tauri-apps\/plugin-|tauri-plugin/.test(n))).toEqual([]);
  });
});

/** Runtime npm dependencies, exact versions and licences (constraint 8); ADR-0020 adds yaml,
 *  ADR-0028 adds Base UI, ADR-0031 adds TanStack Virtual. */
const NPM_RUNTIME: Record<string, { version: string; license: string }> = {
  "@base-ui/react": { version: "1.9.0", license: "MIT" },
  "@tanstack/react-virtual": { version: "3.14.26", license: "MIT" },
  "@tauri-apps/api": { version: "2.12.5", license: "Apache-2.0 OR MIT" },
  react: { version: "19.3.1", license: "MIT" },
  "react-dom": { version: "19.3.1", license: "MIT" },
  yaml: { version: "2.9.1", license: "ISC" },
};

describe("package.json runtime dependencies", () => {
  const pkg = readJson("package.json") as Record<string, Record<string, string> | undefined>;

  it("equal the allow-list, pinned exactly, with the recorded licences", () => {
    const want = Object.fromEntries(Object.entries(NPM_RUNTIME).map(([n, d]) => [n, d.version]));
    expect(pkg.dependencies).toEqual(want);
    for (const [name, d] of Object.entries(NPM_RUNTIME)) {
      const installed = readJson(`node_modules/${name}/package.json`) as Record<string, string>;
      expect(installed.license, name).toBe(d.license);
    }
  });

  it("install TanStack Virtual's one dependency at the version its release pins (ADR-0031)", () => {
    const core = readJson("node_modules/@tanstack/virtual-core/package.json") as Record<
      string,
      string
    >;
    expect([core.version, core.license]).toEqual(["3.19.11", "MIT"]);
    const react = readJson("node_modules/@tanstack/react-virtual/package.json") as Record<
      string,
      Record<string, string> | undefined
    >;
    expect(react.dependencies).toEqual({ "@tanstack/virtual-core": "3.19.11" });
  });

  it("ship TanStack Virtual without network APIs, eval or new Function (constraints 3, 5)", () => {
    const files: string[] = [];
    const walk = (rel: string) => {
      for (const f of listDir(rel)) {
        const p = `${rel}/${f}`;
        if (/\.(m?js|cjs)$/.test(p)) files.push(p);
        else if (!f.includes(".")) walk(p);
      }
    };
    walk("node_modules/@tanstack/react-virtual/dist");
    walk("node_modules/@tanstack/virtual-core/dist");
    expect(files.length).toBeGreaterThan(4);
    const banned =
      /\bfetch\s*\(|XMLHttpRequest|WebSocket|EventSource|sendBeacon|new Function|\beval\s*\(|innerHTML/;
    for (const f of files) expect(readText(f), f).not.toMatch(banned);
  });

  it("keep the OpenAPI validator a dev dependency (ADR-0021)", () => {
    expect(pkg.devDependencies?.["@seriousme/openapi-schema-validator"]).toBe("2.12.0");
  });

  it("ship a yaml browser build without eval or new Function (constraint 3, ADR-0020)", () => {
    const files: string[] = [];
    const walk = (rel: string) => {
      for (const f of listDir(rel)) {
        const p = `${rel}/${f}`;
        if (p.endsWith(".js")) files.push(p);
        else if (!f.includes(".")) walk(p);
      }
    };
    walk("node_modules/yaml/browser");
    expect(files.length).toBeGreaterThan(10);
    for (const f of files) expect(readText(f), f).not.toMatch(/new Function|\beval\s*\(/);
  });
});
