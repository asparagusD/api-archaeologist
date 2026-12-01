// Configuration tests for the desktop shell's dependencies: Cargo.toml dependency sections equal
// an allow-list, and no Tauri plugin (shell, HTTP, opener or any other) is declared or initialised
// on either side (THREAT_MODEL T12, T14; ADR-0002).
import { describe, expect, it } from "vitest";
import { readJson, readText } from "./read";

const CARGO_ALLOWED: Record<string, string[]> = {
  dependencies: ["tauri"],
  "build-dependencies": ["tauri-build"],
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
  it("are not initialised in the shell", () => {
    expect(readText("src-tauri/src/lib.rs")).not.toMatch(/\.plugin\s*\(|tauri_plugin_/);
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
