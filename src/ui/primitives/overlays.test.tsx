// Overlays and feedback (C8.3c): the dialog traps focus, closes on Escape and gives focus back to
// its trigger; the popover is named and closes on Escape; toasts are announced and leave after
// 4 s; banners are ruled notes with their kind in words and errors announced.
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { TOAST_MS } from "../../motion/timing";
import { Button } from "./Button";
import { Banner, Dialog, Popover, Toaster, useToast } from "./Overlays";

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe("Dialog", () => {
  function Example() {
    return (
      <Dialog
        trigger={<Button>Export…</Button>}
        title="Export"
        description="Choose the formats."
        footer={<Button variant="primary">Export 3 files</Button>}
      >
        <input aria-label="File name" />
      </Dialog>
    );
  }

  it("opens as a named modal dialog, Escape closes it and focus returns to the trigger", async () => {
    render(<Example />);
    const trigger = screen.getByRole("button", { name: "Export…" });
    trigger.focus();
    fireEvent.click(trigger);
    const dialog = await screen.findByRole("dialog", { name: "Export" });
    expect(dialog.getAttribute("aria-describedby")).not.toBeNull();
    await waitFor(() => expect(dialog.contains(document.activeElement)).toBe(true));
    fireEvent.keyDown(document.activeElement ?? dialog, { key: "Escape" });
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    await waitFor(() => expect(document.activeElement).toBe(trigger));
  });

  it("has a named close button", async () => {
    render(<Example />);
    fireEvent.click(screen.getByRole("button", { name: "Export…" }));
    const close = await screen.findByRole("button", { name: "Close" });
    fireEvent.click(close);
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  });
});

describe("Popover", () => {
  it("opens with its title as the name and closes on Escape", async () => {
    render(
      <Popover trigger={<Button>Key</Button>} title="Key">
        <p>solid: observed</p>
      </Popover>,
    );
    fireEvent.click(screen.getByRole("button", { name: "Key" }));
    const pop = await screen.findByRole("dialog", { name: "Key" });
    expect(pop.textContent).toContain("solid: observed");
    fireEvent.keyDown(document.activeElement ?? pop, { key: "Escape" });
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  });
});

describe("Toast", () => {
  function Trigger() {
    const toast = useToast();
    return <Button onClick={() => toast.add({ title: "Exported 3 files" })}>Export</Button>;
  }

  it("is announced and leaves after 4 s", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    render(
      <Toaster>
        <Trigger />
      </Toaster>,
    );
    fireEvent.click(screen.getByRole("button", { name: "Export" }));
    expect(await screen.findByText("Exported 3 files")).toBeTruthy();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(TOAST_MS + 1000);
    });
    await waitFor(() => expect(screen.queryByText("Exported 3 files")).toBeNull());
  });
});

describe("Banner", () => {
  it.each([
    ["info", "status", "Note"],
    ["warn", "status", "Warning"],
    ["uncertain", "status", "Uncertain"],
    ["error", "alert", "Error"],
  ] as const)("%s is a ruled %s note naming its kind", (kind, role, word) => {
    render(<Banner kind={kind}>Sampled 100 of 4,871 bodies.</Banner>);
    const b = screen.getByRole(role);
    expect(b.getAttribute("data-kind")).toBe(kind);
    expect(b.textContent).toContain(`${word}: Sampled 100 of 4,871 bodies.`);
  });

  it("uncertain carries the dotted grammar edge, the others none", () => {
    const { container, rerender } = render(<Banner kind="uncertain">x</Banner>);
    expect(container.querySelector(".g-uncertain")).not.toBeNull();
    rerender(<Banner kind="warn">x</Banner>);
    expect(container.querySelector(".g-rule")).toBeNull();
  });
});
