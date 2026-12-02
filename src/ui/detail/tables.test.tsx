import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { emptyDetail, safeText } from "../../../tests/support/viewModels.ts";
import type {
  ClaimView,
  EndpointDetail,
  EndpointRow,
  EvidenceLevel,
  ParameterView,
} from "../../engine/view/types";
import { HeadersTab } from "./HeadersTab";
import { ParametersTab } from "./ParametersTab";

afterEach(cleanup);

const row: EndpointRow = {
  id: "u",
  method: safeText("GET"),
  template: safeText("/users/{id}"),
  origin: safeText("https://api.example.test:443"),
  requestCount: 5000,
  statuses: [200],
  normalized: true,
  templateLevel: "Inferred from multiple samples",
  trafficClass: "api",
  hidden: false,
  searchText: [],
  searchTruncated: false,
  dynamicSegments: [],
};

const claim = (level: EvidenceLevel, first: number, support = 5000): ClaimView => ({
  level,
  kind: level.startsWith("Observed") ? "observed" : "inferred",
  support,
  outOf: 5000,
  limits: [],
  entryIds: [first as never],
  entryCount: support,
});

function param(
  location: ParameterView["location"],
  name: string,
  over: Partial<ParameterView> = {},
): ParameterView {
  return {
    location,
    name: safeText(name),
    nameClaim: claim("Observed multiple times", 17),
    values: [{ text: safeText("x"), count: 1, redacted: false }],
    moreValues: 0,
    type: "string",
    typeClaim: claim("Inferred from multiple samples", 17),
    seenIn: 5000,
    of: 5000,
    ...over,
  };
}

const values = (...texts: string[]) =>
  texts.map((t) => ({ text: safeText(t), count: 1, redacted: false }));
const withheld = { text: safeText("[REDACTED]"), count: 5000, redacted: true };

function detail(over: Partial<EndpointDetail> = {}): EndpointDetail {
  return {
    ...emptyDetail(row),
    parameters: [
      param("path", "id", {
        type: "integer",
        values: values("1042", "2210", "77"),
        moreValues: 4209,
      }),
      param("query", "include", { seenIn: 3112, nameClaim: claim("Observed multiple times", 19) }),
      param("query", "debug", {
        seenIn: 1,
        typeClaim: claim("Uncertain", 391, 1),
        nameClaim: claim("Observed once", 391, 1),
      }),
      param("header", "X-Client-Version", { group: "application" }),
      param("header", "Accept-Language", { group: "standard", seenIn: 4988 }),
      param("header", "Authorization", { group: "standard", values: [withheld] }),
    ],
    responseHeaders: [
      param("header", "ETag", { values: values('W/"a1f0"') }),
      param("header", "Set-Cookie", { seenIn: 212, values: [withheld] }),
    ],
    auth: { authorizationSeen: 5000, cookieSeen: 0, of: 5000 },
    ...over,
  };
}

/** Body rows with cells (group headings have none), as cell texts. */
const bodyRows = (table: HTMLElement) =>
  within(table)
    .getAllByRole("row")
    .filter((r) => within(r).queryAllByRole("cell").length > 0)
    .map((r) =>
      within(r)
        .getAllByRole("cell")
        .map((c) => c.textContent),
    );
/** Parameters: In, Name, …; Headers: Name, … */
const names = (table: HTMLElement) =>
  bodyRows(table).map((cells) =>
    table.getAttribute("aria-label") === "Parameters" ? cells[1] : cells[0],
  );

