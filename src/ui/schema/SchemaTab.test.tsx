import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { safeText } from "../../../tests/support/viewModels.ts";
import type {
  ClaimView,
  EvidenceLevel,
  SchemaGroupView,
  SchemaNodeView,
} from "../../engine/view/types";
import { SchemaTab } from "./SchemaTab";

afterEach(cleanup);

// jsdom has no layout: give the code viewer a viewport so the virtualizer draws lines.
beforeAll(() => {
  Object.defineProperty(HTMLElement.prototype, "clientHeight", {
    configurable: true,
    get(this: HTMLElement) {
      return this.classList.contains("code") ? 400 : 0;
    },
  });
});

const claim = (level: EvidenceLevel, support = 2, outOf = 2): ClaimView => ({
  level,
  kind: level.startsWith("Observed") ? "observed" : "inferred",
  support,
  outOf,
  limits: [],
  entryIds: [],
  entryCount: support,
});

const node = (over: Partial<SchemaNodeView>): SchemaNodeView => ({
  depth: 1,
  role: "property",
  type: "string",
  notes: [],
  claim: claim("Inferred from multiple samples"),
  ...over,
});

/** The optional-property example: two bodies, `nickname` in one of them. */
const NODES: SchemaNodeView[] = [
  node({ depth: 0, role: "root", type: "object" }),
  node({
    name: safeText("id"),
    type: "integer",
    presence: { present: 2, of: 2 },
    required: true,
    requiredClaim: claim("Inferred from multiple samples"),
  }),
  node({
    name: safeText("nickname"),
    presence: { present: 1, of: 2 },
    required: false,
    claim: claim("Uncertain", 1, 2),
  }),
  node({
    name: safeText("address"),
    type: "object",
    presence: { present: 2, of: 2 },
    withheld: 1,
    notes: ["keys withheld"],
  }),
  node({ depth: 2, name: safeText("city"), presence: { present: 2, of: 2 } }),
  node({
    name: safeText("code"),
    type: "oneOf",
    presence: { present: 2, of: 2 },
    claim: claim("Uncertain"),
  }),
  node({ depth: 2, role: "branch", type: "string" }),
  node({ depth: 2, role: "branch", type: "integer" }),
  node({ name: safeText("tags"), type: "array", presence: { present: 2, of: 2 } }),
  node({ depth: 2, role: "items", type: "string", notes: ["partial array"] }),
];

function group(over: Partial<SchemaGroupView> = {}): SchemaGroupView {
  return {
    direction: "response",
    status: 200,
    mediaType: safeText("application/json"),
    state: "inferred",
    bodies: 2,
    entryIds: [1, 2] as never,
    entryCount: 2,
    kinds: [{ kind: "json", count: 2 }],
    nodes: NODES,
    omittedNodes: 0,
    ...over,
  };
}

function show(groups: SchemaGroupView[], onShowBodies = vi.fn()) {
  render(
    <SchemaTab
      schemas={{ kind: "ready", groups }}
      loadSchemas={() => undefined}
      onShowBodies={onShowBodies}
      largest={100}
    />,
  );
  return { onShowBodies };
}

const tree = () => screen.getByRole("tree", { name: /schema/i });
const items = () =>
  within(tree())
    .queryAllByRole("treeitem")
    .map((t) => t.getAttribute("data-label"));
const active = () => {
  const id = tree().getAttribute("aria-activedescendant");
  return id === null ? null : document.getElementById(id)?.getAttribute("data-label");
};

