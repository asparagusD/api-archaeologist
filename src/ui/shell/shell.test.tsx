// Window shell (C8.5): the sidebar edge is a keyboard-operable separator clamped to 280–480 px,
// the Key strip hides with its toggle while the status line stays, and the title bar names the
// capture as the page heading, disables Export when there is nothing to export, cycles the
// theme and opens the Key popover from its button (aria-expanded).
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { clampSidebar, Shell, SIDEBAR_MAX, SIDEBAR_MIN } from "./Shell";
import { TitleBar, type TitleBarProps } from "./TitleBar";

afterEach(cleanup);

describe("Shell", () => {
  it("clamps the sidebar to the handoff limits", () => {
    expect(clampSidebar(100)).toBe(SIDEBAR_MIN);
    expect(clampSidebar(333.4)).toBe(333);
    expect(clampSidebar(900)).toBe(SIDEBAR_MAX);
  });

  it("resizes the sidebar from the keyboard", () => {
    render(
      <Shell titleBar={<header />} sidebar={<p>list</p>} keyShown>
        detail
      </Shell>,
    );
    const edge = screen.getByRole("separator", { name: "Resize the sidebar" });
    fireEvent.keyDown(edge, { key: "End" });
    expect(edge.getAttribute("aria-valuenow")).toBe(String(SIDEBAR_MAX));
    fireEvent.keyDown(edge, { key: "ArrowLeft" });
    expect(edge.getAttribute("aria-valuenow")).toBe(String(SIDEBAR_MAX - 16));
    fireEvent.keyDown(edge, { key: "Home" });
    expect(edge.getAttribute("aria-valuenow")).toBe(String(SIDEBAR_MIN));
    expect(screen.getByRole("navigation", { name: "Endpoints" }).textContent).toBe("list");
  });

  it("has no sidebar or edge when there is nothing to list", () => {
    render(
      <Shell titleBar={<header />} keyShown>
        detail
      </Shell>,
    );
    expect(screen.queryByRole("separator")).toBeNull();
    expect(screen.getByRole("main").textContent).toBe("detail");
  });

  it("hides the Key but keeps the status line", () => {
    const { rerender } = render(
      <Shell titleBar={<header />} keyShown status="Opened">
        detail
      </Shell>,
    );
    expect(screen.getByRole("heading", { name: "Key" })).toBeDefined();
    // The Key's pie is a drawing: no invented count, visible or announced.
    expect(screen.getByRole("contentinfo").textContent).not.toMatch(/\d+\/\d+/);
    expect(screen.queryByRole("img", { name: /present in/ })).toBeNull();
    rerender(
      <Shell titleBar={<header />} keyShown={false} status="Opened">
        detail
      </Shell>,
    );
    expect(screen.queryByRole("heading", { name: "Key" })).toBeNull();
    expect(screen.getByRole("status").textContent).toBe("Opened");
  });
});

describe("TitleBar", () => {
  const props = (over: Partial<TitleBarProps> = {}): TitleBarProps => ({
    captureName: null,
    entries: null,
    onImport: vi.fn(),
    theme: "system",
    onTheme: vi.fn(),
    keyOpen: false,
    onKeyOpenChange: vi.fn(),
    ...over,
  });

  it("is headed by the app name before a capture, with Export disabled", () => {
    render(<TitleBar {...props()} />);
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("API Archaeologist");
    expect(screen.getByText("No capture open")).toBeDefined();
    expect(screen.getByRole("button", { name: /^Export/ }).hasAttribute("disabled")).toBe(true);
  });

  it("is headed by the capture name, with the entry count", () => {
    const onExport = vi.fn();
    render(<TitleBar {...props({ captureName: "session.har", entries: 6431, onExport })} />);
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("session.har");
    expect(screen.getByText("6,431 entries")).toBeDefined();
    fireEvent.click(screen.getByRole("button", { name: /^Export/ }));
    expect(onExport).toHaveBeenCalledOnce();
  });

  it("cycles the theme and opens the Key popover from its button (S05a)", () => {
    const p = props({ theme: "dark" });
    render(<TitleBar {...p} />);
    fireEvent.click(screen.getByRole("button", { name: "Theme: dark. Switch to system" }));
    expect(p.onTheme).toHaveBeenCalledWith("system");
    const key = screen.getByRole("button", { name: /^Key/ });
    expect(key.getAttribute("aria-expanded")).toBe("false");
    fireEvent.click(key);
    expect(p.onKeyOpenChange).toHaveBeenCalledWith(true);
  });

  it("offers the diagnostics count as a button beside the entry count (SPEC §6.2)", () => {
    const onOpen = vi.fn();
    render(
      <TitleBar
        {...props({
          captureName: "s.har",
          entries: 12,
          diagnostics: { label: "3 skipped", onOpen },
        })}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: "3 skipped" }));
    expect(onOpen).toHaveBeenCalledOnce();
  });
});
