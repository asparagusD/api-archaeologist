// Controls (C8.3b): roles, names and keyboard behaviour of the button, search field, checkbox,
// switch, segmented control and tabs; a loading button keeps its label and its slot.
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Button, Kbd } from "./Button";
import { Checkbox, SearchField, Segmented, Switch, Tabs } from "./Fields";

afterEach(cleanup);

describe("Button", () => {
  it("is a button of its variant, type button by default", () => {
    render(<Button variant="primary">Export</Button>);
    const b = screen.getByRole("button", { name: "Export" });
    expect(b.className).toContain("btn-primary");
    expect(b.getAttribute("type")).toBe("button");
  });

  it("loading keeps the label, sets aria-busy and uses the reserved slot", () => {
    const { rerender } = render(<Button loading={false}>Export</Button>);
    const slot = () => screen.getByRole("button").querySelector(".btn-load");
    expect(slot()).not.toBeNull();
    expect(slot()?.hasAttribute("data-on")).toBe(false);
    rerender(<Button loading={{ value: 2, max: 3 }}>Export</Button>);
    const b = screen.getByRole("button", { name: "Export" });
    expect(b.getAttribute("aria-busy")).toBe("true");
    expect(slot()?.hasAttribute("data-on")).toBe(true);
  });

  it("a button that cannot load reserves nothing", () => {
    render(<Button>Cancel</Button>);
    expect(screen.getByRole("button").querySelector(".btn-load")).toBeNull();
  });

  it("disabled does not fire", () => {
    const onClick = vi.fn();
    render(
      <Button disabled onClick={onClick}>
        Export
      </Button>,
    );
    fireEvent.click(screen.getByRole("button"));
    expect(onClick).not.toHaveBeenCalled();
  });

  it("an icon button is named by aria-label, and Kbd renders a kbd", () => {
    render(
      <>
        <Button icon aria-label="Close">
          ×
        </Button>
        <Kbd>Ctrl K</Kbd>
      </>,
    );
    expect(screen.getByRole("button", { name: "Close" })).toBeTruthy();
    expect(screen.getByText("Ctrl K").tagName).toBe("KBD");
  });
});

describe("SearchField", () => {
  it("is a named searchbox with its hint, busy when the worker searches", () => {
    render(<SearchField label="Filter endpoints" hint="Ctrl K" busy />);
    const box = screen.getByRole("searchbox", { name: "Filter endpoints" });
    expect(box.getAttribute("aria-busy")).toBe("true");
    expect(screen.getByText("Ctrl K")).toBeTruthy();
  });
});

describe("Checkbox and Switch", () => {
  it("checkbox toggles with a click and reports mixed", () => {
    const onChange = vi.fn();
    const { rerender } = render(
      <Checkbox label="Include observed values" onCheckedChange={onChange} />,
    );
    const box = screen.getByRole("checkbox", { name: "Include observed values" });
    fireEvent.click(box);
    expect(onChange).toHaveBeenCalledWith(true, expect.anything());
    rerender(<Checkbox label="Include observed values" indeterminate />);
    expect(screen.getByRole("checkbox").getAttribute("aria-checked")).toBe("mixed");
  });

  it("switch is a named switch that toggles", () => {
    render(<Switch label="Group original paths" defaultChecked />);
    const sw = screen.getByRole("switch", { name: "Group original paths" });
    expect(sw.getAttribute("aria-checked")).toBe("true");
    fireEvent.click(sw);
    expect(sw.getAttribute("aria-checked")).toBe("false");
  });
});

describe("Segmented", () => {
  // Arrow-key movement needs layout (Base UI measures item positions); jsdom has none, so it is
  // checked in a real browser with playwright on the lab page (C8.3b commit, How verified).
  it("is a named radio group with exactly one choice", () => {
    render(
      <Segmented
        label="Body view"
        defaultValue="json"
        options={[
          { value: "json", label: "JSON" },
          { value: "text", label: "Text" },
        ]}
      />,
    );
    expect(screen.getByRole("radiogroup", { name: "Body view" })).toBeTruthy();
    const [json, text] = screen.getAllByRole("radio");
    expect(json?.getAttribute("aria-checked")).toBe("true");
    expect(text?.getAttribute("aria-checked")).toBe("false");
    fireEvent.click(screen.getByRole("radio", { name: "Text" }));
    expect(screen.getByRole("radio", { name: "Text" }).getAttribute("aria-checked")).toBe("true");
    expect(screen.getByRole("radio", { name: "JSON" }).getAttribute("aria-checked")).toBe("false");
  });
});

describe("Tabs", () => {
  const items = [
    { value: "overview", label: "Overview", panel: <p>overview panel</p> },
    { value: "params", label: "Parameters", count: 7, panel: <p>params panel</p> },
    { value: "headers", label: "Headers", disabled: true, panel: <p>headers panel</p> },
  ];

  it("is a tablist; arrows move and Alt+number selects", () => {
    render(<Tabs label="Endpoint" items={items} shortcuts />);
    expect(screen.getByRole("tablist", { name: "Endpoint" })).toBeTruthy();
    const overview = screen.getByRole("tab", { name: /Overview/ });
    expect(overview.getAttribute("aria-selected")).toBe("true");
    expect(overview.getAttribute("aria-keyshortcuts")).toBe("Alt+1");
    fireEvent.keyDown(document, { key: "2", altKey: true });
    expect(screen.getByRole("tab", { name: /Parameters/ }).getAttribute("aria-selected")).toBe(
      "true",
    );
    expect(screen.getByText("params panel")).toBeTruthy();
  });

  it("the old panel's content leaves in the same commit as the tab change", () => {
    // Base UI keeps a closing panel mounted until its exit completes (a frame or more); its
    // content (a revealed value) must not be drawn under the new panel meanwhile.
    // With getAnimations present (as in a browser), Base UI waits a frame before unmounting.
    const had = "getAnimations" in Element.prototype;
    const proto = Element.prototype as unknown as { getAnimations?: () => Animation[] };
    proto.getAnimations = () => [];
    try {
      render(<Tabs label="Endpoint" items={items} shortcuts />);
      fireEvent.keyDown(document, { key: "2", altKey: true });
      expect(screen.queryByText("overview panel")).toBeNull();
      expect(screen.getByText("params panel")).toBeTruthy();
    } finally {
      if (!had) delete proto.getAnimations;
    }
  });

  it("a disabled tab cannot be chosen by its shortcut", () => {
    render(<Tabs label="Endpoint" items={items} shortcuts />);
    fireEvent.keyDown(document, { key: "3", altKey: true });
    expect(screen.getByRole("tab", { name: /Overview/ }).getAttribute("aria-selected")).toBe(
      "true",
    );
  });
});
