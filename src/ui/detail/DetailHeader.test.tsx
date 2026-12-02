import { act, cleanup, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { emptyDetail, safeText } from "../../../tests/support/viewModels.ts";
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

  it("reduced motion: every pick fades, not only every second one", async () => {
    // The fade left its origin set, so the next pick read as "mid-travel" and swapped at once.
    document.documentElement.dataset.motion = "reduce";
    markTravel("c", from());
    const { rerender } = render(<DetailHeader row={row("c")} detail={null} />);
    await act(() => new Promise((r) => setTimeout(r, 250)));
    markTravel("d", from());
    rerender(<DetailHeader row={row("d")} detail={null} />);
    const fades = waapi.all.filter((a) => a.frames[0]?.opacity === 0);
    expect(fades).toHaveLength(2);
  });
});

describe("path chain (C10.7f, handoff S03a)", () => {
  const detailOf = (r: EndpointRow) => ({
    ...emptyDetail(r),
    segments: [
      { kind: "literal" as const, text: safeText("users") },
      { kind: "param" as const, name: safeText("id"), rules: ["N2" as const], distinct: 3 },
    ],
  });

  it("shows the origin's host, the full origin in its title, and joins boxes with grammar links", () => {
    const r = { ...row("p"), origin: safeText("https://paths.example.com:443") };
    render(<DetailHeader row={r} detail={detailOf(r)} />);
    const chain = document.querySelector(".chain");
    const origin = chain?.querySelector(".chain-box .chain-value");
    expect(origin?.textContent).toBe("paths.example.com");
    expect(origin?.closest(".chain-box")?.getAttribute("title")).toBe(
      "https://paths.example.com:443",
    );
    const boxes = chain?.querySelectorAll(".chain-box") ?? [];
    const links = [...(chain?.querySelectorAll(".chain-link") ?? [])];
    expect(links).toHaveLength(boxes.length - 1);
    // Into the parameter box the link takes the template's level (inferred: dashed).
    const styles = links.map((l) =>
      ["observed", "inferred", "uncertain"].find((st) => l.querySelector(`.g-${st}`) !== null),
    );
    expect(styles).toEqual(["observed", "inferred", "observed"]);
  });

  it("keeps a non-default port and an http origin's scheme", () => {
    const r = { ...row("q"), origin: safeText("http://localhost:8080") };
    render(<DetailHeader row={r} detail={detailOf(r)} />);
    expect(document.querySelector(".chain .chain-value")?.textContent).toBe(
      "http://localhost:8080",
    );
  });
});
