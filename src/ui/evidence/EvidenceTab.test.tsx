import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { emptyDetail, safeText } from "../../../tests/support/viewModels.ts";
import type {
  EndpointDetail,
  EndpointRow,
  EvidenceView,
  StrataPage,
} from "../../engine/view/types";
import type { EvidenceState, StrataState } from "../../state/store";
import { EvidenceTab } from "./EvidenceTab";

afterEach(cleanup);

beforeAll(() => {
  Object.defineProperty(HTMLElement.prototype, "clientHeight", {
    configurable: true,
    get(this: HTMLElement) {
      if (this.classList.contains("strata-list")) return 300;
      return this.classList.contains("code") ? 400 : 0;
    },
  });
});

const row: EndpointRow = {
  id: "u",
  method: safeText("GET"),
  template: safeText("/users/{id}"),
  origin: safeText("https://api.example.test:443"),
  requestCount: 3,
  statuses: [200, 404],
  normalized: true,
  templateLevel: "Inferred from multiple samples",
  trafficClass: "api",
  hidden: false,
  searchText: [],
  searchTruncated: false,
  dynamicSegments: [],
};

const detail: EndpointDetail = {
  ...emptyDetail(row),
  templateClaim: {
    level: "Inferred from multiple samples",
    kind: "inferred",
    rule: "N1",
    support: 3,
    outOf: 3,
    limits: [],
    entryIds: [1, 2, 3] as never,
    entryCount: 3,
  },
};

const page: StrataPage = {
  endpointId: "u",
  total: 3,
  offset: 0,
  rows: [
    {
      entryId: 3 as never,
      date: "2026-12-01",
      clock: "14:07:51.902",
      status: 200,
      durationMs: 131,
      path: safeText("/users/3?api_key=[REDACTED]"),
    },
    { entryId: 2 as never, clock: "13:58:02.033", status: 404, path: safeText("/users/2") },
    { entryId: 1 as never, path: safeText("/users/1") },
  ],
  diagnostics: [{ code: "body-too-large", severity: "warning", entryId: 2 as never }],
  diagnosticCount: 1,
};

const evidence: EvidenceView = {
  entryId: 2 as never,
  request: {
    method: safeText("GET"),
    url: safeText("https://api.example.test/users/2"),
    headers: [{ name: safeText("Authorization"), value: safeText("[REDACTED]"), redacted: true }],
    query: [],
    cookies: [],
    body: { state: "empty" },
  },
  response: {
    status: 404,
    statusText: safeText("Not Found"),
    headers: [],
    cookies: [],
    body: { state: "shown", mediaType: safeText("text/plain"), text: safeText("gone") },
  },
};

function setup(over: { strata?: StrataState | "unasked"; evidence?: EvidenceState } = {}) {
  const loadStrata = vi.fn();
  const loadEvidence = vi.fn();
  const jumpTo = vi.fn((find: number) => Promise.resolve(find === 1 ? 2 : null));
  const given = over.strata ?? { kind: "ready", page };
  const strata = given === "unasked" ? undefined : given;
  render(
    <EvidenceTab
      row={row}
      detail={detail}
      largest={6431}
      strataOf={(offset) => (offset === 0 ? strata : undefined)}
      loadStrata={loadStrata}
      jumpTo={jumpTo}
      evidenceOf={(id) => (id === 2 ? (over.evidence ?? { kind: "ready", evidence }) : undefined)}
      loadEvidence={loadEvidence}
    />,
  );
  return { loadStrata, loadEvidence, jumpTo };
}

describe("Evidence tab (C9.7a)", () => {
  it("lists the captured requests newest first with find number, time, status, duration", () => {
    setup();
    const list = screen.getByRole("listbox", { name: /captured requests/i });
    const options = within(list).getAllByRole("option");
    expect(options).toHaveLength(3);
    expect(options[0]?.textContent).toContain("№ 0003");
    expect(options[0]?.textContent).toContain("14:07:51.902");
    expect(options[0]?.textContent).toContain("131 ms");
    expect(options[0]?.textContent).toContain("/users/3?api_key=[REDACTED]");
    expect(options[1]?.textContent).toContain("404");
    expect(options[2]?.textContent).toContain("time not recorded");
    expect(options[0]?.getAttribute("aria-setsize")).toBe("3");
  });

  it("asks for the first page and says while it is read", () => {
    const { loadStrata } = setup({ strata: "unasked" });
    expect(loadStrata).toHaveBeenCalledWith(0);
    cleanup();
    const again = setup({ strata: { kind: "loading" } });
    expect(again.loadStrata).not.toHaveBeenCalled();
    expect(screen.getAllByText(/reading/i).length).toBeGreaterThan(0);
  });

  it("names the evidence in the Feature 7 words: each row observed once, the grouping inferred", () => {
    setup();
    expect(screen.getByText("Observed once")).toBeTruthy();
    expect(screen.getByText("Inferred from multiple samples")).toBeTruthy();
    expect(screen.getByText(/3 of 3 requests/)).toBeTruthy();
  });

  it("selecting a request shows its redacted request and response", () => {
    const { loadEvidence } = setup();
    expect(screen.getByText(/select a request/i)).toBeTruthy();
    fireEvent.click(screen.getAllByRole("option")[1] as HTMLElement);
    expect(loadEvidence).toHaveBeenCalledWith(2);
    const entry = screen.getByRole("region", { name: /entry № 0002/i });
    expect(within(entry).getByText("https://api.example.test/users/2")).toBeTruthy();
    expect(within(entry).getAllByText("[REDACTED]").length).toBeGreaterThan(0);
    expect(within(entry).getByText(/404 Not Found/)).toBeTruthy();
    expect(within(entry).getByText("gone")).toBeTruthy();
  });

  it("moves through the list by keyboard; selection follows", () => {
    const { loadEvidence } = setup();
    const list = screen.getByRole("listbox", { name: /captured requests/i });
    fireEvent.focus(list);
    fireEvent.keyDown(list, { key: "ArrowDown" });
    expect(loadEvidence).toHaveBeenLastCalledWith(2);
    fireEvent.keyDown(list, { key: "End" });
    expect(loadEvidence).toHaveBeenLastCalledWith(1);
  });

  it("lists this endpoint's diagnostics by find number", () => {
    setup();
    const region = screen.getByRole("region", { name: /diagnostics for this endpoint/i });
    expect(region.textContent).toContain("№ 0002");
    expect(region.textContent).toContain("Body too large to analyse");
  });

  it("jumps to a find number of this endpoint, and says when it is not one", async () => {
    const { jumpTo, loadEvidence } = setup();
    const field = screen.getByRole("textbox", { name: /jump to/i });
    fireEvent.change(field, { target: { value: "1" } });
    await act(async () => {
      fireEvent.keyDown(field, { key: "Enter" });
      await Promise.resolve();
    });
    expect(jumpTo).toHaveBeenCalledWith(1);
    expect(loadEvidence).toHaveBeenLastCalledWith(1);
    fireEvent.change(field, { target: { value: "9" } });
    await act(async () => {
      fireEvent.keyDown(field, { key: "Enter" });
      await Promise.resolve();
    });
    expect(screen.getByText(/№ 0009 is not one of this endpoint/)).toBeTruthy();
  });
});
