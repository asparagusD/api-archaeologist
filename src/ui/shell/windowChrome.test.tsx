// Custom frame (C8.5b, ADR-0030): window buttons only when the host has no native decorations,
// each named for screen readers; the empty bar drags and a double-click maximizes; controls in
// the bar never start a drag. Toasts hold while the desktop window is unfocused.
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { useEffect, useRef } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { HostWindow } from "../../platform/port";
import { TOAST_MS } from "../../motion/timing";
import { Toaster, useToast, type FocusSignal } from "../primitives/Overlays";
import { TitleBar } from "./TitleBar";
import { useWindowChrome } from "./WindowChrome";

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

function fakeWindow(frame: "native" | "custom") {
  let resized: () => void = () => undefined;
  let maximized = false;
  const win: HostWindow = {
    frame: () => Promise.resolve(frame),
    minimize: vi.fn(() => Promise.resolve()),
    toggleMaximize: vi.fn(() => Promise.resolve()),
    close: vi.fn(() => Promise.resolve()),
    startDragging: vi.fn(() => Promise.resolve()),
    isMaximized: () => Promise.resolve(maximized),
    onResized: (h) => {
      resized = h;
      return () => undefined;
    },
    onFocusChanged: () => () => undefined,
  };
  return { win, maximize: () => ((maximized = true), resized()) };
}

function Bar({ win }: { win: HostWindow | null }) {
  const chrome = useWindowChrome(win);
  return (
    <TitleBar
      captureName={null}
      entries={null}
      onImport={() => undefined}
      theme="system"
      onTheme={() => undefined}
      keyOpen={false}
      onKeyOpenChange={() => undefined}
      windowButtons={chrome.buttons}
      onBarMouseDown={chrome.onBarMouseDown}
    />
  );
}

describe("window chrome", () => {
  it("draws named window buttons for a custom frame and calls the port", async () => {
    const { win, maximize } = fakeWindow("custom");
    render(<Bar win={win} />);
    fireEvent.click(await screen.findByRole("button", { name: "Minimize" }));
    fireEvent.click(screen.getByRole("button", { name: "Maximize" }));
    fireEvent.click(screen.getByRole("button", { name: "Close" }));
    expect(win.minimize).toHaveBeenCalledOnce();
    expect(win.toggleMaximize).toHaveBeenCalledOnce();
    expect(win.close).toHaveBeenCalledOnce();
    act(maximize);
    expect(await screen.findByRole("button", { name: "Restore" })).toBeDefined();
  });

  it("drags from the empty bar, maximizes on double-click, never from a control", async () => {
    const { win } = fakeWindow("custom");
    render(<Bar win={win} />);
    await screen.findByRole("button", { name: "Close" });
    const bar = screen.getByRole("banner");
    fireEvent.mouseDown(bar, { button: 0, detail: 1 });
    expect(win.startDragging).toHaveBeenCalledOnce();
    fireEvent.mouseDown(bar, { button: 0, detail: 2 });
    expect(win.toggleMaximize).toHaveBeenCalledOnce();
    fireEvent.mouseDown(screen.getByRole("button", { name: /^Import/ }), { button: 0, detail: 1 });
    fireEvent.mouseDown(bar, { button: 2, detail: 1 });
    expect(win.startDragging).toHaveBeenCalledOnce();
    // The capture name is a heading the app may focus (tabindex -1): it still drags.
    fireEvent.mouseDown(screen.getByRole("heading", { level: 1 }), { button: 0, detail: 1 });
    expect(win.startDragging).toHaveBeenCalledTimes(2);
  });

  it("draws no buttons under a native frame or in the browser", async () => {
    render(<Bar win={fakeWindow("native").win} />);
    await act(() => Promise.resolve());
    expect(screen.queryByRole("button", { name: "Close" })).toBeNull();
    cleanup();
    render(<Bar win={null} />);
    expect(screen.queryByRole("button", { name: "Minimize" })).toBeNull();
  });
});

describe("toasts while the window is unfocused", () => {
  it("hold until the window has focus again, then run their full time", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    let setFocus: (f: boolean) => void = () => undefined;
    const signal: FocusSignal = (h) => {
      setFocus = h;
      return () => undefined;
    };
    function Add() {
      const { add } = useToast();
      const once = useRef(false);
      useEffect(() => {
        if (once.current) return;
        once.current = true;
        add({ title: "Saved 3 files" });
      }, [add]);
      return null;
    }
    render(
      <Toaster windowFocus={signal}>
        <Add />
      </Toaster>,
    );
    expect(await screen.findByText("Saved 3 files")).toBeTruthy();
    act(() => setFocus(false));
    await act(async () => {
      await vi.advanceTimersByTimeAsync(TOAST_MS * 3);
    });
    expect(screen.queryByText("Saved 3 files")).not.toBeNull();
    act(() => setFocus(true));
    await act(async () => {
      await vi.advanceTimersByTimeAsync(TOAST_MS + 1000);
    });
    await waitFor(() => expect(screen.queryByText("Saved 3 files")).toBeNull());
  });
});
