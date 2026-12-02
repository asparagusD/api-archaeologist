// The input gate (C10.4a, ADR-0033, MOTION_PLAN "Pointer, not keyboard"). CSS transitions cannot
// see what changed a state, so the root carries data-input="pointer" | "keyboard" from the
// latest pointerdown or keydown, written only when it changes. Input-driven micro-transitions
// are written under :root[data-input="pointer"]; with the keyboard the same change is instant.
// Motion that an event drives (import progress, the toast after an export) is not gated.

export type InputKind = "pointer" | "keyboard";

/** Starts tracking on `target`; returns a function that stops it. Call once per page. */
export function trackInput(
  target: Window = window,
  root: HTMLElement = document.documentElement,
): () => void {
  const set = (kind: InputKind) => {
    if (root.dataset.input !== kind) root.dataset.input = kind;
  };
  const pointer = () => set("pointer");
  const keyboard = () => set("keyboard");
  target.addEventListener("pointerdown", pointer, true);
  target.addEventListener("keydown", keyboard, true);
  return () => {
    target.removeEventListener("pointerdown", pointer, true);
    target.removeEventListener("keydown", keyboard, true);
  };
}

/** The latest input kind, or undefined before the first one. */
export function lastInput(root: HTMLElement = document.documentElement): InputKind | undefined {
  const v = root.dataset.input;
  return v === "pointer" || v === "keyboard" ? v : undefined;
}
