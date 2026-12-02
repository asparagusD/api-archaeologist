// A readable line diff for golden files (TEST_STRATEGY "Golden"): the common head and tail are
// skipped, and the changed block is printed with line numbers, a few lines of context, `-` for
// the golden text and `+` for the new text, cut after a fixed number of lines. Linear in the
// file length. Used by the golden test's failure message and by `npm run golden:update`.

const CONTEXT = 2;
const MAX_LINES = 40;

/** "" when equal; otherwise a short, numbered description of the first changed block. */
export function lineDiff(golden: string, actual: string, label = "file"): string {
  if (golden === actual) return "";
  const a = golden.split("\n");
  const b = actual.split("\n");
  let head = 0;
  while (head < a.length && head < b.length && a[head] === b[head]) head++;
  let tail = 0;
  while (
    tail < a.length - head &&
    tail < b.length - head &&
    a[a.length - 1 - tail] === b[b.length - 1 - tail]
  )
    tail++;
  const from = Math.max(0, head - CONTEXT);
  const out = [
    `--- golden ${label}`,
    `+++ actual ${label}`,
    `@@ golden lines ${head + 1}-${a.length - tail}, actual lines ${head + 1}-${b.length - tail} @@`,
  ];
  for (let i = from; i < head; i++) out.push(`  ${i + 1}: ${a[i] ?? ""}`);
  for (let i = head; i < a.length - tail; i++) out.push(`- ${i + 1}: ${a[i] ?? ""}`);
  for (let i = head; i < b.length - tail; i++) out.push(`+ ${i + 1}: ${b[i] ?? ""}`);
  for (let i = b.length - tail; i < Math.min(b.length, b.length - tail + CONTEXT); i++)
    out.push(`  ${i + 1}: ${b[i] ?? ""}`);
  if (golden.endsWith("\n") !== actual.endsWith("\n")) out.push("(final newline differs)");
  const shown = out.slice(0, MAX_LINES + 3);
  if (out.length > shown.length) shown.push(`... ${out.length - shown.length} more lines`);
  return shown.join("\n");
}
