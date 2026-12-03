import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { useState } from "react";
import { afterEach, beforeAll, describe, expect, it } from "vitest";
import { safeText } from "../../../tests/support/viewModels.ts";
import type { EndpointRow } from "../../engine/view/types";
import {
  DEFAULT_FILTERS,
  DEFAULT_SORT,
  filterAndSort,
  type Filters,
  type SortOrder,
} from "../../state/selectors";
import { Sidebar } from "./Sidebar";

afterEach(cleanup);

beforeAll(() => {
  Object.defineProperty(HTMLElement.prototype, "clientHeight", {
    configurable: true,
    get(this: HTMLElement) {
      return this.classList.contains("endpoint-list") ? 600 : 0;
    },
  });
});

function row(id: string, over: Partial<Omit<EndpointRow, "id">> = {}): EndpointRow {
  return {
    id,
    method: safeText("GET"),
    template: safeText(`/${id}`),
    origin: safeText("https://api.example.test"),
    requestCount: 1,
    statuses: [200],
    normalized: false,
    templateLevel: "Observed multiple times",
    trafficClass: "api",
    hidden: false,
    searchText: [],
    searchTruncated: false,
    dynamicSegments: [],
    ...over,
  };
}

const ROWS: readonly EndpointRow[] = [
  row("users", { requestCount: 9 }),
  row("orders", { method: safeText("POST"), requestCount: 5 }),
  row("search", { origin: safeText("https://search.example.test"), requestCount: 3 }),
  row("app.js", { trafficClass: "static-asset", hidden: true, requestCount: 40 }),
];

/** Holds filters and sort like the store and feeds the sidebar its filtered rows. */
function Harness({
  rows = ROWS,
  deepSearch,
}: {
  rows?: readonly EndpointRow[];
  deepSearch?: "pending" | "failed";
}) {
  const [filters, setFilters] = useState<Filters>(DEFAULT_FILTERS);
  const [sort, setSort] = useState<SortOrder>(DEFAULT_SORT);
  return (
    <>
      <input aria-label="Elsewhere" />
      <Sidebar
        allRows={rows}
        rows={filterAndSort(rows, filters, sort)}
        filters={filters}
        sort={sort}
        selectedId={null}
        onSelect={() => undefined}
        onFilter={(patch) => setFilters((f) => ({ ...f, ...patch }))}
        onSort={setSort}
        deepSearch={deepSearch}
      />
    </>
  );
}

const listed = () =>
  within(screen.getByRole("listbox", { name: "Endpoints" }))
    .queryAllByRole("option")
    .map((o) => o.getAttribute("data-id"));
const search = () => screen.getByRole("searchbox", { name: "Filter endpoints" });
const countLine = () => document.querySelector(".sidebar-count")?.textContent;

