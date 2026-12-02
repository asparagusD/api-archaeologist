import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { FieldRef, RevealedValue } from "../../engine/view/types";
import { RevealContext, type RevealSettings } from "./RevealContext";
import { RevealValue } from "./RevealValue";

const CANARY = "CANARY-shown-on-purpose";
const AUTH: FieldRef = { location: "request.header", index: 1 };

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

function setup(over: Partial<RevealSettings> = {}) {
  const reveal = vi.fn(() => Promise.resolve(CANARY as unknown as RevealedValue));
  const settings = (o: Partial<RevealSettings>): RevealSettings => ({
    reveal,
    holdMs: 600,
    autoHideSeconds: 10,
    epoch: "1:a",
    revealCount: 0,
    ...over,
    ...o,
  });
  const ui = (o: Partial<RevealSettings> = {}) => (
    <RevealContext.Provider value={settings(o)}>
      <RevealValue entryId={3} field={AUTH} />
    </RevealContext.Provider>
  );
  const view = render(ui());
  const bar = () => screen.getByRole("button", { name: /reveal original value/i });
  return { reveal, bar, rerender: (o: Partial<RevealSettings>) => view.rerender(ui(o)) };
}

/** Lets the reveal promise settle inside act. */
const settle = () =>
  act(async () => {
    await Promise.resolve();
    await Promise.resolve();
  });

async function holdToReveal(bar: HTMLElement) {
  fireEvent.pointerDown(bar, { button: 0, pointerId: 1 });
  act(() => {
    vi.advanceTimersByTime(600);
  });
  await settle();
}

describe("reveal of one withheld value (C9.7b, SPEC §5.3)", () => {
  it("a short press reveals nothing and asks for nothing", () => {
    const { reveal, bar } = setup();
    fireEvent.pointerDown(bar(), { button: 0, pointerId: 1 });
    act(() => {
      vi.advanceTimersByTime(300);
    });
    fireEvent.pointerUp(bar(), { pointerId: 1 });
    fireEvent.click(bar(), { detail: 1 });
    act(() => {
      vi.advanceTimersByTime(1_000);
    });
    expect(reveal).not.toHaveBeenCalled();
    expect(screen.queryByText(CANARY)).toBeNull();
    expect(bar().textContent).toContain("[REDACTED]");
  });

  it("a full hold asks the worker for that one value and shows it with the first-time warning", async () => {
    const { reveal, bar } = setup();
    await holdToReveal(bar());
    expect(reveal).toHaveBeenCalledWith(3, AUTH);
    expect(screen.getByText(CANARY)).toBeTruthy();
    expect(screen.getByText(/hides in 10 s/)).toBeTruthy();
    expect(screen.getByText(/never stored, copied or exported/i)).toBeTruthy();
  });

  it("says nothing more after the first reveal of the session", async () => {
    const { bar } = setup({ revealCount: 2 });
    await holdToReveal(bar());
    expect(screen.getByText(CANARY)).toBeTruthy();
    expect(screen.queryByText(/never stored, copied or exported/i)).toBeNull();
  });

  it("hides again after the policy's seconds, counting down once a second", async () => {
    const { bar } = setup();
    await holdToReveal(bar());
    act(() => {
      vi.advanceTimersByTime(3_000);
    });
    expect(screen.getByText(/hides in 7 s/)).toBeTruthy();
    act(() => {
      vi.advanceTimersByTime(7_000);
    });
    expect(screen.queryByText(CANARY)).toBeNull();
    expect(bar().textContent).toContain("[REDACTED]");
  });

  it("pauses the timer while the value is hovered", async () => {
    const { bar } = setup();
    await holdToReveal(bar());
    const value = screen.getByText(CANARY);
    fireEvent.pointerEnter(value);
    act(() => {
      vi.advanceTimersByTime(20_000);
    });
    expect(screen.getByText(CANARY)).toBeTruthy();
    fireEvent.pointerLeave(value);
    act(() => {
      vi.advanceTimersByTime(10_000);
    });
    expect(screen.queryByText(CANARY)).toBeNull();
  });

  it("hides on window blur, even when kept shown", async () => {
    const { bar } = setup();
    await holdToReveal(bar());
    fireEvent.click(screen.getByRole("button", { name: /keep shown/i }));
    act(() => {
      vi.advanceTimersByTime(60_000);
    });
    expect(screen.getByText(CANARY)).toBeTruthy();
    act(() => {
      window.dispatchEvent(new Event("blur"));
    });
    expect(screen.queryByText(CANARY)).toBeNull();
  });

  it("hides when the endpoint or the session changes, and on Hide", async () => {
    const s = setup();
    await holdToReveal(s.bar());
    s.rerender({ epoch: "1:b" });
    expect(screen.queryByText(CANARY)).toBeNull();
    await holdToReveal(s.bar());
    fireEvent.click(screen.getByRole("button", { name: /^hide$/i }));
    expect(screen.queryByText(CANARY)).toBeNull();
  });

  it("a release mid-hold cancels; a change of endpoint mid-hold asks for nothing", () => {
    const s = setup();
    fireEvent.pointerDown(s.bar(), { button: 0, pointerId: 1 });
    act(() => {
      vi.advanceTimersByTime(400);
    });
    s.rerender({ epoch: "2:a" });
    act(() => {
      vi.advanceTimersByTime(1_000);
    });
    expect(s.reveal).not.toHaveBeenCalled();
  });

  it("by keyboard: Enter opens a confirm step with the warning, then reveals without a hold", async () => {
    const { reveal, bar } = setup();
    fireEvent.keyDown(bar(), { key: "Enter" });
    expect(reveal).not.toHaveBeenCalled();
    expect(screen.getByText(/never stored, copied or exported/i)).toBeTruthy();
    fireEvent.keyDown(screen.getByRole("button", { name: /^reveal$/i }), { key: "Escape" });
    expect(screen.queryByRole("button", { name: /^reveal$/i })).toBeNull();
    fireEvent.keyDown(bar(), { key: " " });
    fireEvent.click(screen.getByRole("button", { name: /^reveal$/i }));
    await settle();
    expect(reveal).toHaveBeenCalledTimes(1);
    expect(screen.getByText(CANARY)).toBeTruthy();
    // The confirm button is gone: focus lands on Hide, not on the page (C9.9b, e2e finding).
    expect(document.activeElement).toBe(screen.getByRole("button", { name: /^hide$/i }));
  });

  it("says when the value could not be revealed", async () => {
    const { reveal, bar } = setup();
    reveal.mockImplementationOnce(() => Promise.resolve(null as unknown as RevealedValue));
    await holdToReveal(bar());
    expect(screen.getByText(/could not reveal this value/i)).toBeTruthy();
  });

  it("without a reveal service it is only the withheld bar", () => {
    render(<RevealValue entryId={3} field={AUTH} />);
    expect(screen.queryByRole("button")).toBeNull();
    expect(screen.getByText("[REDACTED]")).toBeTruthy();
  });
});
