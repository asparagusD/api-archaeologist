// Line-grammar components and data marks (C8.3a): each evidence level maps to its line style,
// withheld is always the hatch with [REDACTED], and the pie, find number, chips, status bar and
// progress render the exact rules from the handoff with text alternatives.
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import type { EvidenceLevel } from "../../engine/view/types";
import { EvidenceChip, MethodLabel, StatusDigits, TrafficChip, statusClassOf } from "./Chips";
import { Evidence, Withheld, grammarClass, lineStyleFor } from "./Evidence";
import { FindNumber, padFind } from "./FindNumber";
import { PresencePie, pieFraction } from "./PresencePie";
import { PathText, TemplatePath } from "../sidebar/TemplatePath";
import { Progress } from "./Progress";
import { StatusBar, statusReadout } from "./StatusBar";

afterEach(cleanup);

const LEVELS: [EvidenceLevel, string][] = [
  ["Observed once", "observed"],
  ["Observed multiple times", "observed"],
  ["Inferred from multiple samples", "inferred"],
  ["Uncertain", "uncertain"],
];

describe("evidence wrappers", () => {
  it.each(LEVELS)("%s is drawn %s", (level, style) => {
    expect(lineStyleFor(level)).toBe(style);
    const { container } = render(<Evidence level={level}>{"{id}"}</Evidence>);
    const mark = container.firstElementChild;
    expect(mark?.className).toBe(`g-underline g-${style}`);
    expect(mark?.textContent).toBe("{id}");
  });

  it("frames content when asked, still by level", () => {
    expect(grammarClass("Uncertain", "frame")).toBe("g-frame g-uncertain");
    const { container } = render(
      <Evidence level="Inferred from multiple samples" shape="frame">
        x
      </Evidence>,
    );
    expect(container.firstElementChild?.className).toBe("g-frame g-inferred");
  });

  it("withheld always reads [REDACTED] and takes no value", () => {
    render(<Withheld />);
    expect(screen.getByText("[REDACTED]")).toBeTruthy();
    // @ts-expect-error -- Withheld has no children prop: a raw value cannot be placed inside it.
    const bad = <Withheld>secret</Withheld>;
    expect(bad).toBeTruthy();
  });
});

describe("chips", () => {
  it.each(LEVELS)("evidence chip for %s shows the words in its own frame", (level, style) => {
    const { container } = render(<EvidenceChip level={level} />);
    expect(container.textContent).toBe(level);
    expect(container.firstElementChild?.className).toContain(`g-frame g-${style}`);
  });

  it("traffic-class chips are always dashed (an inference)", () => {
    const { container } = render(<TrafficChip cls="static-asset" />);
    expect(container.textContent).toBe("static asset");
    expect(container.firstElementChild?.className).toContain("g-inferred");
  });

  it("methods: known words get their style, unknown ones stay plain", () => {
    const { container } = render(
      <>
        <MethodLabel method="PATCH" />
        <MethodLabel method="PROPFIND" />
      </>,
    );
    const [patch, other] = [...container.children];
    expect(patch?.className).toBe("method method-patch");
    expect(other?.className).toBe("method method-other");
    expect(other?.textContent).toBe("PROPFIND");
  });

  it("status digits list each class once, in order", () => {
    expect(statusClassOf(404)).toBe(4);
    expect(statusClassOf(0)).toBeNull();
    render(<StatusDigits statuses={[500, 200, 404, 201]} />);
    expect(screen.getByLabelText("status classes 2xx, 4xx, 5xx").textContent).toBe("245");
  });
});

