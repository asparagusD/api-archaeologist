import { describe, expect, it } from "vitest";
import { selectPlatform } from "./index";

describe("selectPlatform", () => {
  it("uses the browser adapter outside Tauri", () => {
    expect(selectPlatform().isDesktop).toBe(false);
  });

  it("uses the Tauri adapter inside Tauri", () => {
    expect(selectPlatform(() => true).isDesktop).toBe(true);
  });

  it("declares saving but does not implement it yet", async () => {
    for (const p of [selectPlatform(), selectPlatform(() => true)]) {
      expect(await p.saveTextFiles([])).toEqual({ kind: "not-implemented" });
    }
  });
});