describe("Sidebar search, filters and sort (SPEC F3)", () => {
  it("searches as the user types and says how many match out of the total", () => {
    render(<Harness />);
    expect(countLine()).toMatch(/^3 endpoints · 2 origins/);
    fireEvent.change(search(), { target: { value: "post" } });
    expect(listed()).toEqual(["orders"]);
    expect(countLine()).toMatch(/^1 of 3 endpoints/);
    // Announced as a status message (WCAG 4.1.3), so a screen reader hears the new count.
    expect(screen.getByRole("status").textContent).toBe("1 of 3 endpoints");
    fireEvent.change(search(), { target: { value: "search.example" } });
    expect(listed()).toEqual(["search"]);
  });

  it("focuses the search with Ctrl+K, Ctrl+F and /, but / typed in another field stays there", () => {
    render(<Harness />);
    for (const key of [{ key: "k", ctrlKey: true }, { key: "f", ctrlKey: true }, { key: "/" }]) {
      document.body.focus();
      fireEvent.keyDown(window, key);
      expect(document.activeElement).toBe(search());
    }
    const other = screen.getByRole("textbox", { name: "Elsewhere" });
    other.focus();
    fireEvent.keyDown(other, { key: "/" });
    expect(document.activeElement).toBe(other);
  });

  it("clears the search with Escape and moves into the list with ArrowDown", () => {
    render(<Harness />);
    fireEvent.change(search(), { target: { value: "users" } });
    fireEvent.keyDown(search(), { key: "Escape" });
    expect((search() as HTMLInputElement).value).toBe("");
    expect(listed()).toEqual(["users", "orders", "search"]);
    fireEvent.keyDown(search(), { key: "ArrowDown" });
    expect(document.activeElement?.getAttribute("role")).toBe("listbox");
  });

  it("toggles methods: all pressed means all shown; switching one off removes it", () => {
    render(<Harness />);
    const methods = screen.getByRole("group", { name: "Method" });
    const post = within(methods).getByRole("button", { name: "POST" });
    expect(post.getAttribute("aria-pressed")).toBe("true");
    fireEvent.click(post);
    expect(post.getAttribute("aria-pressed")).toBe("false");
    expect(listed()).toEqual(["users", "search"]);
    fireEvent.click(post);
    expect(listed()).toEqual(["users", "orders", "search"]);
  });

  it("filters by origin when there are several", () => {
    render(<Harness />);
    const origin = screen.getByRole("combobox", { name: "Origin" });
    expect(
      within(origin)
        .getAllByRole("option")
        .map((o) => o.textContent),
    ).toEqual(["All origins · 2", "https://api.example.test", "https://search.example.test"]);
    fireEvent.change(origin, { target: { value: "https://search.example.test" } });
    expect(listed()).toEqual(["search"]);
    fireEvent.change(origin, { target: { value: "" } });
    expect(listed()).toHaveLength(3);
  });

  it("offers methods and origins of the shown traffic classes only", () => {
    render(
      <Harness
        rows={[
          row("a"),
          row("b", { origin: safeText("https://search.example.test") }),
          row("app.js", {
            origin: safeText("https://static.example.test"),
            method: safeText("HEAD"),
            trafficClass: "static-asset",
            hidden: true,
          }),
        ]}
      />,
    );
    const origin = screen.getByRole("combobox", { name: "Origin" });
    expect(within(origin).getAllByRole("option")).toHaveLength(3);
    const methods = screen.getByRole("group", { name: "Method" });
    expect(within(methods).queryByRole("button", { name: "HEAD" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "static asset 1" }));
    expect(within(origin).getAllByRole("option")).toHaveLength(4);
    expect(within(methods).getByRole("button", { name: "HEAD" })).toBeDefined();
  });

  it("offers no origin filter for a single origin", () => {
    render(<Harness rows={[row("a"), row("b")]} />);
    expect(screen.queryByRole("combobox", { name: "Origin" })).toBeNull();
  });

  it("switches traffic classes with their counts, so a hidden class never seems to vanish", () => {
    render(<Harness />);
    const traffic = screen.getByRole("group", { name: "Traffic classes, inferred" });
    const asset = within(traffic).getByRole("button", { name: "static asset 1" });
    const api = within(traffic).getByRole("button", { name: "api 3" });
    expect([api.getAttribute("aria-pressed"), asset.getAttribute("aria-pressed")]).toEqual([
      "true",
      "false",
    ]);
    fireEvent.click(asset);
    expect(listed()).toContain("app.js");
    fireEvent.click(api);
    expect(listed()).toEqual(["app.js"]);
  });

  it("sorts by requests either way, by path and by method", () => {
    render(<Harness />);
    const sort = screen.getByRole("combobox", { name: "Sort" });
    fireEvent.change(sort, { target: { value: "requests-asc" } });
    expect(listed()).toEqual(["users", "orders", "search"].reverse());
    fireEvent.change(sort, { target: { value: "path" } });
    // Grouped by origin first, then in sort order within each group.
    expect(listed()).toEqual(["orders", "users", "search"]);
    fireEvent.change(sort, { target: { value: "method" } });
    // GET /search, GET /users, POST /orders; the search origin appears first.
    expect(listed()).toEqual(["search", "users", "orders"]);
  });

  it("says what was searched when nothing matches, and offers to clear it", () => {
    render(<Harness />);
    fireEvent.change(search(), { target: { value: "invoice" } });
    const none = screen.getByRole("status", { name: "No matches" });
    expect(within(none).getByRole("heading").textContent).toBe("No endpoint matches “invoice”");
    expect(none.textContent).toMatch(/methods, paths, original paths and origins/);
    fireEvent.click(within(none).getByRole("button", { name: /Clear search/ }));
    expect((search() as HTMLInputElement).value).toBe("");
    expect(listed()).toHaveLength(3);
  });

  it("never says nothing matches while the search of every original path runs (ADR-0043)", () => {
    render(<Harness deepSearch="pending" />);
    fireEvent.change(search(), { target: { value: "invoice" } });
    expect(screen.queryByRole("status", { name: "No matches" })).toBeNull();
    const searching = screen.getByRole("status", { name: "Searching" });
    expect(within(searching).getByRole("heading").textContent).toBe(
      "Searching every original path",
    );
  });

  it("says the search was incomplete when the full search did not answer", () => {
    render(<Harness deepSearch="failed" />);
    fireEvent.change(search(), { target: { value: "invoice" } });
    const none = screen.getByRole("status", { name: "No matches" });
    expect(none.textContent).toMatch(/did not answer, so original paths beyond/);
  });

  it("offers to clear the filters when they, not the search, leave nothing", () => {
    render(<Harness />);
    const methods = screen.getByRole("group", { name: "Method" });
    const post = within(methods).getByRole("button", { name: "POST" });
    fireEvent.click(within(methods).getByRole("button", { name: "GET" }));
    // The last method on stays on.
    fireEvent.click(post);
    expect(post.getAttribute("aria-pressed")).toBe("true");
    fireEvent.change(screen.getByRole("combobox", { name: "Origin" }), {
      target: { value: "https://search.example.test" },
    });
    const none = screen.getByRole("status", { name: "No matches" });
    expect(within(none).getByRole("heading").textContent).toBe("No endpoint matches these filters");
    fireEvent.click(within(none).getByRole("button", { name: "Clear filters" }));
    expect(listed()).toHaveLength(3);
  });
});
