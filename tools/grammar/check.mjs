// Line-grammar check (C8.3a), run with the lint step: dashed, dotted and hatched marks mean
// inferred, uncertain and withheld, so only the grammar primitives may draw them. Anywhere else
// in src/ this rejects dashed/dotted borders and decorations, the dash/dot/hatch patterns,
// repeating gradients, SVG dash arrays and the grammar classes. Comments are ignored; visible
// copy is not matched because every rule needs a property or class context.
// Usage: node tools/grammar/check.mjs [root]   (root defaults to the repository)
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

/** Files allowed to draw the grammar (repo-relative, `/` separators). */
export const ALLOWED = [
  "src/styles/tokens.css",
  "src/ui/primitives/grammar.css",
  "src/ui/primitives/Evidence.tsx",
  "src/ui/primitives/PresencePie.tsx",
  "src/ui/primitives/Chips.tsx",
];

/** The primitives' own tests assert on the grammar classes and dash arrays. */
export const ALLOWED_TESTS = /^src\/ui\/primitives\/[^/]+\.test\.tsx?$/;

const RULES = [
  {
    re: /(border|outline|text-decoration|textDecoration)[\w-]*["']?\s*:\s*["'`]?[^;\n"'`}]*\b(dashed|dotted|wavy)\b/i,
    why: "dashed/dotted line style",
  },
  { re: /--pattern-(dash|dot|hatch)/, why: "grammar pattern token" },
  { re: /repeating-(linear|radial|conic)-gradient/, why: "repeating gradient (hatch)" },
  { re: /stroke-?dasharray/i, why: "SVG dash array" },
  { re: /\bg-(observed|inferred|uncertain|withheld)\b/, why: "grammar class" },
];

/**
 * Drop block and line comments, keeping line numbers.
 * @param {string} text
 * @returns {string}
 */
function stripComments(text) {
  return text
    .replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, " "))
    .replace(
      /(^|[^:"'`])\/\/[^\n]*/g,
      (/** @type {string} */ m, /** @type {string} */ lead) =>
        lead + " ".repeat(m.length - lead.length),
    );
}

/**
 * @param {{ path: string, text: string }[]} files repo-relative paths with `/`
 * @returns {{ path: string, line: number, why: string }[]}
 */
export function findViolations(files) {
  /** @type {{ path: string, line: number, why: string }[]} */
  const out = [];
  for (const f of files) {
    if (ALLOWED.includes(f.path) || ALLOWED_TESTS.test(f.path)) continue;
    stripComments(f.text)
      .split("\n")
      .forEach((/** @type {string} */ line, /** @type {number} */ i) => {
        for (const rule of RULES) {
          if (rule.re.test(line)) out.push({ path: f.path, line: i + 1, why: rule.why });
        }
      });
  }
  return out;
}

/**
 * Every .css/.ts/.tsx file under `dir`, checked with paths relative to `root`.
 * @param {string} dir
 * @param {string} root
 */
export function scan(dir, root) {
  const files = readdirSync(dir, { recursive: true, withFileTypes: true })
    .filter((d) => d.isFile() && /\.(css|ts|tsx)$/.test(d.name))
    .map((d) => {
      const abs = path.join(d.parentPath, d.name);
      return {
        path: path.relative(root, abs).split(path.sep).join("/"),
        text: readFileSync(abs, "utf8"),
      };
    });
  return findViolations(files);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  const root = path.resolve(
    process.argv[2] ?? path.join(path.dirname(fileURLToPath(import.meta.url)), "../.."),
  );
  const found = scan(path.join(root, "src"), root);
  for (const v of found) process.stderr.write(`${v.path}:${v.line}  ${v.why}\n`);
  if (found.length > 0) {
    process.stderr.write(
      `grammar check FAILED: ${found.length} mark(s) outside the grammar primitives\n`,
    );
    process.exit(1);
  }
  process.stdout.write("grammar check OK\n");
}
