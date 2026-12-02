// Shared helpers for configuration tests: read repo files relative to the repository root and
// normalise a Tauri CSP value (string or directive map) into directive -> source list.
import { readFileSync, readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";

export const repoRoot = fileURLToPath(new URL("../../", import.meta.url));

export function readText(rel: string): string {
  return readFileSync(path.join(repoRoot, rel), "utf8");
}

export function readJson(rel: string): unknown {
  return JSON.parse(readText(rel));
}

export function listDir(rel: string): string[] {
  return readdirSync(path.join(repoRoot, rel)).sort();
}

export type CspValue = string | Record<string, string | string[]> | null | undefined;

export function parseCsp(csp: CspValue): Map<string, string[]> {
  const out = new Map<string, string[]>();
  if (csp === null || csp === undefined) return out;
  const split = (v: string) =>
    v
      .trim()
      .split(/\s+/)
      .filter((s) => s.length > 0);
  if (typeof csp === "string") {
    for (const part of csp.split(";")) {
      const [name, ...sources] = split(part);
      if (name !== undefined) out.set(name.toLowerCase(), sources);
    }
    return out;
  }
  for (const [name, value] of Object.entries(csp)) {
    out.set(name.toLowerCase(), Array.isArray(value) ? value.flatMap(split) : split(value));
  }
  return out;
}

export function cspToHeader(csp: Map<string, string[]>): string {
  return [...csp].map(([name, sources]) => [name, ...sources].join(" ")).join("; ");
}

/** Every file under a repo directory, recursively, as repo-relative paths with `/`. */
export function listFiles(rel: string): string[] {
  return readdirSync(path.join(repoRoot, rel), { recursive: true, withFileTypes: true })
    .filter((d) => d.isFile())
    .map((d) => path.relative(repoRoot, path.join(d.parentPath, d.name)).split(path.sep).join("/"))
    .sort();
}
