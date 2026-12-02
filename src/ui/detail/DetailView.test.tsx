import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { emptyDetail, safeText } from "../../../tests/support/viewModels.ts";
import type { ClaimView, EndpointDetail, EndpointRow } from "../../engine/view/types";
import { DetailView } from "./DetailView";
import { NoSelection } from "./NoSelection";

afterEach(cleanup);

function row(id: string, over: Partial<Omit<EndpointRow, "id">> = {}): EndpointRow {
  return {
    id,
    method: safeText("GET"),
    template: safeText("/users/{id}"),
    origin: safeText("https://api.example.test:443"),
    requestCount: 5000,
    statuses: [200, 404],
    normalized: true,
    templateLevel: "Inferred from multiple samples",
    trafficClass: "api",
    hidden: false,
    searchText: [],
    searchTruncated: false,
    dynamicSegments: [],
    ...over,
  };
}

const inferred = (support: number, outOf: number, rule: string): ClaimView => ({
  level: "Inferred from multiple samples",
  kind: "inferred",
  rule,
  support,
  outOf,
  limits: [],
  entryIds: [],
  entryCount: support,
});

/** A fixture endpoint: GET /users/{id}, 5,000 requests over 4,212 original paths. */
function users(over: Partial<EndpointDetail> = {}): EndpointDetail {
  return {
    ...emptyDetail(row("u")),
    templateClaim: inferred(5000, 5000, "F2-template"),
    segments: [
      { kind: "literal", text: safeText("users") },
      { kind: "param", name: safeText("id"), rules: ["N2"], distinct: 4212 },
    ],
    originalPaths: [
      { path: safeText("/users/1042"), count: 3, entryIds: [17, 18, 40] as never },
      { path: safeText("/users/7731"), count: 1, entryIds: [6398] as never },
    ],
    originalPathCount: 4212,
    statusCounts: [
      { status: 200, count: 4871 },
      { status: 404, count: 129 },
    ],
    bodies: { request: 0, response: 4871, of: 5000 },
    durations: { count: 5000, min: 12, median: 142, max: 2210 },
    traffic: {
      claim: inferred(5000, 5000, "A3-resource-api"),
      explanation: "Browser resource type xhr or fetch",
    },
    auth: { authorizationSeen: 5000, cookieSeen: 0, of: 5000 },
    ...over,
  };
}

function show(detail: EndpointDetail) {
  return render(
    <DetailView
      row={detail.row}
      state={{ kind: "ready", detail }}
      largest={6431}
      onRetry={() => undefined}
    />,
  );
}

const header = () => screen.getByRole("region", { name: "Endpoint summary" });

describe("endpoint header (handoff S03a)", () => {
  it("shows method, template with its grammar, origin, requests, statuses and the median time", () => {
    show(users());
    const h = header();
    expect(within(h).getByRole("heading", { level: 2 }).textContent).toBe("GET /users/{id}");
    const param = h.querySelector("h2 [data-level]");
    expect([param?.textContent, param?.getAttribute("data-level")]).toEqual([
      "{id}",
      "Inferred from multiple samples",
    ]);
    expect(h.textContent).toContain("https://api.example.test:443");
    expect(within(h).getByText("5,000")).toBeDefined();
    expect(within(h).getByRole("img", { name: "statuses: 200 ×4,871 · 404 ×129" })).toBeDefined();
    expect(h.textContent).toMatch(/Median HAR time142 ms/);
    expect(h.textContent).toMatch(/incl\. queueing/);
    expect(h.textContent).toMatch(/Inferred from multiple samples/);
  });

  it("leaves the time out when no entry had one", () => {
    const { durations, ...noTimes } = users();
    expect(durations).toBeDefined();
    show(noTimes);
    expect(header().textContent).not.toMatch(/HAR time/);
  });

  it("numbers seven tabs and switches with Alt+number", () => {
    show(users());
    const tabs = within(screen.getByRole("tablist", { name: "Endpoint" })).getAllByRole("tab");
    expect(tabs.map((t) => t.textContent)).toEqual([
      "1Overview",
      "2Parameters0",
      "3Headers0",
      "4Request",
      "5Response2",
      "6Schema",
      "7Evidence5,000",
    ]);
    expect(tabs[0]?.getAttribute("aria-selected")).toBe("true");
    fireEvent.keyDown(document, { key: "7", altKey: true });
    expect(tabs[6]?.getAttribute("aria-selected")).toBe("true");
  });
});

