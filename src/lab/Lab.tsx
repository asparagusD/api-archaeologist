// The Stratum lab shell (development only): page navigation by URL hash and the theme switch.
import { CSPProvider } from "@base-ui/react/csp-provider";
import { useEffect, useState } from "react";
import { applyTheme, readTheme, type ThemePreference } from "../ui/theme";
import { Toaster, TooltipGroup } from "../ui/primitives/Overlays";
import { ControlsLab } from "./ControlsLab";
import { GrammarLab } from "./GrammarLab";
import { IMPORT_STATES, ImportLab, type ImportLabState } from "./ImportLab";
import { MotionLab } from "./MotionLab";
import { OverlaysLab } from "./OverlaysLab";
import { ShellLab } from "./ShellLab";
import { TokensLab } from "./TokensLab";

const PAGES = [
  { id: "tokens", title: "Tokens", render: () => <TokensLab /> },
  { id: "grammar", title: "Grammar and data", render: () => <GrammarLab /> },
  { id: "controls", title: "Controls", render: () => <ControlsLab /> },
  { id: "overlays", title: "Overlays", render: () => <OverlaysLab /> },
  { id: "motion", title: "Motion", render: () => <MotionLab /> },
] as const;

function currentPage(): string {
  const id = window.location.hash.replace(/^#/, "");
  if (id.startsWith("import/") && importState(id) !== null) return id;
  return id === "shell" || PAGES.some((p) => p.id === id) ? id : "tokens";
}

/** `import/<state>`: one import screen state (ImportLab). */
function importState(id: string): ImportLabState | null {
  const state = id.slice("import/".length);
  return (IMPORT_STATES as readonly string[]).includes(state) ? (state as ImportLabState) : null;
}

export function Lab() {
  const [page, setPage] = useState(currentPage);
  const [theme, setTheme] = useState<ThemePreference>(readTheme);
  useEffect(() => {
    const onHash = () => setPage(currentPage());
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []);
  const choose = (t: ThemePreference) => {
    applyTheme(t);
    setTheme(t);
  };
  const active = PAGES.find((p) => p.id === page) ?? PAGES[0];

  // An import-state page (lab.html#import/...) is the import screen alone, without the header.
  const imp = page.startsWith("import/") ? importState(page) : null;
  if (imp !== null) {
    return (
      <CSPProvider disableStyleElements>
        <TooltipGroup>
          <ImportLab key={imp} state={imp} />
        </TooltipGroup>
      </CSPProvider>
    );
  }

  // The shell page is the whole window, without the lab's own header (lab.html#shell).
  if (page === "shell") {
    return (
      <CSPProvider disableStyleElements>
        <TooltipGroup>
          <ShellLab />
        </TooltipGroup>
      </CSPProvider>
    );
  }

  // Base UI must never inject <style> tags: style-src 'self' would block them (ADR-0028).
  return (
    <CSPProvider disableStyleElements>
      <TooltipGroup>
        <Toaster>
          <div className="lab">
            <header className="lab-head">
              <h1 className="lab-title">Stratum lab</h1>
              <nav aria-label="Lab pages" className="lab-nav">
                {PAGES.map((p) => (
                  <a key={p.id} href={`#${p.id}`} aria-current={p.id === page ? "page" : undefined}>
                    {p.title}
                  </a>
                ))}
                <a href="#shell">Shell</a>
                <a href="#import/empty">Import</a>
              </nav>
              <fieldset className="lab-theme">
                <legend>Theme</legend>
                {(["system", "light", "dark"] as const).map((t) => (
                  <label key={t}>
                    <input
                      type="radio"
                      name="theme"
                      checked={theme === t}
                      onChange={() => choose(t)}
                    />
                    {t}
                  </label>
                ))}
              </fieldset>
            </header>
            <main key={`${page}-${theme}`}>{active.render()}</main>
          </div>
        </Toaster>
      </TooltipGroup>
    </CSPProvider>
  );
}
