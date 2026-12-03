// Configuration tests for src-tauri/capabilities: the files and their permissions equal an
// explicit allow-list (THREAT_MODEL T14). Grants: the app's save_export command (ADR-0002,
// C7.4), and the six core:window calls and two core:event permissions the custom title bar
// needs (ADR-0030); no plugin permission (dialog:*, fs:*) and no core default set reaches the
// webview.
import { describe, expect, it } from "vitest";
import { listDir, listFiles, readJson, readText } from "./read";

const ALLOWED: Record<string, object> = {
  "main.json": {
    identifier: "main",
    description:
      "Main window: the save_export command (ADR-0002) and the custom title bar's window calls (ADR-0030): drag, minimize, maximize/restore, close, frame and maximized state, resize and focus events. No dialog or file-system plugin command reaches the webview.",
    windows: ["main"],
    permissions: [
      "allow-save-export",
      "core:window:allow-start-dragging",
      "core:window:allow-minimize",
      "core:window:allow-toggle-maximize",
      "core:window:allow-close",
      "core:window:allow-is-decorated",
      "core:window:allow-is-maximized",
      "core:event:allow-listen",
      "core:event:allow-unlisten",
    ],
  },
};

describe("events (ADR-0030)", () => {
  // core:event:allow-listen is not scoped to named events: the webview may listen to any event.
  // It only receives the window's own resize and focus events while Rust emits nothing.
  it("the Rust side emits no event the webview could listen to", () => {
    for (const f of listFiles("src-tauri/src").filter((f) => f.endsWith(".rs"))) {
      expect(readText(f), f).not.toMatch(/\.emit(_to|_filter)?\s*\(|Emitter/);
    }
  });
});

describe("app commands", () => {
  it("are restricted to save_export by the app manifest (AppManifest::commands)", () => {
    const build = readText("src-tauri/build.rs");
    expect(build).toContain('AppManifest::new().commands(&["save_export"])');
    expect(readText("src-tauri/src/lib.rs")).toContain("generate_handler![save_export]");
  });
});

describe("capabilities", () => {
  it("never grants a whole default set or a window call the title bar does not make", () => {
    const perms = (ALLOWED["main.json"] as { permissions: string[] }).permissions;
    expect(perms.filter((p) => p.endsWith(":default"))).toEqual([]);
    expect(perms.filter((p) => p.startsWith("core:window:")).sort()).toEqual(
      [
        "allow-close",
        "allow-is-decorated",
        "allow-is-maximized",
        "allow-minimize",
        "allow-start-dragging",
        "allow-toggle-maximize",
      ].map((p) => `core:window:${p}`),
    );
  });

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
