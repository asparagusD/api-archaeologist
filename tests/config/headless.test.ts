// Headless primitives (ADR-0028): Base UI is imported only inside src/ui/primitives, never as the
// whole-package barrel, never its Select or ScrollArea (the parts that inject <style> tags, which
// style-src 'self' blocks), and every entry that renders primitives wraps them in
// <CSPProvider disableStyleElements>.
import { describe, expect, it } from "vitest";
import { listFiles, readText } from "./read";

const SOURCES = listFiles("src").filter((f) => /\.(ts|tsx)$/.test(f));
const importsOf = (f: string) =>
  [...readText(f).matchAll(/from\s+["']([^"']+)["']/g)].map((m) => m[1] ?? "");

describe("Base UI usage", () => {
  it("is pinned to an exact version", () => {
    const pkg = JSON.parse(readText("package.json")) as { dependencies: Record<string, string> };
    expect(pkg.dependencies["@base-ui/react"]).toMatch(/^\d+\.\d+\.\d+$/);
  });

  it("is imported only by the primitives and the lab root's CSPProvider", () => {
    for (const f of SOURCES) {
      const base = importsOf(f).filter((s) => s.startsWith("@base-ui/"));
      if (base.length === 0) continue;
      const allowed =
        f.startsWith("src/ui/primitives/") ||
        base.every((s) => s === "@base-ui/react/csp-provider");
      expect(allowed, f).toBe(true);
    }
  });

  it("never through the barrel, Select or ScrollArea", () => {
    for (const f of SOURCES) {
      for (const s of importsOf(f)) {
        expect(s, f).not.toBe("@base-ui/react");
        expect(s, f).not.toMatch(/^@base-ui\/react\/(select|scroll-area)/);
      }
    }
  });

  it("every entry that renders primitives disables Base UI style elements", () => {
    const entries = ["src/lab/Lab.tsx", "src/main.tsx"];
    const rendersPrimitives = (entry: string) =>
      entry === "src/lab/Lab.tsx" ||
      SOURCES.some(
        (f) =>
          !f.startsWith("src/lab/") &&
          !f.startsWith("src/ui/primitives/") &&
          importsOf(f).some((s) => s.includes("primitives/")),
      );
    for (const entry of entries.filter(rendersPrimitives)) {
      expect(readText(entry), entry).toMatch(/<CSPProvider disableStyleElements>/);
    }
  });
});
