import { act, cleanup, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { installWaapi } from "../../motion/waapi.fake";
import { DURATION } from "../../motion/tokens";
import { RevealWipe } from "./RevealWipe";

let waapi: ReturnType<typeof installWaapi>;
beforeEach(() => {
  waapi = installWaapi();
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
});
afterEach(() => {
  cleanup();
  waapi.restore();
  vi.useRealTimers();
  delete document.documentElement.dataset.motion;
});

describe("reveal hatch wipe (C10.4d, storyboard 3)", () => {
  it("slides the hatched cover off on transform and opacity, then removes it", async () => {
    render(<RevealWipe />);
    expect(document.querySelector(".reveal-wipe")?.textContent).toBe("[REDACTED]");
    expect(waapi.all).toHaveLength(1);
    const [wipe] = waapi.all;
    expect(wipe?.options.duration).toBe(DURATION.wipe);
    expect(wipe?.frames.at(-1)?.transform).toBe("translateX(100%)");
    for (const f of wipe?.frames ?? [])
      for (const k of Object.keys(f)) expect(["transform", "opacity"]).toContain(k);
    await act(async () => {
      vi.advanceTimersByTime(DURATION.wipe);
      await Promise.resolve();
    });
    expect(document.querySelector(".reveal-wipe")).toBeNull();
  });

  it("reduced motion: the cover fades in 120 ms, nothing moves", () => {
    document.documentElement.dataset.motion = "reduce";
    render(<RevealWipe />);
    const [fade] = waapi.all;
    expect(fade?.options.duration).toBe(120);
    expect(fade?.frames.every((f) => f.transform === undefined)).toBe(true);
  });
});
