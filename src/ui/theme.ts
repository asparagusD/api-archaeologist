// Theme preference (ADR-0026): "system" follows the OS through CSS light-dark() and sets no
// attribute; "light" or "dark" set data-theme on <html> and are remembered in localStorage.
// Storage can be missing or throw (private mode, blocked site data), so every access is guarded;
// public/theme-init.js applies the stored choice before first paint with the same key.

export type ThemePreference = "system" | "light" | "dark";
/** The only values ever written to storage (ADR-0027). */
type StoredTheme = Exclude<ThemePreference, "system">;

export const THEME_KEY = "stratum.theme";

/** The stored preference; anything other than "light" or "dark" reads as "system". */
export function readTheme(): ThemePreference {
  try {
    const stored = window.localStorage.getItem(THEME_KEY);
    return stored === "light" || stored === "dark" ? stored : "system";
  } catch {
    return "system";
  }
}

/** Apply a preference now and remember it (best effort; the page works without storage). */
export function applyTheme(pref: ThemePreference): void {
  const root = document.documentElement;
  if (pref === "system") root.removeAttribute("data-theme");
  else root.setAttribute("data-theme", pref);
  try {
    if (pref === "system") window.localStorage.removeItem(THEME_KEY);
    else store(pref);
  } catch {
    // Storage unavailable: the choice holds for this session only.
  }
}

/** The single write to storage in the app (ADR-0027). */
function store(value: StoredTheme): void {
  window.localStorage.setItem(THEME_KEY, value);
}