describe("Overview (explained inference)", () => {
  const overview = () => screen.getByRole("tabpanel");

  it("explains the template rule in words with k of n support", () => {
    show(users());
    const text = overview().textContent ?? "";
    expect(text).toMatch(/\{id\} replaces one segment that varied across 4,212 original paths/);
    expect(text).toMatch(/integers of five or more digits/);
    // Spec rule ids are for the builder, not the user (C10.7e).
    expect(text).not.toMatch(/\((N\d|A\d+)\)/);
    expect(text).toMatch(/5,000 of 5,000/);
  });

  it("lists original paths with counts and find numbers, and says how many more there are", () => {
    show(users());
    const list = screen.getByRole("list", { name: "Original paths" });
    expect(
      within(list)
        .getAllByRole("listitem")
        .map((li) => li.textContent),
    ).toEqual(["/users/10423№ 0017 № 0018 № 0040", "/users/77311№ 6398"]);
    expect(overview().textContent).toMatch(/4,210 more original paths/);
  });

  it("states captured bodies, the traffic class with its reason, responses and auth as counts", () => {
    show(users());
    const text = overview().textContent ?? "";
    expect(text).toMatch(/Request body captured in 0 of 5,000 requests/);
    expect(text).toMatch(/response body in 4,871 of 5,000/);
    expect(text).toMatch(/Traffic class api: Browser resource type xhr or fetch/);
    expect(text).toMatch(/Responses 200 ×4,871 · 404 ×129/);
    expect(text).toMatch(
      /Authorization header observed on 5,000 of 5,000 requests; value withheld/,
    );
  });

  it("shows every claim's evidence level with its count, observed ones included (C10.7c)", () => {
    show(users());
    const rows = [...overview().querySelectorAll(".claim")];
    expect(rows.length).toBeGreaterThan(3);
    for (const r of rows)
      expect(r.querySelector(".claim-support")?.textContent).toMatch(/^[\d,]+ of [\d,]+$/);
    const status = rows.find((r) => r.textContent?.startsWith("Responses"));
    expect(status?.querySelector(".claim-support")?.textContent).toBe("5,000 of 5,000");
  });

  it("marks a literal segment that may be dynamic as uncertain, with the reason", () => {
    show(
      users({
        row: row("j", { template: safeText("/jobs/7/status"), dynamicSegments: [1] }),
        segments: [
          { kind: "literal", text: safeText("jobs") },
          { kind: "literal", text: safeText("7"), possiblyDynamic: "N3" },
          { kind: "literal", text: safeText("status") },
        ],
      }),
    );
    const title = within(header()).getByRole("heading", { level: 2 });
    expect(title.querySelector("[data-level='Uncertain']")?.textContent).toBe("7");
    expect(overview().textContent).toMatch(/“7” may be dynamic/);
    expect(header().textContent).toMatch(/1 segment may be dynamic/);
    expect(overview().textContent).toMatch(/kept as written/);
  });

  it("never says required, always, must or never fails", () => {
    show(users());
    const all = document.body.textContent ?? "";
    for (const word of [/\brequired\b/i, /\balways\b/i, /\bmust\b/i, /never fails/i])
      expect(all).not.toMatch(word);
  });

  it("says while the detail is read, and offers to try again when it could not be", () => {
    const onRetry = vi.fn();
    const { rerender } = render(
      <DetailView row={row("u")} state={{ kind: "loading" }} largest={10} onRetry={onRetry} />,
    );
    expect(screen.getByRole("status").textContent).toMatch(/Reading this endpoint/);
    rerender(
      <DetailView row={row("u")} state={{ kind: "failed" }} largest={10} onRetry={onRetry} />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(onRetry).toHaveBeenCalledTimes(1);
  });
});

describe("no endpoint selected (handoff S03-none)", () => {
  it("prompts for a choice, states the capture in counts and draws one layer per endpoint", () => {
    const onSelect = vi.fn();
    render(
      <NoSelection
        rows={[
          row("a", { requestCount: 120, template: safeText("/users") }),
          row("b", { requestCount: 5000 }),
        ]}
        entries={6431}
        hidden={183}
        diagnostics={14}
        onSelect={onSelect}
      />,
    );
    expect(screen.getByRole("heading", { name: "Choose an endpoint" })).toBeDefined();
    expect(document.body.textContent).toMatch(
      /2 endpoints · 5,120 requests of 6,431 entries · 1 origin · 183 hidden · 14 diagnostics/,
    );
    const section = screen.getByRole("list", { name: "Section of the capture" });
    const layers = within(section).getAllByRole("button");
    expect(layers).toHaveLength(2);
    // Named from content (WCAG 2.5.3), so the visible words are the start of each name.
    within(section).getByRole("button", { name: "GET /users, 120 requests" });
    within(section).getByRole("button", { name: "GET /users/{id}, 5,000 requests" });
    fireEvent.click(layers[1] as HTMLElement);
    expect(onSelect).toHaveBeenCalledWith("b");
  });
});
