// The Stratum lab shell (development only): page navigation by URL hash and the theme switch.
import { useEffect, useState } from "react";
import { applyTheme, readTheme, type ThemePreference } from "../ui/theme";
import { GrammarLab } from "./GrammarLab";
import { TokensLab } from "./TokensLab";

const PAGES = [
  { id: "tokens", title: "Tokens", render: () => <TokensLab /> },
  { id: "grammar", title: "Grammar and data", render: () => <GrammarLab /> },
] as const;

function currentPage(): string {
  const id = window.location.hash.replace(/^#/, "");
  return PAGES.some((p) => p.id === id) ? id : "tokens";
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

  return (
    <div className="lab">
      <header className="lab-head">
        <h1 className="lab-title">Stratum lab</h1>
        <nav aria-label="Lab pages" className="lab-nav">
          {PAGES.map((p) => (
            <a key={p.id} href={`#${p.id}`} aria-current={p.id === page ? "page" : undefined}>
              {p.title}
            </a>
          ))}
        </nav>
        <fieldset className="lab-theme">
          <legend>Theme</legend>
          {(["system", "light", "dark"] as const).map((t) => (
            <label key={t}>
              <input type="radio" name="theme" checked={theme === t} onChange={() => choose(t)} />
              {t}
            </label>
          ))}
        </fieldset>
      </header>
      <main key={`${page}-${theme}`}>{active.render()}</main>
    </div>
  );
}
