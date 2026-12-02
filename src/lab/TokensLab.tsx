// The token page of the Stratum lab (C8.2): every colour token with its computed OKLCH value,
// hex and contrast, the pairs the system uses with live WCAG ratios, the type scale, spacing,
// radii and the four line styles at 1x and 2x. Values are read from the rendered CSS, so the
// page shows what the stylesheet really produces in the current theme.
import { useState } from "react";
import { contrastRatio, oklchToHex, parseOklch } from "./color";
import { PAIRS } from "./pairs";

const COLOURS = [
  "ground",
  "surface",
  "sunken",
  "ink",
  "ink-2",
  "ink-3",
  "ink-border",
  "rule",
  "accent",
  "accent-hover",
  "accent-ink",
  "accent-wash",
  "s2",
  "s3",
  "s4",
  "s5",
  "warn-wash",
  "error-wash",
  "info-wash",
  "scrim",
  "method-tint-post",
  "method-tint-del",
  "chrome-close-hover",
  "chrome-close-ink",
];
const TYPE = [
  ["display", "fs-display", "font-display", "Capture name"],
  ["display small", "fs-display-s", "font-display", "Key"],
  ["title", "fs-title", "font-ui", "Export endpoints"],
  ["body", "fs-ui", "font-ui", "Seen in 3 of 5 entries"],
  ["data", "fs-data", "font-data", "GET /users/{id} 200 № 0142"],
  ["caption", "fs-caption", "font-ui", "INFERRED"],
] as const;
const SPACE = ["sp-1", "sp-2", "sp-3", "sp-4", "sp-5", "sp-6", "sp-7", "sp-8", "sp-9"];
const LINES = [
  ["observed", "line-solid", "solid: seen in the capture"],
  ["inferred", "line-dash", "dashed: inferred by the tool"],
  ["uncertain", "line-dot", "dotted: uncertain"],
] as const;
type Theme = "system" | "light" | "dark";

/** Hex of a colour token as the browser resolves it right now. */
function resolved(name: string): { text: string; hex: string; alpha: number } {
  const probe = document.createElement("span");
  probe.style.color = `var(--${name})`;
  document.body.append(probe);
  const text = getComputedStyle(probe).color;
  probe.remove();
  const c = parseOklch(text);
  return { text, hex: oklchToHex(c), alpha: c.alpha };
}

export function TokensLab() {
  const [theme, setTheme] = useState<Theme>("system");
  // Set the attribute before re-rendering, so the values below are read in the new theme.
  const choose = (t: Theme) => {
    const el = document.documentElement;
    if (t === "system") el.removeAttribute("data-theme");
    else el.setAttribute("data-theme", t);
    setTheme(t);
  };

  return (
    <main className="lab">
      <header className="lab-head">
        <h1 className="lab-title">Stratum tokens</h1>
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

      <section aria-labelledby="h-colour">
        <h2 id="h-colour">Colour</h2>
        <ul className="lab-chips">
          {COLOURS.map((name) => {
            const c = resolved(name);
            const ground = resolved("ground").hex;
            return (
              <li key={name} className="lab-chip">
                <span className="lab-swatch" style={{ background: `var(--${name})` }} />
                <code>--{name}</code>
                <code className="lab-value">{c.text}</code>
                <code className="lab-value">
                  {c.hex}
                  {c.alpha < 1 ? ` at ${Math.round(c.alpha * 100)}%` : ""} ·{" "}
                  {contrastRatio(c.hex, ground).toFixed(2)}:1 on ground
                </code>
              </li>
            );
          })}
        </ul>
      </section>

      <section aria-labelledby="h-pairs">
        <h2 id="h-pairs">Pairs in use (WCAG AA)</h2>
        <table className="lab-table">
          <thead>
            <tr>
              <th>Foreground</th>
              <th>Background</th>
              <th>Use</th>
              <th>Ratio</th>
              <th>Minimum</th>
            </tr>
          </thead>
          <tbody>
            {PAIRS.map((p) => {
              const ratio = contrastRatio(resolved(p.fg).hex, resolved(p.bg).hex);
              return (
                <tr key={`${p.fg}-${p.bg}-${p.use}`}>
                  <td>
                    <code>--{p.fg}</code>
                  </td>
                  <td>
                    <code>--{p.bg}</code>
                  </td>
                  <td>{p.use}</td>
                  <td className="lab-num">{ratio.toFixed(2)}:1</td>
                  <td className="lab-num">{ratio >= p.min ? `${p.min} met` : `${p.min} FAILED`}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </section>

      <section aria-labelledby="h-type">
        <h2 id="h-type">Type</h2>
        {TYPE.map(([role, size, font, sample]) => (
          <p key={role} className="lab-type">
            <code className="lab-value">
              {role} · --{size} · --{font}
            </code>
            <span style={{ fontSize: `var(--${size})`, fontFamily: `var(--${font})` }}>
              {sample}
            </span>
          </p>
        ))}
      </section>

      <section aria-labelledby="h-space">
        <h2 id="h-space">Space and radius</h2>
        {SPACE.map((s) => (
          <p key={s} className="lab-space">
            <code className="lab-value">--{s}</code>
            <span className="lab-bar" style={{ width: `var(--${s})` }} />
          </p>
        ))}
        <p className="lab-space">
          <span className="lab-radius lab-radius-control">--r-control</span>
          <span className="lab-radius">--r-data</span>
        </p>
      </section>

      <section aria-labelledby="h-lines">
        <h2 id="h-lines">Line grammar at 1x and 2x</h2>
        {[1, 2].map((zoom) => (
          <div key={zoom} className={zoom === 2 ? "lab-lines lab-zoom" : "lab-lines"}>
            {LINES.map(([name, cls, label]) => (
              <p key={name} className="lab-line-row">
                <span className={`lab-line ${cls}`} />
                <span>{label}</span>
              </p>
            ))}
            <p className="lab-line-row">
              <span className="lab-hatch">
                <span>[REDACTED]</span>
              </span>
              <span>hatched: withheld</span>
            </p>
          </div>
        ))}
      </section>
    </main>
  );
}
