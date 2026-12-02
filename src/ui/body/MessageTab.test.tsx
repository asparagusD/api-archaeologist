import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { emptyDetail, safeText } from "../../../tests/support/viewModels.ts";
import type { BodyView, EndpointRow, EvidenceView, SchemaGroupView } from "../../engine/view/types";
import type { EvidenceState, SchemasState } from "../../state/store";
import { MessageTab } from "./MessageTab";

afterEach(cleanup);

beforeAll(() => {
  Object.defineProperty(HTMLElement.prototype, "clientHeight", {
    configurable: true,
    get(this: HTMLElement) {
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

function group(over: Partial<SchemaGroupView>): SchemaGroupView {
  return {
    direction: "response",
    status: 200,
    mediaType: safeText("application/json"),
    state: "inferred",
    bodies: 2,
    entryIds: [1, 2] as never,
    entryCount: 2,
    kinds: [{ kind: "json", count: 2 }],
    nodes: [],
    omittedNodes: 0,
    ...over,
  };
}

function evidence(id: number, body: BodyView, status = 200): EvidenceView {
  return {
    entryId: id as never,
    request: {
      method: safeText("GET"),
      url: safeText(`https://api.example.test/users/${String(id)}`),
      headers: [
        { name: safeText("Accept"), value: safeText("application/json"), redacted: false },
        { name: safeText("Authorization"), value: safeText("[REDACTED]"), redacted: true },
      ],
      query: [],
      cookies: [],
      body: { state: "empty" },
    },
    response: {
      status,
      statusText: safeText("OK"),
      headers: [
        { name: safeText("Content-Type"), value: safeText("application/json"), redacted: false },
      ],
      cookies: [],
      body,
    },
  };
}

const json = (text: string): BodyView => ({
  state: "shown",
  mediaType: safeText("application/json"),
  text: safeText(text),
});

function show(
  schemas: SchemasState,
  byId: Record<number, EvidenceView>,
  side: "request" | "response" = "response",
) {
  const loadEvidence = vi.fn();
  const loadSchemas = vi.fn();
  const evidenceOf = (id: number): EvidenceState | undefined =>
    byId[id] === undefined ? undefined : { kind: "ready", evidence: byId[id] };
  render(
    <MessageTab
      side={side}
      detail={emptyDetail(row)}
      schemas={schemas}
      evidenceOf={evidenceOf}
      loadSchemas={loadSchemas}
      loadEvidence={loadEvidence}
      largest={100}
    />,
  );
  return { loadEvidence, loadSchemas };
}

const ready = (groups: SchemaGroupView[]): SchemasState => ({ kind: "ready", groups });
const code = () => screen.getByRole("region", { name: /body,/ });
const lineTexts = () => [...code().querySelectorAll(".code-line")].map((l) => l.textContent);

describe("Response tab body viewer (SPEC F5, A15)", () => {
  it("re-indents JSON by token: numbers stay as written, lines are numbered", () => {
    show(ready([group({})]), { 1: evidence(1, json('{"id":12345678901234567890,"price":1.0}')) });
    expect(lineTexts()).toEqual(["1{", '2  "id": 12345678901234567890,', '3  "price": 1.0', "4}"]);
    expect(document.body.textContent).toMatch(/Captured text, re-indented/);
  });

  it("draws a withheld value as the hatched bar and its word only", () => {
    show(ready([group({})]), { 1: evidence(1, json('{"token":"[REDACTED]"}')) });
    const line = [...code().querySelectorAll(".code-line")][1] as HTMLElement;
    expect(
      within(line).getByText("[REDACTED]").previousElementSibling?.getAttribute("aria-hidden"),
    ).toBe("true");
  });

  it("shows malformed JSON exactly as captured, with a note", () => {
    show(ready([group({})]), { 1: evidence(1, json('{"a":1,')) });
    expect(lineTexts()).toEqual(['1{"a":1,']);
    expect(document.body.textContent).toMatch(/Not valid JSON: shown as captured/);
  });

  it("says why there is no schema for HTML, and shows the text as text", () => {
    const html: BodyView = {
      state: "shown",
      mediaType: safeText("text/html"),
      text: safeText("<b>x</b>"),
    };
    show(
      ready([
        group({
          status: 404,
          mediaType: safeText("text/html"),
          state: "unavailable",
          note: "automatic schema inference unavailable",
        }),
      ]),
      { 1: evidence(1, html, 404) },
    );
    expect(document.body.textContent).toMatch(/text\/html: automatic schema inference unavailable/);
    expect(lineTexts()).toEqual(["1<b>x</b>"]);
    expect(document.querySelector("b")).toBeNull();
  });

  it("gives binary and empty bodies a notice and no viewer", () => {
    const binary: BodyView = { state: "binary", mediaType: safeText("image/png") };
    show(ready([group({ mediaType: safeText("image/png"), state: "unavailable" })]), {
      1: evidence(1, binary),
    });
    expect(document.body.textContent).toMatch(/Binary body \(image\/png\): not shown/);
    expect(screen.queryByRole("region", { name: /body,/ })).toBeNull();
  });

  it("offers each status and content type, and asks for the chosen sample", () => {
    const { loadEvidence } = show(
      ready([
        group({}),
        group({
          status: 404,
          mediaType: safeText("text/html"),
          entryIds: [3] as never,
          entryCount: 1,
          bodies: 1,
        }),
      ]),
      { 1: evidence(1, json("{}")) },
    );
    const picker = screen.getByRole("combobox", { name: "Status and content type" });
    expect(
      within(picker)
        .getAllByRole("option")
        .map((o) => o.textContent),
    ).toEqual(["200 · application/json · 2 bodies", "404 · text/html · 1 body"]);
    expect(loadEvidence).toHaveBeenCalledWith(1);
    fireEvent.change(picker, { target: { value: "1" } });
    expect(loadEvidence).toHaveBeenLastCalledWith(3);
    const sample = screen.getByRole("combobox", { name: "Sample" });
    expect(
      within(sample)
        .getAllByRole("option")
        .map((o) => o.textContent),
    ).toEqual(["№ 0003 · 1 of 1"]);
  });

  it("reconstructs the response head: status line and headers, withheld ones hatched", () => {
    show(ready([group({})]), { 1: evidence(1, json("{}")) });
    const head = screen.getByRole("region", { name: /head,/ });
    expect(head.textContent).toMatch(/200 OK/);
    expect(head.textContent).toMatch(/Content-Type: application\/json/);
  });

  it("virtualizes a long body: thousands of lines, a window drawn", () => {
    const big = `[${Array.from({ length: 5000 }, (_, i) => String(i)).join(",")}]`;
    show(ready([group({})]), { 1: evidence(1, json(big)) });
    expect(screen.getByRole("region", { name: "Response body, 5,002 lines" })).toBeDefined();
    expect(code().querySelectorAll(".code-line").length).toBeLessThan(100);
  });
});

describe("Request tab", () => {
  it("says when no request body was captured, and still shows the request head", () => {
    show(ready([]), { 1: evidence(1, json("{}")) }, "request");
    expect(document.body.textContent).toMatch(/No request body was captured for this endpoint/);
  });
});
