// Automated accessibility check for `npm run e2e` (C11.1): axe-core 4.14.1 (MPL-2.0, dev only)
// runs inside the page against WCAG 2.0, 2.1 and 2.2 A and AA rules; a check of our own that
// every interactive role has an accessible name; and a Tab walk that wants a solid focus ring at
// every stop and no trap. Scripts are evaluated through the DevTools protocol (page.evaluate),
// which the release CSP does not govern, so the page under test keeps its CSP. In-page code is
// written as strings, as in tools/shots (the tools' TypeScript config has no DOM types).
// Results name the rule, the impact and target selectors or roles only: never node text, which
// may be captured content.
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import type { Page } from "playwright-core";

const require = createRequire(import.meta.url);
const AXE_SOURCE = readFileSync(require.resolve("axe-core/axe.min.js"), "utf8");

export interface A11yFinding {
  readonly rule: string;
  readonly impact: string;
  readonly targets: readonly string[];
}

interface AxeResult {
  violations: {
    id: string;
    impact: string | null;
    nodes: { target: unknown[] }[];
  }[];
}

/**
 * Elements excluded from one rule, each with the WCAG exception that applies. Keep this list
 * short and narrow: a selector here must name exactly the case its reason covers.
 */
const EXCEPTIONS: readonly { rule: string; selector: string; reason: string }[] = [
  {
    rule: "target-size",
    selector: ".code-src .reveal-bar",
    reason:
      "WCAG 2.5.8 inline exception: a withheld value inside a line of a captured body or head is " +
      "constrained by that text's line height; Tab and Enter reach it like any other control.",
  },
];

const TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];

/**
 * Waits, at most 2 s, until no overlay is on Base UI's first or last frame and running
 * transitions have ended. An overlay opened by a shortcut has no transition but still spends one
 * frame at opacity 0 under data-starting-style; axe then sees no open dialog and flags the
 * popover's aria-hidden focus guards (aria-hidden-focus). A fade sampled mid-way reads as low
 * contrast.
 */
const SETTLE = `Promise.race([
  (async () => {
    const frame = () => new Promise((resolve) => requestAnimationFrame(resolve));
    while (document.querySelector("[data-starting-style], [data-ending-style]") !== null) {
      await frame();
    }
    await Promise.all(document.getAnimations().map((a) => a.finished.catch(() => null)));
  })(),
  new Promise((resolve) => setTimeout(resolve, 2000)),
]).then(() => true)`;

/** Runs axe and drops the nodes an exception names; a rule with no node left is no violation. */
const RUN_AXE = `(async () => {
  const exceptions = ${JSON.stringify(EXCEPTIONS.map((e) => ({ rule: e.rule, selector: e.selector })))};
  const r = await window.axe.run({
    runOnly: { type: "tag", values: ${JSON.stringify(TAGS)} },
    resultTypes: ["violations"],
  });
  const excepted = (id, target) => {
    const el = document.querySelector(String(target[0]));
    return el !== null && exceptions.some((e) => e.rule === id && el.matches(e.selector));
  };
  return r.violations
    .map((v) => ({ id: v.id, impact: v.impact, nodes: v.nodes
      .filter((n) => !excepted(v.id, n.target))
      .map((n) => ({ target: n.target.map(String) })) }))
    .filter((v) => v.nodes.length > 0);
})()`;

/** Runs axe on the current page once its transitions have ended; one finding per rule. */
export async function axeCheck(page: Page): Promise<A11yFinding[]> {
  await page.evaluate(SETTLE);
  if (!(await page.evaluate("'axe' in window"))) await page.evaluate(AXE_SOURCE);
  const violations = await page.evaluate<AxeResult["violations"]>(RUN_AXE);
  return violations.map((v) => ({
    rule: v.id,
    impact: v.impact ?? "unknown",
    targets: v.nodes.slice(0, 3).map((n) => n.target.map(String).join(" ")),
  }));
}

