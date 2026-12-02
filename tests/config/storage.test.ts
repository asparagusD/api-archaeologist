// The theme preference is the app's one stored value (ADR-0027, THREAT_MODEL T10): storage APIs
// appear only in the theme files, there is exactly one write with one key, theme-init.js reads
// the same key and accepts only light or dark, and the lint exception lifts localStorage alone.
import { ESLint } from "eslint";
import { describe, expect, it } from "vitest";
import { listFiles, readText, repoRoot } from "./read";

const THEME_FILES = ["src/ui/theme.ts", "src/ui/theme.test.ts", "public/theme-init.js"];
const STORAGE = /\b(localStorage|sessionStorage|indexedDB|caches)\b/;

describe("stored state", () => {
  it("no file outside the theme files mentions a storage API", () => {
    const files = [...listFiles("src"), ...listFiles("public")].filter(
      (f) => /\.(ts|tsx|js|mjs|html)$/.test(f) && !THEME_FILES.includes(f),
    );
    for (const f of files) expect(readText(f), f).not.toMatch(STORAGE);
  });

  it("theme.ts writes once, with THEME_KEY and a typed light/dark value", () => {
    const src = readText("src/ui/theme.ts");
    expect(src.match(/\.setItem\(/g)).toHaveLength(1);
    expect(src).toMatch(
      /function store\(value: StoredTheme\): void \{\s*window\.localStorage\.setItem\(THEME_KEY, value\);/,
    );
    expect(src).toMatch(/type StoredTheme = Exclude<ThemePreference, "system">;/);
    expect(src).toMatch(/export const THEME_KEY = "stratum\.theme";/);
  });

  it("theme-init.js reads only that key and accepts only light or dark", () => {
    const init = readText("public/theme-init.js");
    expect(init.match(/getItem\("([^"]+)"\)/g)).toEqual(['getItem("stratum.theme")']);
    expect(init).not.toMatch(/setItem|removeItem|sessionStorage|indexedDB|caches/);
    expect(init).toMatch(/pref === "light" \|\| pref === "dark"/);
  });
});

describe("the lint exception lifts localStorage only", () => {
  const eslint = new ESLint({ cwd: repoRoot });
  const ruleIds = async (code: string, filePath: string) =>
    (await eslint.lintText(code, { filePath })).flatMap((r) => r.messages).map((m) => m.ruleId);
  /** What ESLint makes of the file, for the failure message: ignored or not, and the rules. */
  const explain = async (code: string, filePath: string) => {
    const again = await ruleIds(code, filePath);
    const results = await eslint.lintText(code, { filePath, warnIgnored: true });
    const config = (await eslint.calculateConfigForFile(filePath)) as
      { rules?: Record<string, unknown> } | undefined;
    return JSON.stringify({
      repoRoot,
      secondPlainCall: again,
      ignored: await eslint.isPathIgnored(filePath),
      restricted: Object.keys(config?.rules ?? {}).filter((r) => r.startsWith("no-restricted")),
      messages: results.flatMap((r) => r.messages).map((m) => `${m.ruleId}: ${m.message}`),
    });
  };

  it.each(["src/ui/theme.ts", "public/theme-init.js"])(
    "%s still rejects network, eval and sessionStorage",
    async (file) => {
      const code = 'fetch("x"); eval("1"); sessionStorage.getItem("k"); window.fetch("y");\n';
      const ids = await ruleIds(code, file);
      expect(
        ids.filter((id) => id === "no-restricted-globals").length,
        await explain(code, file),
      ).toBeGreaterThanOrEqual(3);
      expect(ids).toContain("no-restricted-properties");
    },
    60_000,
  );

  it("any other src file still rejects localStorage", async () => {
    const code = 'localStorage.getItem("k");\n';
    const ids = await ruleIds(code, "src/ui/App.tsx");
    expect(ids, await explain(code, "src/ui/App.tsx")).toContain("no-restricted-globals");
  }, 60_000);
});