describe("Schema tab (SPEC F6, handoff S03h)", () => {
  it("shows the optional property as present in 1 of 2 objects", () => {
    show([group()]);
    const row = within(tree()).getByRole("treeitem", { name: /nickname/ });
    expect(within(row).getByRole("img", { name: "present in 1 of 2 objects" })).toBeDefined();
    expect(row.querySelector("[data-level]")?.getAttribute("data-level")).toBe("Uncertain");
  });

  it("draws types through their evidence level and unions plainly", () => {
    show([group()]);
    const id = within(tree()).getByRole("treeitem", { name: /^id/ });
    expect(id.querySelector("[data-level]")?.textContent).toBe("integer");
    const code = within(tree()).getByRole("treeitem", { name: /^code/ });
    expect(code.textContent).toMatch(/string \| integer/);
  });

  it("says in words what the inference rests on, never 'required'", () => {
    show([group()]);
    const id = within(tree()).getByRole("treeitem", { name: /^id/ });
    expect(id.textContent).toMatch(/in every sampled object \(2 of 2\)/);
    expect(document.body.textContent).not.toMatch(/\brequired\b/i);
    const address = within(tree()).getByRole("treeitem", { name: /^address/ });
    expect(address.textContent).toMatch(/1 key withheld/);
    expect(within(address).getByText("[REDACTED]")).toBeDefined();
  });

  it("moves with arrows, collapses with Left, expands with Right, jumps with Home and End", () => {
    show([group()]);
    expect(items()).toEqual([
      "response 200",
      "id",
      "nickname",
      "address",
      "city",
      "code",
      "string",
      "integer",
      "tags",
      "[items]",
    ]);
    fireEvent.focus(tree());
    expect(active()).toBe("response 200");
    fireEvent.keyDown(tree(), { key: "ArrowDown" });
    fireEvent.keyDown(tree(), { key: "ArrowDown" });
    fireEvent.keyDown(tree(), { key: "ArrowDown" });
    expect(active()).toBe("address");
    fireEvent.keyDown(tree(), { key: "ArrowLeft" });
    expect(items()).not.toContain("city");
    const address = within(tree()).getByRole("treeitem", { name: /^address/ });
    expect(address.getAttribute("aria-expanded")).toBe("false");
    fireEvent.keyDown(tree(), { key: "ArrowLeft" });
    expect(active()).toBe("response 200");
    fireEvent.keyDown(tree(), { key: "End" });
    expect(active()).toBe("[items]");
    fireEvent.keyDown(tree(), { key: "Home" });
    fireEvent.keyDown(tree(), { key: "ArrowDown" });
    fireEvent.keyDown(tree(), { key: "ArrowDown" });
    fireEvent.keyDown(tree(), { key: "ArrowDown" });
    fireEvent.keyDown(tree(), { key: "ArrowRight" });
    expect(items()).toContain("city");
    fireEvent.keyDown(tree(), { key: "ArrowRight" });
    expect(active()).toBe("city");
    expect(within(tree()).getByRole("treeitem", { name: /^city/ }).getAttribute("aria-level")).toBe(
      "3",
    );
  });

  it("notes a sample limit and nodes not sent", () => {
    show([group({ sampled: { observed: 4871, chosen: 100, parsed: 100 }, omittedNodes: 12 })]);
    expect(document.body.textContent).toMatch(/Sampled 100 of 4,871 bodies/);
    expect(document.body.textContent).toMatch(/12 more nodes not sent \(view limit\)/);
  });

  it("explains why no schema was inferred and offers the bodies", () => {
    const { onShowBodies } = show([
      group({
        status: 500,
        mediaType: safeText("text/html"),
        state: "unavailable",
        note: "automatic schema inference unavailable",
        nodes: [],
        entryIds: [3301, 5877] as never,
        kinds: [{ kind: "html", count: 2 }],
      }),
    ]);
    expect(screen.getByRole("heading", { name: "No schema inferred" })).toBeDefined();
    expect(document.body.textContent).toMatch(
      /Both observed 500 responses are text\/html \(№ 3301, № 5877\)\. A schema is only inferred from JSON samples\./,
    );
    fireEvent.click(screen.getByRole("button", { name: "See the bodies" }));
    expect(onShowBodies).toHaveBeenCalledWith("response");
  });

  it("words the reason for one request body and for bodies that did not parse", () => {
    show([
      group({
        direction: "request",
        status: undefined as never,
        mediaType: safeText("application/x-www-form-urlencoded"),
        state: "unavailable",
        note: "automatic schema inference unavailable",
        bodies: 1,
        entryIds: [2] as never,
        nodes: [],
      }),
    ]);
    expect(document.body.textContent).toMatch(
      /The observed request body is application\/x-www-form-urlencoded \(№ 0002\)\./,
    );
    cleanup();
    show([
      group({
        state: "unavailable",
        note: "no body could be parsed",
        bodies: 3,
        nodes: [],
        entryIds: [4, 5, 6] as never,
      }),
    ]);
    expect(document.body.textContent).toMatch(
      /None of the 3 200 responses could be parsed as JSON/,
    );
  });

  it("switches to the JSON Schema of the tree and copies it", async () => {
    const writeText = vi.fn(() => Promise.resolve());
    Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText } });
    show([group()]);
    fireEvent.click(screen.getByRole("button", { name: "JSON Schema" }));
    const code = screen.getByRole("region", { name: /JSON Schema,/ });
    expect(code.textContent).toMatch(/"nickname"/);
    expect(code.textContent).toMatch(/"oneOf"/);
    fireEvent.click(screen.getByRole("button", { name: "Copy JSON Schema" }));
    expect(writeText).toHaveBeenCalledTimes(1);
    const copied = JSON.parse(String((writeText.mock.calls[0] as unknown[])[0])) as Record<
      string,
      unknown
    >;
    expect(copied).toMatchObject({ type: "object", required: ["id"] });
    await screen.findByText("Copied");
  });
});
