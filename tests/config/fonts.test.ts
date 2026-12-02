// Bundled fonts (C8.2b, CLAUDE.md constraint 5): the three families ship as unmodified upstream
// woff2 files (hashes pinned), are declared with local relative URLs only, carry their OFL
// licence in the shipped app (public/licenses) and are recorded in THIRD_PARTY_NOTICES.md.
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { listFiles, readText, repoRoot } from "./read";

/** sha256 of the upstream release files (IBM/plex @ibm/plex-sans@1.1.0, JetBrains/JetBrainsMono
 *  v2.304, adobe-fonts/source-serif 4.005R), copied without modification. */
const FONTS: Record<string, string> = {
  "ibm-plex-sans/IBMPlexSans-Regular.woff2":
    "ba711a3085ff9f27440b6b9c4550cfc47c97bf36591d5da958b975bb3add8c1a",
  "ibm-plex-sans/IBMPlexSans-Medium.woff2":
    "5660f8a658f8bb50dbc005232f885eadffd2bc1c235c4f6fbb63469d1f9cde6d",
  "ibm-plex-sans/IBMPlexSans-SemiBold.woff2":
    "f78048030eab62e860efa39a0df79e2e5581bf122eb95b9bc42c0b8a4988d205",
  "jetbrains-mono/JetBrainsMono-Regular.woff2":
    "a9cb1cd82332b23a47e3a1239d25d13c86d16c4220695e34b243effa999f45f2",
  "jetbrains-mono/JetBrainsMono-Medium.woff2":
    "086c48dfbea9ddaff1320f7e09399b8e2924e88ce67453721255db3bdbb5a353",
  "jetbrains-mono/JetBrainsMono-Bold.woff2":
    "c503cc5ec5f8b2c7666b7ecda1adf44bd45f2e6579b2eba0fc292150416588a2",
  "jetbrains-mono/JetBrainsMono-Italic.woff2":
    "cb6a1b246318ed3885d7dffa14a2609297fe80e9b8e500bea33b52fa312a36a4",
  "jetbrains-mono/JetBrainsMono-BoldItalic.woff2":
    "3a013466c0eee979fb9d42c2d7a8887cd3645dc8b897cfc5b71781cf982efc5a",
  "source-serif-4/SourceSerif4Variable-Roman.ttf.woff2":
    "940a76eda1388de39d38c8e7a79bf6ea058a387faee0a9f33c8d25c6ba05e1be",
};

const sha256 = (rel: string) =>
  createHash("sha256")
    .update(readFileSync(path.join(repoRoot, rel)))
    .digest("hex");

describe("bundled fonts", () => {
  it("are exactly the pinned upstream files, and nothing else", () => {
    const shipped = listFiles("src/styles/fonts").map((f) => f.replace("src/styles/fonts/", ""));
    expect(shipped).toEqual(Object.keys(FONTS).sort());
    for (const [file, hash] of Object.entries(FONTS)) {
      expect(sha256(`src/styles/fonts/${file}`), file).toBe(hash);
    }
  });

  it("are declared with local relative URLs that exist, and loaded by the entry stylesheet", () => {
    const css = readText("src/styles/fonts.css");
    const urls = [...css.matchAll(/url\("([^"]+)"\)/g)].map((m) => m[1]);
    expect(urls.map((u) => u?.replace("./fonts/", "")).sort()).toEqual(Object.keys(FONTS).sort());
    expect(readText("src/styles/index.css")).toMatch(/@import "\.\/fonts\.css";/);
  });

  it("names the families the tokens ask for, with tabular figures available", () => {
    const css = readText("src/styles/fonts.css");
    for (const family of ["IBM Plex Sans", "JetBrains Mono", "Source Serif 4"]) {
      expect(css).toContain(`font-family: "${family}"`);
      expect(readText("src/styles/tokens.css")).toContain(`"${family}"`);
    }
  });

  it("no stylesheet loads anything from another origin", () => {
    for (const f of listFiles("src").filter((x) => x.endsWith(".css"))) {
      expect(readText(f), f).not.toMatch(/url\(\s*["']?(https?:|\/\/)|@import\s+url\(/i);
    }
  });
});

describe("font licences", () => {
  const LICENCES: [string, RegExp][] = [
    ["public/licenses/IBM-Plex-Sans-OFL.txt", /Reserved Font Name "Plex"/],
    ["public/licenses/JetBrains-Mono-OFL.txt", /JetBrains Mono Project Authors/],
    ["public/licenses/Source-Serif-4-OFL.md", /Reserved Font Name ‘Source’/],
  ];

  it.each(LICENCES)("%s ships with the app and is the OFL 1.1", (file, owner) => {
    const text = readText(file);
    expect(text).toMatch(owner);
    expect(text).toMatch(/SIL Open Font License, Version 1\.1/);
  });

  it("THIRD_PARTY_NOTICES.md records each family, version and licence", () => {
    const notices = readText("THIRD_PARTY_NOTICES.md");
    for (const line of ["IBM Plex Sans", "1.1.0", "JetBrains Mono", "2.304", "Source Serif 4"]) {
      expect(notices).toContain(line);
    }
    expect(notices).toContain("4.005");
    expect(notices).toMatch(/SIL Open Font License 1\.1/);
    expect(notices).toMatch(/Tailwind CSS.*4\.3\.5.*MIT/);
  });
});
