// The empty-state demo (C10.5a, ADR-0036): under reduced motion only its still is in the DOM and
// the live code never mounts; the live loop is unmounted while the window is hidden; Pause holds
// the frame and Play continues it.
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { previewReducedMotion } from "../../../motion/reducedMotion";
import { EmptyScreen } from "../EmptyScreen";
import { DEMO_POSTER, DEMO_STEPS, runDemoLoop } from "./timeline";

const LIMITS = { fileRefuseBytes: 500_000_000, supportedFileBytes: 100_000_000 };

function setHidden(hidden: boolean) {
  Object.defineProperty(document, "visibilityState", {
    configurable: true,
    get: () => (hidden ? "hidden" : "visible"),
  });
  act(() => {
    document.dispatchEvent(new Event("visibilitychange"));
  });
}

const scenes = () => document.querySelectorAll(".demo-scene");

afterEach(() => {
  cleanup();
  previewReducedMotion(false);
  setHidden(false);
});

describe("empty-state demo", () => {
  it("renders only its still under reduced motion, with no Pause button", async () => {
    previewReducedMotion(true);
    render(<EmptyScreen limits={LIMITS} failure={null} onChoose={() => {}} />);
    // Give a lazy chunk every chance to arrive: it must not.
    await act(() => new Promise((r) => setTimeout(r, 20)));
    expect(scenes()).toHaveLength(1);
    expect(document.querySelector('[data-demo="still"]')).not.toBeNull();
    expect(document.querySelector('[data-demo="live"]')).toBeNull();
    expect(screen.queryByRole("button", { name: /demo/ })).toBeNull();
  });

  it("never arms transitions in the still, so nothing glides into place", async () => {
    vi.stubGlobal("requestAnimationFrame", (cb: FrameRequestCallback) => setTimeout(cb, 0));
    vi.stubGlobal("cancelAnimationFrame", (id: number) => clearTimeout(id));
    try {
      previewReducedMotion(true);
      render(<EmptyScreen limits={LIMITS} failure={null} onChoose={() => {}} />);
      await act(() => new Promise((r) => setTimeout(r, 20)));
      const still = document.querySelector('[data-demo="still"]');
      expect(still?.hasAttribute("data-placed")).toBe(true);
      expect(still?.hasAttribute("data-ready")).toBe(false);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("runs live while visible and stops, leaving the still, when the window is hidden", async () => {
    render(<EmptyScreen limits={LIMITS} failure={null} onChoose={() => {}} />);
    await vi.waitFor(() => expect(document.querySelector('[data-demo="live"]')).not.toBeNull());
    setHidden(true);
    expect(document.querySelector('[data-demo="live"]')).toBeNull();
    expect(document.querySelector('[data-demo="still"]')).not.toBeNull();
    expect(scenes()).toHaveLength(1);
    setHidden(false);
    await vi.waitFor(() => expect(document.querySelector('[data-demo="live"]')).not.toBeNull());
  });

  it("names its Pause button by what it does next", async () => {
    render(<EmptyScreen limits={LIMITS} failure={null} onChoose={() => {}} />);
    fireEvent.click(screen.getByRole("button", { name: "Pause demo" }));
    expect(screen.getByRole("button", { name: "Play demo" })).not.toBeNull();
    await vi.waitFor(() => expect(document.querySelector('[data-demo="live"]')).not.toBeNull());
  });
});

describe("demo loop", () => {
  it("holds the frame while paused and resumes with what was left of the hold", () => {
    vi.useFakeTimers();
    try {
      let t = 0;
      const shown: number[] = [];
      const loop = runDemoLoop(
        [100, 100, 100],
        (i) => shown.push(i),
        () => t,
      );
      const advance = (ms: number) => {
        t += ms;
        vi.advanceTimersByTime(ms);
      };
      advance(60);
      loop.pause();
      advance(1000);
      expect(shown).toEqual([0]);
      loop.resume();
      advance(39);
      expect(shown).toEqual([0]);
      advance(1);
      expect(shown).toEqual([0, 1]);
      advance(200);
      expect(shown).toEqual([0, 1, 2, 0]);
      loop.stop();
      advance(1000);
      expect(shown).toEqual([0, 1, 2, 0]);
    } finally {
      vi.useRealTimers();
    }
  });

  it("loops in about ten seconds and poses its still on the open menu", () => {
    const total = DEMO_STEPS.reduce((n, s) => n + s.hold, 0);
    expect(total).toBeGreaterThan(9000);
    expect(total).toBeLessThan(13000);
    expect(DEMO_POSTER).toMatchObject({ menu: true, hover: "item", cursor: "item" });
  });
});
