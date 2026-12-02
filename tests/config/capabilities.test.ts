// Configuration tests for src-tauri/capabilities: the files and their permissions equal an
// explicit allow-list (THREAT_MODEL T14). The only grant is the app's save_export command
// (ADR-0002, C7.4); no plugin permission (dialog:*, fs:*) reaches the webview.
import { describe, expect, it } from "vitest";
import { listDir, readJson, readText } from "./read";

const ALLOWED: Record<string, object> = {
  "main.json": {
    identifier: "main",
    description:
      "Main window: only the save_export command (ADR-0002); no dialog or file-system plugin command is granted to the webview.",
    windows: ["main"],
    permissions: ["allow-save-export"],
  },
};

describe("app commands", () => {
  it("are restricted to save_export by the app manifest (AppManifest::commands)", () => {
    const build = readText("src-tauri/build.rs");
    expect(build).toContain('AppManifest::new().commands(&["save_export"])');
    expect(readText("src-tauri/src/lib.rs")).toContain("generate_handler![save_export]");
  });
});

describe("capabilities", () => {
  it("contains exactly the allow-listed files", () => {
    expect(listDir("src-tauri/capabilities")).toEqual(Object.keys(ALLOWED).sort());
  });

  for (const [file, expected] of Object.entries(ALLOWED)) {
    it(`${file} grants exactly the allow-listed permissions to local windows only`, () => {
      const cap = { ...(readJson(`src-tauri/capabilities/${file}`) as Record<string, unknown>) };
      delete cap["$schema"];
      expect(cap).toEqual(expected);
      expect(cap).not.toHaveProperty("remote");
    });
  }
});