describe("presence pie", () => {
  it("is full only at k = n and capped at 94% below it", () => {
    expect(pieFraction(5, 5)).toBe(1);
    expect(pieFraction(4999, 5000)).toBe(0.94);
    expect(pieFraction(1, 4)).toBe(0.25);
    expect(pieFraction(0, 4)).toBe(0);
  });

  it("says k of n in words and shows the count", () => {
    render(<PresencePie k={3112} n={5000} />);
    const pie = screen.getByRole("img", { name: "present in 3,112 of 5,000 samples" });
    expect(pie.textContent).toBe("3,112/5,000");
    expect(pie.querySelector(".pie-ring")?.getAttribute("stroke-dasharray")).toBeNull();
  });

  it("draws a dotted ring when seen in exactly one sample", () => {
    render(<PresencePie k={1} n={5000} />);
    const ring = screen.getByRole("img").querySelector(".pie-ring");
    expect(ring?.getAttribute("stroke-dasharray")).toBe("1 2");
  });

  it("one sample of one: the count alone, no pie (G6, ADR-0037)", () => {
    // A disc in a dotted ring read as a sunburst at 12 px, and an empty ring as "absent"
    // (G6 sign-off, second opinion): one sample has no share to draw.
    const { container } = render(<PresencePie k={1} n={1} size="sm" noun="requests" />);
    expect(container.querySelector("svg")).toBeNull();
    expect(container.textContent).toBe("1/1");
  });

  it("a share of zero stays a solid empty ring", () => {
    render(<PresencePie k={0} n={4} />);
    const pie = screen.getByRole("img", { name: "present in 0 of 4 samples" });
    expect(pie.querySelector(".pie-wedge")).toBeNull();
    expect(pie.querySelector(".pie-ring")?.getAttribute("stroke-dasharray")).toBeNull();
  });

  it("one sample of many keeps its small wedge inside the dotted ring", () => {
    render(<PresencePie k={1} n={2} size="sm" />);
    const svg = screen.getByRole("img").querySelector("svg");
    expect(svg?.querySelector(".pie-wedge")).not.toBeNull();
  });

  it("with no real whole shows only the count, no pie", () => {
    const { container } = render(<PresencePie k={3} n={0} />);
    expect(container.querySelector("svg")).toBeNull();
    expect(container.textContent).toBe("3/0");
  });
});

describe("find number", () => {
  it("pads to the capture's largest number, at least 4 digits", () => {
    expect(padFind(142, 900)).toBe("0142");
    expect(padFind(17, 12345)).toBe("00017");
    render(<FindNumber value={17} largest={6398} to={6398} />);
    expect(screen.getByTitle("find numbers 17 to 6398").textContent).toBe("№ 0017–6398");
  });
});

describe("status bar and progress", () => {
  it("spells out every status and splits the bar by class in exact proportion", () => {
    const counts = [
      { status: 500, count: 1 },
      { status: 200, count: 44 },
      { status: 404, count: 3 },
    ];
    expect(statusReadout(counts)).toBe("200 ×44 · 404 ×3 · 500 ×1");
    render(<StatusBar counts={counts} />);
    const bar = screen.getByRole("img", { name: "statuses: 200 ×44 · 404 ×3 · 500 ×1" });
    const grow = [...bar.children].map((s) => (s as HTMLElement).style.flexGrow);
    expect(grow).toEqual(["44", "3", "1"]);
  });

  it("progress is determinate, clamped and named", () => {
    render(<Progress value={1240} max={3400} label="entries read" />);
    const p = screen.getByRole("progressbar", { name: "entries read" });
    expect(p.getAttribute("aria-valuenow")).toBe("1240");
    expect(p.getAttribute("aria-valuemax")).toBe("3400");
  });
});

// Path text draws the engine's withheld placeholders as Withheld marks (C10.7i).
describe("TemplatePath withheld values", () => {
  it("hatches [REDACTED] and REDACTED-<n> inside a literal segment, keeping the rest", () => {
    const { container } = render(
      <TemplatePath
        template="/accounts/REDACTED-1;jsessionid=[REDACTED]/ctrl"
        level="Observed multiple times"
      />,
    );
    const marks = [...container.querySelectorAll(".g-withheld")];
    expect(marks.map((m) => m.querySelector(".g-withheld-text")?.textContent)).toEqual([
      "REDACTED-1",
      "[REDACTED]",
    ]);
    expect(marks.every((m) => m.querySelector(".g-hatch") !== null)).toBe(true);
    expect(container.textContent).toBe("/accounts/REDACTED-1;jsessionid=[REDACTED]/ctrl");
  });

  it("leaves a path with no withheld value as plain text", () => {
    const { container } = render(<TemplatePath template="/users/me" level="Observed once" />);
    expect(container.querySelector(".g-withheld")).toBeNull();
    expect(container.textContent).toBe("/users/me");
  });

  it("draws an original path's withheld values the same way (Overview, Evidence)", () => {
    const { container } = render(<PathText text="/a/[REDACTED]?q=REDACTED-2" />);
    expect(container.querySelectorAll(".g-withheld")).toHaveLength(2);
    expect(container.textContent).toBe("/a/[REDACTED]?q=REDACTED-2");
  });
});
