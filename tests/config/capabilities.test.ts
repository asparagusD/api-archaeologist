// Configuration tests for src-tauri/capabilities: the files and their permissions equal an
// explicit allow-list (THREAT_MODEL T14). Export permissions arrive in C7.4 and must be added
// here deliberately.
import { describe, expect, it } from "vitest";
import { listDir, readJson } from "./read";

const ALLOWED: Record<string, object> = {
  "main.json": {
    identifier: "main",
    description: "Main window: no IPC permissions are needed yet; export arrives in C7.4.",
    windows: ["main"],
    permissions: [],
  },
};

describe("capabilities", () => {
  it("contains exactly the allow-listed files", () => {
    expect(listDir("src-tauri/capabilities")).toEqual(Object.keys(ALLOWED).sort());
  });

  for (const [file, expected] of Object.entries(ALLOWED)) {
    it(`${file} grants exactly the allow-listed permissions to local windows only`, () => {
      const { $schema: _schema, ...cap } = readJson(`src-tauri/capabilities/${file}`) as Record<
        string,
        unknown
      >;
      expect(cap).toEqual(expected);
      expect(cap).not.toHaveProperty("remote");
    });
  }
});
