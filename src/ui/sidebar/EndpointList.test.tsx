import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { safeText } from "../../../tests/support/viewModels.ts";
import type { EndpointRow } from "../../engine/view/types";
import { EndpointList } from "./EndpointList";
import { templateSegments } from "./TemplatePath";
import { takeTravel } from "../detail/selectionTravel";

afterEach(cleanup);

// jsdom has no layout: give the list's scroll box a height so the virtualizer has a window.
beforeAll(() => {
  // virtual-core reads the viewport from clientHeight and clientWidth.
  Object.defineProperty(HTMLElement.prototype, "clientHeight", {
    configurable: true,
    get(this: HTMLElement) {
      return this.classList.contains("endpoint-list") ? 600 : 0;
    },
  });
  Object.defineProperty(HTMLElement.prototype, "clientWidth", {
    configurable: true,
    get: () => 320,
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

const many = (n: number) =>
  Array.from({ length: n }, (_, i) => row(`r${String(i)}`, { requestCount: n - i }));

function setup(rows: readonly EndpointRow[], selectedId: string | null = null) {
  const onSelect = vi.fn();
  const view = render(<EndpointList rows={rows} selectedId={selectedId} onSelect={onSelect} />);
  const list = screen.getByRole("listbox", { name: "Endpoints" });
  const active = () => {
    const id = list.getAttribute("aria-activedescendant");
    return id === null ? null : document.getElementById(id);
  };
  return { list, onSelect, active, view };
}

describe("templateSegments", () => {
  it("splits a template into literal and parameter segments; only {name} is a parameter", () => {
    expect(templateSegments("/users/{id}/orders")).toEqual([
      { kind: "literal", text: "users" },
      { kind: "param", text: "{id}" },
      { kind: "literal", text: "orders" },
    ]);
    // Captured braces arrive percent-encoded (A6), so they stay literal text.
    expect(templateSegments("/a/%7Bb%7D")).toEqual([
      { kind: "literal", text: "a" },
      { kind: "literal", text: "%7Bb%7D" },
    ]);
    expect(templateSegments("/")).toEqual([]);
  });
});

describe("EndpointList (SPEC F3 rows, handoff sidebar)", () => {
  it("is a listbox of options, each named with method, path, origin, count and status classes", () => {
    const { list } = setup([
      row("u", {
        template: safeText("/users/{id}"),
        normalized: true,
        templateLevel: "Inferred from multiple samples",
        requestCount: 5000,
        statuses: [200, 404, 500],
      }),
    ]);
    // Named from its content (WCAG 2.5.3): the visible method and count are in the name.
    const option = within(list).getByRole("option", {
      name: "GET /users/{id}, 5,000 requests, status classes 2xx, 4xx, 5xx, path Inferred from multiple samples, https://api.example.test",
    });
    expect(option.getAttribute("aria-label")).toBeNull();
    expect(option.getAttribute("aria-setsize")).toBe("1");
    expect(option.getAttribute("aria-posinset")).toBe("1");
    expect(option.textContent).toContain("5,000");
  });

  it("draws inferred parameters in the template's evidence level and literal segments plain", () => {
    const { list } = setup([
      row("a", {
        template: safeText("/users/{id}"),
        normalized: true,
        templateLevel: "Inferred from multiple samples",
      }),
      row("b", {
        template: safeText("/carts/{id2}"),
        normalized: true,
        templateLevel: "Uncertain",
      }),
    ]);
    const [a, b] = within(list).getAllByRole("option");
    const param = a?.querySelector("[data-level]");
    expect(param?.textContent).toBe("{id}");
    expect(param?.getAttribute("data-level")).toBe("Inferred from multiple samples");
    expect(b?.querySelector(".endpoint-path [data-level]")?.getAttribute("data-level")).toBe(
      "Uncertain",
    );
    expect(a?.querySelector(".endpoint-path")?.textContent).toBe("/users/{id}");
  });

  it("says in words which drawn segments may be dynamic (the dotted line never stands alone)", () => {
    const { list } = setup([
      row("a", { template: safeText("/files/abc123"), dynamicSegments: [1] }),
    ]);
    within(list).getByRole("option", { name: /, 1 segment may be dynamic,/ });
  });

  it("shows the template's evidence glyph with its level in words, for every row", () => {
    const { list } = setup([row("a", { templateLevel: "Observed once" })]);
    const option = within(list).getByRole("option", { name: /, path Observed once,/ });
    const ev = option.querySelector(".endpoint-ev");
    // A horizontal rule after the digits read as a typed "--", "—" or an n/a dash (G6 sign-off):
    // the column draws the mark upright, where no typed character looks like it (ADR-0037).
    expect(ev?.querySelector(".g-rule.g-rule-v")).not.toBeNull();
    expect(ev?.getAttribute("aria-hidden")).toBe("true");
  });

  it("moves the active row with arrows, Home and End, and selects with Enter", () => {
    const { list, onSelect, active } = setup([row("a"), row("b"), row("c")]);
    fireEvent.focus(list);
    expect(active()?.getAttribute("data-id")).toBe("a");
    fireEvent.keyDown(list, { key: "ArrowDown" });
    expect(active()?.getAttribute("data-id")).toBe("b");
    fireEvent.keyDown(list, { key: "End" });
    expect(active()?.getAttribute("data-id")).toBe("c");
    fireEvent.keyDown(list, { key: "ArrowDown" });
    expect(active()?.getAttribute("data-id")).toBe("c");
    fireEvent.keyDown(list, { key: "Home" });
    fireEvent.keyDown(list, { key: "ArrowUp" });
    expect(active()?.getAttribute("data-id")).toBe("a");
    fireEvent.keyDown(list, { key: "ArrowDown" });
    fireEvent.keyDown(list, { key: "Enter" });
    expect(onSelect).toHaveBeenCalledWith("b");
  });

  it("starts the active row on the selection, marks it selected, and selects on click", () => {
    const { list, onSelect, active } = setup([row("a"), row("b")], "b");
    fireEvent.focus(list);
    expect(active()?.getAttribute("data-id")).toBe("b");
    const options = within(list).getAllByRole("option");
    expect(options.map((o) => o.getAttribute("aria-selected"))).toEqual(["false", "true"]);
    fireEvent.click(options[0] as HTMLElement);
    expect(onSelect).toHaveBeenCalledWith("a");
  });

  it("renders only a window of 2,000 rows, and End brings the last one into it", async () => {
    const { list, active } = setup(many(2000));
    const rendered = within(list).getAllByRole("option").length;
    expect(rendered).toBeGreaterThan(10);
    expect(rendered).toBeLessThan(80);
    fireEvent.focus(list);
    await act(async () => {
      fireEvent.keyDown(list, { key: "End" });
      await new Promise((r) => setTimeout(r, 0));
    });
    expect(active()?.getAttribute("data-id")).toBe("r1999");
    expect(active()?.getAttribute("aria-posinset")).toBe("2000");
    expect(active()?.getAttribute("aria-setsize")).toBe("2000");
  });

  it("holds 10,000 rows (C4's polling case) and still draws only a window", () => {
    const { list } = setup(many(10_000));
    const rendered = within(list).getAllByRole("option");
    expect(rendered.length).toBeLessThan(80);
    expect(rendered[0]?.getAttribute("aria-setsize")).toBe("10000");
  });

  it("groups rows under an origin header when there are several origins", () => {
    const { list } = setup([
      row("a"),
      row("b", { origin: safeText("https://search.example.test") }),
      row("c"),
    ]);
    const headers = list.querySelectorAll(".endpoint-origin");
    expect([...headers].map((h) => h.textContent)).toEqual([
      "https://api.example.test2 endpoints",
      "https://search.example.test1 endpoint",
    ]);
    expect(
      within(list)
        .getAllByRole("option")
        .map((o) => o.getAttribute("data-id")),
    ).toEqual(["a", "c", "b"]);
  });

  it("shows no origin header for a single origin", () => {
    const { list } = setup([row("a"), row("b")]);
    expect(list.querySelector(".endpoint-origin")).toBeNull();
  });
});

describe("selection travel origin (C10.4b, ADR-0035)", () => {
  it("a click or Enter records where the row was; arrows and Space record nothing", () => {
    const { list, onSelect } = setup(many(5));
    fireEvent.keyDown(list, { key: "ArrowDown" });
    expect(takeTravel("r1")).toBeNull();
    fireEvent.keyDown(list, { key: " " });
    expect(onSelect).toHaveBeenLastCalledWith("r1");
    expect(takeTravel("r1")).toBeNull();
    fireEvent.keyDown(list, { key: "Enter" });
    expect(takeTravel("r1")).not.toBeNull();
    expect(takeTravel("r0")).toBeNull();
    fireEvent.click(within(list).getAllByRole("option")[3] as HTMLElement);
    expect(takeTravel("r3")).not.toBeNull();
  });
});
