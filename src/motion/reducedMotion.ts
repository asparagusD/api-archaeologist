// The one reduced-motion switch for JavaScript (C8.4). True when the OS asks for reduced motion
// or the root carries data-motion="reduce" (the lab's preview toggle); the matching CSS rule is
// at the end of src/styles/tokens.css. Reduced motion is never cut (CLAUDE.md).
import { useSyncExternalStore } from "react";

const QUERY = "(prefers-reduced-motion: reduce)";

function media(): MediaQueryList | null {
  return typeof window.matchMedia === "function" ? window.matchMedia(QUERY) : null;
}

/** Current answer, read fresh each time (helpers call this when an animation starts). */
export function prefersReducedMotion(): boolean {
  return document.documentElement.dataset.motion === "reduce" || (media()?.matches ?? false);
}

function subscribe(onChange: () => void): () => void {
  const mq = media();
  mq?.addEventListener("change", onChange);
  const observer = new MutationObserver(onChange);
  observer.observe(document.documentElement, { attributeFilter: ["data-motion"] });
  return () => {
    mq?.removeEventListener("change", onChange);
    observer.disconnect();
  };
}

/** React hook: re-renders when the OS setting or the preview toggle changes. */
export function useReducedMotion(): boolean {
  return useSyncExternalStore(subscribe, prefersReducedMotion, () => false);
}

/** Lab preview only: force reduced motion on (true) or follow the OS again (false). */
export function previewReducedMotion(on: boolean): void {
  if (on) document.documentElement.dataset.motion = "reduce";
  else delete document.documentElement.dataset.motion;
}
