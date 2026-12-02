import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { KeyPage, KeySummary } from "./Key";

afterEach(cleanup);

const LEVELS = [
  "Observed once",
  "Observed multiple times",
  "Inferred from multiple samples",
  "Uncertain",
];

describe("the Key (C9.9a, handoff S05a, S05b)", () => {
  it("the popover names the four line styles, the pie and the find number, each with a sample", () => {
    const onFull = vi.fn();
    const onStrip = vi.fn();
    render(<KeySummary stripShown onFullReference={onFull} onToggleStrip={onStrip} />);
    const list = screen.getByRole("list", { name: "Line styles and marks" });
    const items = within(list).getAllByRole("listitem");
    expect(items.map((li) => li.querySelector("strong")?.textContent)).toEqual([
      "Observed",
      "Inferred",
      "Withheld",
      "Uncertain",
      "Present in k/n samples",
      "Find number",
    ]);
    expect(items.every((li) => li.querySelector(".key-sample") !== null)).toBe(true);
    fireEvent.click(screen.getByRole("button", { name: "Full reference" }));
    expect(onFull).toHaveBeenCalledOnce();
    fireEvent.click(screen.getByRole("button", { name: "Hide the Key strip" }));
    expect(onStrip).toHaveBeenCalledOnce();
  });

  it("the reference page shows each line style on a live example drawn by the grammar", () => {
    render(<KeyPage onClose={vi.fn()} />);
    const styles = screen.getByRole("table", { name: "Line styles" });
    const rows = within(styles).getAllByRole("row").slice(1);
    expect(rows.map((r) => r.querySelector("th")?.textContent)).toEqual([
      "Observed",
      "Inferred",
      "Withheld",
      "Uncertain",
    ]);
    expect(rows[0]?.querySelector("[data-level='Observed multiple times']")).not.toBeNull();
    expect(rows[1]?.querySelector("[data-level='Inferred from multiple samples']")).not.toBeNull();
    expect(rows[2]?.querySelector(".key-example")?.textContent).toContain("[REDACTED]");
    expect(rows[3]?.querySelector("[data-level='Uncertain']")).not.toBeNull();
  });

  it("lists the four Feature 7 evidence levels in their exact words and conditions", () => {
    render(<KeyPage onClose={vi.fn()} />);
    const levels = screen.getByRole("table", { name: "Evidence levels" });
    const names = within(levels)
      .getAllByRole("rowheader")
      .map((h) => h.textContent);
    expect(names).toEqual(LEVELS);
    expect(levels.textContent).toMatch(/exactly one entry/);
    expect(levels.textContent).toMatch(/two or more samples, with no conflicts and no limits/);
  });

  it("shows presence pies, a find number, methods, status and traffic classes as live samples", () => {
    render(<KeyPage onClose={vi.fn()} />);
    const presence = screen.getByRole("region", { name: "Presence" });
    expect(presence.querySelectorAll(".pie").length).toBe(5);
    expect(screen.getByRole("region", { name: "Find number" }).textContent).toMatch(/№ 0142/);
    expect(screen.getByRole("region", { name: "Status classes" }).textContent).toMatch(/2xx/);
    expect(screen.getByRole("region", { name: "Traffic classes" }).textContent).toMatch(
      /unsupported/,
    );
  });

  it("closes with Back and with Escape", () => {
    const onClose = vi.fn();
    render(<KeyPage onClose={onClose} />);
    fireEvent.click(screen.getByRole("button", { name: "Back" }));
    fireEvent.keyDown(screen.getByRole("region", { name: "Key" }), { key: "Escape" });
    expect(onClose).toHaveBeenCalledTimes(2);
  });
});
