// Theme preference (C8.2b, ADR-0026): system, light or dark, stored in localStorage inside
// try/catch; public/theme-init.js applies an explicit choice before first paint.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { applyTheme, readTheme, THEME_KEY } from "./theme";

const root = document.documentElement;

beforeEach(() => {
  localStorage.clear();
  root.removeAttribute("data-theme");
});
afterEach(() => vi.restoreAllMocks());

describe("theme preference", () => {
  it("defaults to system and sets no attribute", () => {
    expect(readTheme()).toBe("system");
    applyTheme("system");
    expect(root.hasAttribute("data-theme")).toBe(false);
  });

  it("stores and applies light and dark, and system clears both", () => {
    applyTheme("dark");
    expect(root.getAttribute("data-theme")).toBe("dark");
    expect(readTheme()).toBe("dark");
    applyTheme("light");
    expect(root.getAttribute("data-theme")).toBe("light");
    applyTheme("system");
    expect(root.hasAttribute("data-theme")).toBe(false);
    expect(localStorage.getItem(THEME_KEY)).toBeNull();
  });

  it("ignores a stored value that is not light or dark", () => {
    localStorage.setItem(THEME_KEY, "<b>sepia</b>");
    expect(readTheme()).toBe("system");
  });

  it("keeps working when storage throws (private mode, blocked storage)", () => {
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new Error("blocked");
    });
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("blocked");
    });
    expect(readTheme()).toBe("system");
    expect(() => applyTheme("dark")).not.toThrow();
    expect(root.getAttribute("data-theme")).toBe("dark");
  });
});

describe("public/theme-init.js (runs before first paint)", () => {
  const run = async () => {
    vi.resetModules();
    await import("../../public/theme-init.js");
  };

  it("applies a stored dark or light choice", async () => {
    localStorage.setItem(THEME_KEY, "dark");
    await run();
    expect(root.getAttribute("data-theme")).toBe("dark");
  });

  it("leaves system (no attribute) for anything else, or when storage throws", async () => {
    localStorage.setItem(THEME_KEY, "solarized");
    await run();
    expect(root.hasAttribute("data-theme")).toBe(false);
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new Error("blocked");
    });
    await run();
    expect(root.hasAttribute("data-theme")).toBe(false);
  });
});