const NAMED_ROLES = [
  "button",
  "checkbox",
  "combobox",
  "link",
  "menuitem",
  "option",
  "radio",
  "searchbox",
  "slider",
  "switch",
  "tab",
  "textbox",
  "treeitem",
];

/** Interactive roles without an accessible name, from Playwright's own accessibility tree. */
export async function unnamedControls(page: Page): Promise<string[]> {
  const snapshot = await page.locator("body").ariaSnapshot();
  const unnamed: string[] = [];
  for (const raw of snapshot.split("\n")) {
    const line = raw.trim().replace(/^- /, "");
    const role = /^([a-z]+)\b/.exec(line)?.[1];
    if (role === undefined || !NAMED_ROLES.includes(role)) continue;
    // A named node prints as `role "name"`; an unnamed one as `role`, `role:` or `role [attr]`.
    if (!/^[a-z]+ "/.test(line)) unnamed.push(role);
  }
  return unnamed;
}

/** The focused element, as a structural path, its role, whether it shows a solid ring of at
 *  least 2 px (on itself, on the row it points at with aria-activedescendant, or on the frame
 *  of a text field, which draws it with :focus-within), and whether it is outside an open
 *  modal dialog. Null when nothing has focus. */
const FOCUS_STOP = `(() => {
  const el = document.activeElement;
  if (el === null || el === document.body) return null;
  const path = [];
  for (let n = el; n !== null && n !== document.body; n = n.parentElement) {
    const parent = n.parentElement;
    path.unshift(n.tagName + (parent === null ? "" : String([...parent.children].indexOf(n))));
  }
  const ring = (e) => {
    const s = getComputedStyle(e);
    return s.outlineStyle === "solid" && parseFloat(s.outlineWidth) >= 2;
  };
  const pointed = el.getAttribute("aria-activedescendant");
  const frame = el.parentElement === null ? null : el.parentElement.closest(".field");
  const target = pointed !== null
    ? document.getElementById(pointed)
    : frame !== null && frame.matches(":focus-within") ? frame : null;
  const dialogs = [...document.querySelectorAll('[role="dialog"][aria-modal="true"]')];
  return {
    id: path.join(">"),
    role: el.getAttribute("role") || el.tagName.toLowerCase(),
    ok: ring(el) || (target !== null && ring(target)),
    escaped: dialogs.length > 0 && !dialogs.some((d) => d.contains(el)),
  };
})()`;

interface Stop {
  id: string;
  role: string;
  ok: boolean;
  escaped: boolean;
}

/**
 * Presses Tab from the current focus until focus comes back to a stop already seen (or `max`
 * stops). Starts where focus is: blurring would drop it out of an open modal dialog. Reports a
 * stop without a solid focus ring, focus leaving an open modal dialog, and a trap (the same stop
 * twice in a row). Names stops by role only.
 */
export async function focusWalk(page: Page, max = 120): Promise<{ stops: number; bad: string[] }> {
  const seen = new Set<string>();
  const bad: string[] = [];
  let previous = "";
  for (let i = 0; i < max; i++) {
    await page.keyboard.press("Tab");
    const stop = await page.evaluate<Stop | null>(FOCUS_STOP);
    if (stop === null) continue;
    if (stop.escaped) {
      bad.push(`focus left the open modal dialog to a ${stop.role}`);
      break;
    }
    if (stop.id === previous) {
      bad.push(`focus trap at a ${stop.role}`);
      break;
    }
    if (seen.has(stop.id)) break;
    seen.add(stop.id);
    previous = stop.id;
    if (!stop.ok) bad.push(`no solid focus ring on a ${stop.role} (stop ${String(seen.size)})`);
  }
  return { stops: seen.size, bad };
}

/** axe and the naming check; a readable one-line summary per problem, empty when clean. */
export async function a11yProblems(page: Page, state: string): Promise<string[]> {
  const findings = await axeCheck(page);
  const names = await unnamedControls(page);
  return [
    ...findings.map((f) => `${state}: axe ${f.rule} (${f.impact}) at ${f.targets.join(" | ")}`),
    ...names.map((n) => `${state}: unnamed ${n}`),
  ];
}
