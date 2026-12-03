import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { group, safeText } from "../../../tests/support/viewModels.ts";
import type { EndpointRow, SessionView } from "../../engine/view/types";
import { DiagnosticsPanel } from "./DiagnosticsPanel";
import { NoEndpoints } from "./NoEndpoints";
import { UnsupportedNotice } from "./UnsupportedNotice";

afterEach(cleanup);

const summary = (over: Partial<SessionView> = {}): SessionView => ({
  entries: 3,
  kept: 0,
  skipped: 3,
  diagnostics: [
    group({ code: "missing-url", severity: "skipped", field: "request.url", entryIds: [3] }),
    group({
      code: "unparseable-url",
      severity: "skipped",
      field: "request.url",
      count: 2,
      entryIds: [1, 2],
    }),
  ],
  endpoints: 0,
  hidden: 0,
  origins: [],
  ...over,
});

const row = (id: string, trafficClass: string, requestCount = 1): EndpointRow => ({
  id,
  method: safeText("GET"),
  template: safeText(`/${id}`),
  origin: safeText("https://a.test:443"),
  requestCount,
  statuses: [101],
  normalized: false,
  templateLevel: "Observed once",
  trafficClass,
  hidden: false,
  searchText: [],
  searchTruncated: false,
  dynamicSegments: [],
});

describe("No endpoints discovered (SPEC §6.6, handoff S06c)", () => {
  it("says the file was read, lists the skipped entries with reasons, and offers another file", () => {
    const onImport = vi.fn();
    const onDiagnostics = vi.fn();
    render(
      <NoEndpoints
        fileName="empty-session.har"
        summary={summary()}
        largest={3}
        onImport={onImport}
        onDiagnostics={onDiagnostics}
      />,
    );
    expect(screen.getByRole("heading", { name: "No endpoints discovered" })).toBeTruthy();
    expect(screen.getByText(/was read, but none of its 3 entries could be used/)).toBeTruthy();
    const list = screen.getByRole("list", { name: "Why entries were not used" });
    expect(
      within(list)
        .getAllByRole("listitem")
        .map((li) => li.textContent),
    ).toEqual([
      "№ 0003Skipped: No request URL (request.url)",
      "№ 0001, № 0002Skipped: Request URL cannot be parsed (request.url)",
    ]);
    expect(screen.getByRole("list", { name: "Why this can happen" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Import another file" }));
    expect(onImport).toHaveBeenCalledOnce();
  });

  it("names an empty HAR file plainly", () => {
    render(
      <NoEndpoints
        fileName="blank.har"
        summary={summary({ entries: 0, skipped: 0, diagnostics: [] })}
        largest={0}
        onImport={vi.fn()}
        onDiagnostics={vi.fn()}
      />,
    );
    expect(screen.getByText(/has no entries/)).toBeTruthy();
    expect(screen.queryByRole("list", { name: "Why entries were not used" })).toBeNull();
  });
});

describe("unsupported traffic notice (handoff S06h)", () => {
  it("counts the requests and endpoints labelled unsupported and says what the tool does", () => {
    render(
      <UnsupportedNotice
        rows={[row("live", "unsupported", 2), row("graphql", "unsupported"), row("a", "api")]}
      />,
    );
    const notice = screen.getByText(/3 requests on 2 endpoints/).closest(".banner") as HTMLElement;
    expect(notice.textContent).toMatch(/WebSocket/);
    expect(notice.textContent).toMatch(/GraphQL/);
    expect(notice.textContent).toMatch(/left out of exports/);
  });

  it("points at the Traffic filter, the one place the unsupported class is shown", () => {
    render(<UnsupportedNotice rows={[row("graphql", "unsupported")]} />);
    const notice = screen.getByText(/1 request on 1 endpoint/).closest(".banner") as HTMLElement;
    expect(notice.textContent).toMatch(/The Traffic filter counts them as "unsupported"/);
    expect(notice.textContent).not.toMatch(/label in the list/);
  });

  it("shows nothing when no endpoint is labelled unsupported", () => {
    const { container } = render(<UnsupportedNotice rows={[row("a", "api")]} />);
    expect(container.textContent).toBe("");
  });
});

describe("diagnostics panel (handoff S06i)", () => {
  const full = summary({
    entries: 12,
    kept: 9,
    diagnostics: [
      ...summary().diagnostics,
      group({
        code: "malformed-json",
        severity: "warning",
        field: "response.content",
        count: 7,
        entryIds: [4, 5, 6, 7, 8],
      }),
      group({ code: "version-not-1.2", severity: "info" }),
    ],
  });

  it("lists every group with its kind, what happened, count and find numbers", () => {
    render(<DiagnosticsPanel summary={full} largest={12} onClose={vi.fn()} />);
    const table = screen.getByRole("table", { name: "Diagnostics" });
    const rows = within(table).getAllByRole("row").slice(1);
    expect(rows).toHaveLength(4);
    expect(rows[2]?.textContent).toMatch(/Warning/);
    expect(rows[2]?.textContent).toMatch(/Body declared as JSON is not valid JSON/);
    expect(rows[2]?.textContent).toMatch(/№ 0004.*and 2 more/);
    expect(rows[3]?.textContent).toMatch(/the whole file/);
  });

  it("filters by kind and closes with its button or Escape", () => {
    const onClose = vi.fn();
    render(<DiagnosticsPanel summary={full} largest={12} onClose={onClose} />);
    fireEvent.click(screen.getByRole("radio", { name: /Warnings 7/ }));
    expect(
      within(screen.getByRole("table", { name: "Diagnostics" })).getAllByRole("row"),
    ).toHaveLength(2);
    fireEvent.click(screen.getByRole("button", { name: "Close diagnostics" }));
    fireEvent.keyDown(screen.getByRole("region", { name: "Diagnostics" }), { key: "Escape" });
    expect(onClose).toHaveBeenCalledTimes(2);
  });

  it("says when every entry was read cleanly", () => {
    render(
      <DiagnosticsPanel summary={summary({ diagnostics: [] })} largest={3} onClose={vi.fn()} />,
    );
    expect(screen.getByText("Every entry was read without a diagnostic.")).toBeTruthy();
  });
});
