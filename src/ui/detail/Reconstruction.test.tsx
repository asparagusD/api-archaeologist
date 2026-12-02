import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { emptyDetail, findNumber, safeText } from "../../../tests/support/viewModels.ts";
import type { EndpointDetail, EndpointRow } from "../../engine/view/types";
import { installWaapi } from "../../motion/waapi.fake";
import { OverviewTab } from "./OverviewTab";
import { RECON_TOTAL_MS, reconstructionOf } from "./reconstructionPlan";

const row: EndpointRow = {
  id: "p",
  method: safeText("GET"),
  template: safeText("/products/{id}"),
  origin: safeText("https://api.example.test"),
  requestCount: 3,
  statuses: [200],
  normalized: true,
  templateLevel: "Inferred from multiple samples",
  trafficClass: "api",
  hidden: false,
  searchText: [],
  searchTruncated: false,
  dynamicSegments: [],
};

const find = findNumber;

/** Three observed paths (find numbers 4, 5 and 3) grouped as /products/{id}. */
function detail(over: Partial<EndpointDetail> = {}): EndpointDetail {
  const base = emptyDetail(row);
  return {
    ...base,
    templateClaim: {
      ...base.templateClaim,
      level: "Inferred from multiple samples",
      kind: "inferred",
      support: 3,
      outOf: 3,
    },
    segments: [
      { kind: "literal", text: safeText("products") },
      { kind: "param", name: safeText("id"), rules: ["N2"], distinct: 3 },
    ],
    originalPaths: [
      { path: safeText("/products/100"), count: 1, entryIds: [find(4)] },
      { path: safeText("/products/200"), count: 1, entryIds: [find(5)] },
      { path: safeText("/products/987654"), count: 1, entryIds: [find(3)] },
    ],
    originalPathCount: 3,
    ...over,
  };
}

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

const stacked = () => [...document.querySelectorAll(".recon-path")].map((e) => e.textContent);
const overview = (d: EndpointDetail, played: Set<string>, key = "1:p") =>
  render(<OverviewTab detail={d} largest={10} played={played} playKey={key} />);
const end = () =>
  act(async () => {
    vi.advanceTimersByTime(RECON_TOTAL_MS);
    await Promise.resolve();
  });

describe("reconstruction (C10.3, storyboard 2)", () => {
  it("stacks the real paths, lowest find number first, and plays once per endpoint", async () => {
    const played = new Set<string>();
    const first = overview(detail(), played);
    expect(stacked()).toEqual(["/products/987654", "/products/100", "/products/200"]);
    expect(waapi.all.length).toBeGreaterThan(0);
    // The end state is the template with its parameter in the frame of the claim's level.
    const frame = document.querySelector(".recon-template [data-level]");
    expect(frame?.getAttribute("data-level")).toBe("Inferred from multiple samples");
    expect(frame?.textContent).toBe("{id}");
    await end();
    expect(stacked()).toEqual([]);
    expect(played.has("1:p")).toBe(true);
    first.unmount();
    const before = waapi.all.length;
    overview(detail(), played);
    expect(stacked()).toEqual([]);
    expect(waapi.all.length).toBe(before);
    expect(screen.getByText(/From 3 original paths/)).toBeDefined();
  });

  it("animates transform and opacity only, never a layout property", () => {
    overview(detail(), new Set());
    expect(waapi.all.length).toBeGreaterThan(0);
    for (const a of waapi.all) {
      for (const frame of a.frames) {
        for (const prop of Object.keys(frame)) expect(["transform", "opacity"]).toContain(prop);
      }
    }
    const end = Math.max(...waapi.all.map((a) => a.effect.getComputedTiming().endTime));
    expect(end).toBe(RECON_TOTAL_MS);
    expect(RECON_TOTAL_MS).toBeLessThanOrEqual(700);
  });

  it("does not play for a template without a parameter or with one alignable path", () => {
    const literal = detail({
      segments: [{ kind: "literal", text: safeText("products") }],
      originalPaths: [{ path: safeText("/products"), count: 3, entryIds: [find(1)] }],
      originalPathCount: 1,
    });
    expect(reconstructionOf(literal)).toBeNull();
    overview(literal, new Set());
    expect(document.querySelector(".recon")).toBeNull();
    cleanup();
    const one = detail({ originalPaths: detail().originalPaths.slice(0, 1), originalPathCount: 1 });
    overview(one, new Set());
    expect(document.querySelector(".recon")).not.toBeNull();
    expect(stacked()).toEqual([]);
    expect(waapi.all).toHaveLength(0);
  });

  it("any key or click skips to the end state and still reaches its target", async () => {
    const played = new Set<string>();
    overview(detail(), played);
    const key = vi.fn();
    window.addEventListener("keydown", key);
    fireEvent.keyDown(window, { key: "ArrowDown" });
    window.removeEventListener("keydown", key);
    expect(key).toHaveBeenCalledTimes(1);
    await act(async () => {
      await Promise.resolve();
    });
    expect(stacked()).toEqual([]);
    expect(played.has("1:p")).toBe(true);
    expect(waapi.all.every((a) => a.playState !== "running")).toBe(true);
  });

  it("reduced motion: no movement, the resting block fades in once", () => {
    document.documentElement.dataset.motion = "reduce";
    const played = new Set<string>();
    overview(detail(), played);
    expect(stacked()).toEqual([]);
    expect(waapi.all).toHaveLength(1);
    const [fade] = waapi.all;
    expect(fade?.frames.every((f) => f.transform === undefined)).toBe(true);
    expect(fade?.options.duration).toBe(120);
    expect(played.has("1:p")).toBe(true);
  });
});
