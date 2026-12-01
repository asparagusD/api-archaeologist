// `npm run golden:update` (TEST_STRATEGY "Golden"): rewrites tests/golden/out/<fixture>/ from the
// current engine and prints, for every changed, added or removed file, a readable diff for a
// human to review before committing. Run by hand only; CI and tests never write goldens.
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { lineDiff } from "./diff.ts";
import { GOLDEN_DIR, GOLDEN_FIXTURES, goldenBundle } from "./exports.ts";

let changed = 0;
for (const fixture of GOLDEN_FIXTURES) {
  const dir = path.join(GOLDEN_DIR, fixture);
  mkdirSync(dir, { recursive: true });
  const files = goldenBundle(fixture);
  const names = new Set(files.map((f) => f.name));
  for (const f of files) {
    const file = path.join(dir, f.name);
    const old = existsSync(file) ? readFileSync(file, "utf8") : null;
    if (old === f.text) continue;
    changed++;
    process.stdout.write(
      old === null
        ? `added ${fixture}/${f.name}\n`
        : `${lineDiff(old, f.text, `${fixture}/${f.name}`)}\n\n`,
    );
    writeFileSync(file, f.text);
  }
  for (const stale of readdirSync(dir).filter((n) => !names.has(n))) {
    changed++;
    process.stdout.write(`removed ${fixture}/${stale}\n`);
    rmSync(path.join(dir, stale));
  }
}
process.stdout.write(
  changed === 0
    ? "golden:update: no changes\n"
    : `golden:update: ${changed} file(s) changed; review the diff before committing\n`,
);
