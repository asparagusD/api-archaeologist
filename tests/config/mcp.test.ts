// Configuration tests for .mcp.json: it registers exactly the servers documented in docs/MCP.md
// and holds no credential (CLAUDE.md MCP safety rules).
import { describe, expect, it } from "vitest";
import { readJson, readText } from "./read";

interface McpConfig {
  mcpServers: Record<string, Record<string, unknown>>;
}

const mcp = readJson(".mcp.json") as McpConfig;

/** Server names from the first column of the "## Servers" table in docs/MCP.md. */
function documentedServers(): string[] {
  const doc = readText("docs/MCP.md");
  const section = doc.split(/^## /m).find((s) => s.startsWith("Servers"));
  if (section === undefined) throw new Error("docs/MCP.md has no Servers section");
  const names: string[] = [];
  for (const line of section.split(/\r?\n/)) {
    const name = /^\|\s*`([a-z0-9-]+)`/.exec(line)?.[1];
    if (name !== undefined) names.push(name);
  }
  return names.sort();
}

/** Every [path, value] pair of string leaves and every object key in a JSON value. */
function walk(value: unknown, at: string, out: [string, string][]): [string, string][] {
  if (typeof value === "string") out.push([at, value]);
  else if (Array.isArray(value)) value.forEach((v, i) => walk(v, `${at}[${i}]`, out));
  else if (value !== null && typeof value === "object") {
    for (const [k, v] of Object.entries(value)) {
      out.push([`${at}.${k}`, k]);
      walk(v, `${at}.${k}`, out);
    }
  }
  return out;
}

const SECRET_NAME = /token|secret|password|passwd|api[_-]?key|auth|bearer|credential|cookie/i;
const SECRET_VALUE = /bearer\s|^sk-|ghp_|github_pat_|xox[abp]-|^eyJ[\w-]+\.|[A-Za-z0-9+/]{40,}/;

describe(".mcp.json", () => {
  it("registers exactly the servers documented in docs/MCP.md", () => {
    expect(Object.keys(mcp.mcpServers).sort()).toEqual(documentedServers());
  });

  it("sends no headers and sets no credential-like name or value", () => {
    for (const [name, server] of Object.entries(mcp.mcpServers)) {
      expect(server, name).not.toHaveProperty("headers");
    }
    for (const [at, s] of walk(mcp, "$", [])) {
      expect(SECRET_NAME.test(s), `${at} name`).toBe(false);
      expect(SECRET_VALUE.test(s), `${at} value`).toBe(false);
    }
  });

  it("uses URLs without credentials or query strings", () => {
    for (const [name, server] of Object.entries(mcp.mcpServers)) {
      if (typeof server.url !== "string") continue;
      const u = new URL(server.url);
      expect(u.protocol, name).toBe("https:");
      expect(u.username + u.password + u.search, name).toBe("");
    }
  });
});
