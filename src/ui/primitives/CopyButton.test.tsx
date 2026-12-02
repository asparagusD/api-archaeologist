import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { COPIED_MS } from "../../motion/timing";
import { CopyButton } from "./CopyButton";

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe("CopyButton (C10.4d)", () => {
  it("confirms only after the write, for 1.5 s; a second copy restarts the 1.5 s", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    let settle: () => void = () => undefined;
    const write = vi.fn(() => new Promise<void>((r) => (settle = r)));
    render(<CopyButton label="Copy JSON Schema" text={() => "{}"} write={write} />);
    const button = screen.getByRole("button", { name: "Copy JSON Schema" });
    fireEvent.click(button);
    expect(write).toHaveBeenCalledWith("{}");
    expect(button.textContent).toBe("Copy");
    await act(async () => {
      settle();
      await Promise.resolve();
    });
    expect(button.textContent).toBe("Copied");
    expect(button.hasAttribute("data-copied")).toBe(true);
    await act(async () => {
      vi.advanceTimersByTime(COPIED_MS - 100);
      fireEvent.click(button);
      settle();
      await Promise.resolve();
    });
    await act(async () => {
      vi.advanceTimersByTime(COPIED_MS - 1);
      await Promise.resolve();
    });
    expect(button.textContent).toBe("Copied");
    await act(async () => {
      vi.advanceTimersByTime(1);
      await Promise.resolve();
    });
    expect(button.textContent).toBe("Copy");
    expect(button.hasAttribute("data-copied")).toBe(false);
  });
});