describe("Parameters tab (SPEC F4, handoff S03b)", () => {
  it("is one table of path, query and application headers; browser-set headers fold away", () => {
    render(<ParametersTab detail={detail()} largest={6431} />);
    const table = screen.getByRole("table", { name: "Parameters" });
    expect(names(table)).toEqual(["id", "include", "debug", "X-Client-Version"]);
    const fold = screen.getByRole("button", { name: /1 header set by the browser/ });
    expect(fold.getAttribute("aria-expanded")).toBe("false");
    fireEvent.click(fold);
    expect(names(table)).toContain("Accept-Language");
  });

  it("reports Authorization as A8 says: a note with k of n, not a parameter row", () => {
    render(<ParametersTab detail={detail()} largest={6431} />);
    expect(document.body.textContent).toMatch(
      /Authorization header observed on 5,000 of 5,000 requests\. Reported, not modelled as a parameter/,
    );
    fireEvent.click(screen.getByRole("button", { name: /set by the browser/ }));
    expect(names(screen.getByRole("table", { name: "Parameters" }))).not.toContain("Authorization");
  });

  it("draws presence as a pie with k of n", () => {
    render(<ParametersTab detail={detail()} largest={6431} />);
    expect(screen.getByRole("img", { name: "present in 3,112 of 5,000 requests" })).toBeDefined();
    expect(screen.getByRole("img", { name: "present in 1 of 5,000 requests" })).toBeDefined();
  });

  it("draws the type through its evidence level, and the row's level in words", () => {
    render(<ParametersTab detail={detail()} largest={6431} />);
    const table = screen.getByRole("table", { name: "Parameters" });
    const debug = within(table).getByRole("row", { name: /debug/ });
    expect(debug.querySelector("[data-level]")?.getAttribute("data-level")).toBe("Uncertain");
    expect(within(debug).getByText("Uncertain")).toBeDefined();
    expect(debug.textContent).toContain("№ 0391");
  });

  it("shows three values, then expands the rest in place and counts what was not sent", () => {
    render(<ParametersTab detail={detail()} largest={6431} />);
    const more = screen.getByRole("button", { name: "and 4,209 more values" });
    expect(more.getAttribute("aria-expanded")).toBe("false");
    fireEvent.click(more);
    expect(document.body.textContent).toMatch(/4,209 more not listed \(value limit\)/);
    // The toggle stays where it was, so focus has somewhere to stay.
    const fewer = screen.getByRole("button", { name: "show fewer" });
    expect(fewer.getAttribute("aria-expanded")).toBe("true");
    fireEvent.click(fewer);
    expect(screen.getByRole("button", { name: "and 4,209 more values" })).toBeDefined();
  });

  it("sorts by any column, both ways, and says so in aria-sort", () => {
    render(<ParametersTab detail={detail()} largest={6431} />);
    const table = screen.getByRole("table", { name: "Parameters" });
    const header = (n: string) => within(table).getByRole("columnheader", { name: new RegExp(n) });
    const sortBy = (n: string) => fireEvent.click(within(header(n)).getByRole("button"));
    sortBy("Name");
    expect(header("Name").getAttribute("aria-sort")).toBe("ascending");
    expect(names(table)).toEqual(["debug", "id", "include", "X-Client-Version"]);
    sortBy("Name");
    expect(header("Name").getAttribute("aria-sort")).toBe("descending");
    expect(names(table)).toEqual(["X-Client-Version", "include", "id", "debug"]);
    sortBy("Presence");
    expect(names(table)).toEqual(["debug", "include", "id", "X-Client-Version"]);
    expect(header("Name").getAttribute("aria-sort")).toBe("none");
    sortBy("First");
    expect(names(table)[0]).toBe("id");
  });

  it("names each column on its header and cells, so a compact layout can drop one (M01)", () => {
    render(<ParametersTab detail={detail()} largest={6431} />);
    const table = screen.getByRole("table", { name: "Parameters" });
    const first = within(table).getByRole("columnheader", { name: /First/ });
    expect(first.getAttribute("data-col")).toBe("first");
    const debug = within(table).getByRole("row", { name: /debug/ });
    expect(debug.querySelectorAll('td[data-col="first"]')).toHaveLength(1);
  });
});

describe("Headers tab (handoff S03c)", () => {
  it("lists request and response header names with presence, grouped, withheld as hatches", () => {
    render(<HeadersTab detail={detail()} largest={6431} />);
    const request = screen.getByRole("table", { name: "Request headers" });
    expect(names(request)).toEqual(["X-Client-Version", "Accept-Language", "Authorization"]);
    expect(within(request).getByText("Set by the browser (inferred)")).toBeDefined();
    const response = screen.getByRole("table", { name: "Response headers" });
    expect(names(response)).toEqual(["ETag", "Set-Cookie"]);
    const cookie = within(response).getByRole("row", { name: /Set-Cookie/ });
    // The Withheld component: a decorative hatch beside the word [REDACTED].
    const word = within(cookie).getByText("[REDACTED]");
    expect(word.previousElementSibling?.getAttribute("aria-hidden")).toBe("true");
    expect(
      within(cookie).getByRole("img", { name: "present in 212 of 5,000 requests" }),
    ).toBeDefined();
  });

  it("renders a withheld value only as the hatch and [REDACTED], never as other text", () => {
    render(<HeadersTab detail={detail()} largest={6431} />);
    const request = screen.getByRole("table", { name: "Request headers" });
    const auth = within(request).getByRole("row", { name: /Authorization/ });
    const valueCell = within(auth).getAllByRole("cell")[2] as HTMLElement;
    expect(valueCell.textContent).toBe("[REDACTED]");
  });

  it("says when no response headers were captured", () => {
    render(<HeadersTab detail={detail({ responseHeaders: [] })} largest={6431} />);
    expect(screen.queryByRole("table", { name: "Response headers" })).toBeNull();
    expect(document.body.textContent).toMatch(/No response header was captured for this endpoint/);
  });
});
