import { cleanup, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { safeText } from "../../../tests/support/viewModels.ts";
import type { EndpointRow } from "../../engine/view/types";
import { installWaapi } from "../../motion/waapi.fake";
import { DetailHeader } from "./DetailHeader";
import { markTravel } from "./selectionTravel";

const row = (id: string): EndpointRow => ({
  id,
  method: safeText("GET"),
  template: safeText(`/${id}/{id}`),
  origin: safeText("https://api.example.test"),
  requestCount: 2,
  statuses: [200],
  normalized: true,
  templateLevel: "Inferred from multiple samples",
  trafficClass: "api",
  hidden: false,
  searchText: [],
  searchTruncated: false,
  dynamicSegments: [],
});

let waapi: ReturnType<typeof installWaapi>;
beforeEach(() => {
  waapi = installWaapi();
});
afterEach(() => {
  cleanup();
  waapi.restore();
  delete document.documentElement.dataset.motion;
});

const from = () => {
  const el = document.createElement("span");
  el.getBoundingClientRect = () => ({ left: 40, top: 300 }) as DOMRect;
  return el;
};

describe("selection travel (C10.4b, storyboard 4)", () => {
  it("a mono copy of the row travels to the title while the title fades in", () => {
    markTravel("a", from());
    render(<DetailHeader row={row("a")} detail={null} />);
    const clone = document.querySelector(".travel-clone");
    expect(clone?.getAttribute("aria-hidden")).toBe("true");
    expect(clone?.textContent).toContain("/a/{id}");
    expect(waapi.all.length).toBeGreaterThanOrEqual(3);
    for (const a of waapi.all)
      for (const f of a.frames)
        for (const k of Object.keys(f)) expect(["transform", "opacity"]).toContain(k);
    const travel = waapi.all.find((a) => a.frames[0]?.transform !== undefined);
    expect(travel?.options.duration).toBe(260);
    // The title stays in the DOM throughout; only its opacity changes.
    expect(document.querySelector(".detail-title")?.textContent).toContain("/a/{id}");
  });

  it("without a recorded origin (arrows, Space, search) the header swaps at once", () => {
    render(<DetailHeader row={row("b")} detail={null} />);
    expect(document.querySelector(".travel-clone")).toBeNull();
    expect(waapi.all).toHaveLength(0);
  });

  it("a new selection mid-travel swaps at once: the copy goes, no second travel starts", () => {
    markTravel("d", from());
    const { rerender } = render(<DetailHeader row={row("d")} detail={null} />);
    expect(document.querySelector(".travel-clone")).not.toBeNull();
    const started = waapi.all.length;
    markTravel("e", from());
    rerender(<DetailHeader row={row("e")} detail={null} />);
    expect(document.querySelector(".travel-clone")).toBeNull();
    expect(waapi.all.slice(started).filter((a) => a.frames[0]?.transform !== undefined)).toEqual(
      [],
    );
    expect(document.querySelector(".detail-title")?.textContent).toContain("/e/{id}");
  });

  it("reduced motion: no travel, the title crossfades in 120 ms", () => {
    document.documentElement.dataset.motion = "reduce";
    markTravel("c", from());
    render(<DetailHeader row={row("c")} detail={null} />);
    expect(document.querySelector(".travel-clone")).toBeNull();
    expect(waapi.all).toHaveLength(1);
    expect(waapi.all[0]?.options.duration).toBe(120);
    expect(waapi.all[0]?.frames.every((f) => f.transform === undefined)).toBe(true);
  });
});
