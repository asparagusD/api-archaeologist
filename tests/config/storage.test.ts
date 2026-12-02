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

  /** The globals and object.property pairs a file's resolved no-restricted-* rules ban. Read
   *  from the resolved config: on CI the first typed lintText of a .ts file returned no
   *  messages at all (docs/DEBUG_LOG.md, C8 close), so TS files are checked by configuration. */
  type Option = string | { name?: string; object?: string; property?: string };
  const banned = async (filePath: string) => {
    const config = (await eslint.calculateConfigForFile(filePath)) as {
      rules?: Record<string, unknown[]>;
    };
    const options = (rule: string) => (config.rules?.[rule] ?? []).slice(1) as Option[];
    return {
      globals: options("no-restricted-globals").map((o) => (typeof o === "string" ? o : o.name)),
      properties: options("no-restricted-properties")
        .filter((o): o is Exclude<Option, string> => typeof o !== "string")
        .map((o) => `${o.object ?? "*"}.${o.property ?? ""}`),
    };
  };

  it("src/ui/theme.ts still bans network, eval and the other stores, not localStorage", async () => {
    const { globals, properties } = await banned("src/ui/theme.ts");
    expect(globals).toEqual(expect.arrayContaining(["fetch", "eval", "sessionStorage", "caches"]));
    expect(globals).not.toContain("localStorage");
    expect(properties).toEqual(expect.arrayContaining(["window.fetch", "window.sessionStorage"]));
    expect(properties).not.toContain("window.localStorage");
  }, 60_000);

  it("public/theme-init.js still rejects network, eval and sessionStorage", async () => {
    const ids = await ruleIds(
      'fetch("x"); eval("1"); sessionStorage.getItem("k"); window.fetch("y");\n',
      "public/theme-init.js",
    );
    expect(ids.filter((id) => id === "no-restricted-globals").length).toBeGreaterThanOrEqual(3);
    expect(ids).toContain("no-restricted-properties");
  }, 60_000);

  it("any other src file still bans localStorage", async () => {
    const { globals, properties } = await banned("src/ui/App.tsx");
    expect(globals).toContain("localStorage");
    expect(properties).toContain("window.localStorage");
  }, 60_000);
});
