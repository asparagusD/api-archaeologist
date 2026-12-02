// Motion helpers (C8.4): keyboard input never animates, reduced motion swaps travel for a
// crossfade or nothing, a new animation interrupts the old one from its current value,
// presence keeps an element until its exit ends, FLIP translates only, and the skip rule.
import { act, cleanup, render, renderHook } from "@testing-library/react";
import { useRef } from "react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { installWaapi, type FakeAnimation } from "./waapi.fake";
import { flip, flipRows } from "./flip";
import { play } from "./play";
import { usePresence } from "./presence";
import { previewReducedMotion, useReducedMotion } from "./reducedMotion";
import { skippable } from "./skip";
import { lastInput, trackInput } from "./input";
import { DURATION, EASE } from "./tokens";

let waapi: ReturnType<typeof installWaapi>;
beforeEach(() => {
  waapi = installWaapi();
});
afterEach(() => {
  cleanup();
  waapi.restore();
  previewReducedMotion(false);
});

const box = () => document.body.appendChild(document.createElement("div"));
const at = (el: HTMLElement, left: number, top: number) => {
  el.getBoundingClientRect = () => ({ left, top }) as DOMRect;
};
const RISE = [
  { opacity: 0, transform: "translateY(4px)" },
  { opacity: 1, transform: "none" },
];

describe("play", () => {
  it("uses the named tokens", () => {
    const a = play(box(), RISE, { duration: "enter", easing: "out" }) as unknown as FakeAnimation;
    expect(a.options).toMatchObject({ duration: DURATION.enter, easing: EASE.out });
    expect(a.frames).toEqual(RISE);
  });

  it("never animates for keyboard input", () => {
    expect(play(box(), RISE, { duration: "enter", easing: "out", input: "keyboard" })).toBeNull();
    expect(waapi.all).toHaveLength(0);
  });

  it("under reduced motion fades opacity only, in 120 ms, or plays nothing", () => {
    previewReducedMotion(true);
    const a = play(box(), RISE, { duration: "lift", easing: "inOut" }) as unknown as FakeAnimation;
    expect(a.frames).toEqual([{ opacity: 0 }, { opacity: 1 }]);
    expect(a.options.duration).toBe(DURATION.crossfade);
    const travel = [{ transform: "translateX(8px)" }, { transform: "none" }];
    expect(play(box(), travel, { duration: "travel", easing: "inOut" })).toBeNull();
    expect(play(box(), RISE, { duration: "enter", easing: "out", reduced: "none" })).toBeNull();
  });

  it("keeps a timer that shows time (the hold ring) under reduced motion", () => {
    previewReducedMotion(true);
    const ring = [{ transform: "rotate(0deg)" }, { transform: "rotate(180deg)" }];
    const a = play(box(), ring, { duration: "hold", easing: "time" }) as unknown as FakeAnimation;
    expect(a.options).toMatchObject({ duration: DURATION.hold, easing: "linear" });
  });

  it("interrupts the running animation and starts from its current value", async () => {
    const el = box();
    const first = play(el, RISE, { duration: "enter", easing: "out" }) as unknown as FakeAnimation;
    el.style.opacity = "0.4";
    el.style.transform = "translateY(2px)";
    const exit = [...RISE].reverse();
    const second = play(el, exit, { duration: "exit", easing: "out" }) as unknown as FakeAnimation;
    expect(first.playState).toBe("idle");
    await expect(first.finished).rejects.toThrow("cancelled");
    expect(second.frames[0]).toEqual({ opacity: 0.4, transform: "translateY(2px)" });
  });
});

describe("usePresence", () => {
  function Panel({ open }: { open: boolean }) {
    const ref = useRef<HTMLDivElement>(null);
    return usePresence(open, ref) ? <div ref={ref}>panel</div> : null;
  }

  it("keeps the element until its exit ends; reopening mid-exit keeps it", async () => {
    const { rerender, queryByText } = render(<Panel open />);
    expect(waapi.all).toHaveLength(0); // nothing on first render
    rerender(<Panel open={false} />);
    expect(queryByText("panel")).not.toBeNull();
    const exit = waapi.all[0];
    rerender(<Panel open />);
    await act(async () => {
      await exit?.finished.catch(() => undefined);
    });
    expect(queryByText("panel")).not.toBeNull();
    rerender(<Panel open={false} />);
    await act(async () => {
      waapi.all.at(-1)?.finish();
      await Promise.resolve();
    });
    expect(queryByText("panel")).toBeNull();
  });
});

describe("flip", () => {
  it("translates from the old place, pointer only, and crossfades under reduced motion", () => {
    const el = box();
    at(el, 10, 100);
    const a = flip(el, { left: 30, top: 40 }) as unknown as FakeAnimation;
    expect(a.frames).toEqual([{ transform: "translate(20px, -60px)" }, { transform: "none" }]);
    expect(a.options.duration).toBe(DURATION.travel);
    expect(flip(el, { left: 30, top: 40 }, "keyboard")).toBeNull();
    previewReducedMotion(true);
    const r = flip(el, { left: 30, top: 40 }) as unknown as FakeAnimation;
    expect(r.frames).toEqual([{ opacity: 0 }, { opacity: 1 }]);
  });

  it("reorders instantly when more than 40 rows move", () => {
    const rows = new Map(
      Array.from({ length: 41 }, (_, i) => {
        const el = box();
        at(el, 0, i * 30);
        return [el, { left: 0, top: (i + 1) * 30 }] as const;
      }),
    );
    expect(flipRows(rows)).toEqual([]);
    expect(waapi.all).toHaveLength(0);
  });
});

describe("skippable", () => {
  it("finishes a sequence over 400 ms on any key, and leaves shorter ones alone", () => {
    const short = play(box(), RISE, { duration: "enter", easing: "out" }) as Animation;
    const long = play(box(), RISE, { duration: "lift", easing: "inOut", delay: 400 }) as Animation;
    skippable([short]);
    window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
    expect(short.playState).toBe("running");
    skippable([long]);
    window.dispatchEvent(new KeyboardEvent("keydown", { key: "a" }));
    expect(long.playState).toBe("finished");
  });
});

describe("useReducedMotion", () => {
  it("follows the preview toggle", async () => {
    const { result } = renderHook(() => useReducedMotion());
    expect(result.current).toBe(false);
    act(() => previewReducedMotion(true));
    await act(() => Promise.resolve()); // MutationObserver delivers in a microtask
    expect(result.current).toBe(true);
  });
});

describe("input gate (C10.4a)", () => {
  it("marks the root with the latest input kind, writing only on a change", () => {
    const root = document.createElement("div");
    const stop = trackInput(window, root);
    let writes = 0;
    const observer = new MutationObserver((m) => (writes += m.length));
    observer.observe(root, { attributeFilter: ["data-input"] });
    expect(lastInput(root)).toBeUndefined();
    window.dispatchEvent(new Event("pointerdown"));
    window.dispatchEvent(new Event("pointerdown"));
    expect(lastInput(root)).toBe("pointer");
    window.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowDown" }));
    window.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowDown" }));
    expect(lastInput(root)).toBe("keyboard");
    return Promise.resolve().then(() => {
      expect(writes).toBe(2);
      observer.disconnect();
      stop();
      window.dispatchEvent(new Event("pointerdown"));
      expect(lastInput(root)).toBe("keyboard");
    });
  });
});
