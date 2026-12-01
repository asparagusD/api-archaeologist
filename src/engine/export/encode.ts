// Markdown encoders (untrusted-input rules 6 and 8, SPEC §5.4, THREAT_MODEL T7): the only way
// text reaches a Markdown export. Text is inline only: line breaks become spaces, ASCII
// punctuation that can start Markdown structure is backslash-escaped, and `<`, `>`, `&` become
// entities, so no captured string can open a heading, list, link, emphasis, table cell or HTML
// tag. Code spans and fenced blocks use a fence longer than any backtick run in the content, so
// the content cannot close them; inside code, HTML is literal text. In GFM tables every `|`
// carries a backslash, inside code spans too, because cmark-gfm splits cells on any other pipe.
// URLs go in code, so a viewer never turns a captured URL into a link.

const ENTITIES: Readonly<Record<string, string>> = { "<": "&lt;", ">": "&gt;", "&": "&amp;" };

/** Line breaks (CR, LF) as spaces: every encoder below is single-line except mdFence. */
const oneLine = (s: string) => s.replace(/\r\n|[\r\n]/g, " ");

const EMPTY = "(empty)";

/** Inline text: structure characters escaped, HTML characters as entities. */
export function mdText(s: string): string {
  return oneLine(s).replace(/[\\`*_[\]()#+\-!|~.{}:<>&]/g, (c) => ENTITIES[c] ?? `\\${c}`);
}

/** A table cell holding text; an empty value is shown as "(empty)". */
export function mdCell(s: string): string {
  return s === "" ? EMPTY : mdText(s);
}

function longestRun(s: string, ch: string): number {
  let longest = 0;
  let run = 0;
  for (const c of s) {
    run = c === ch ? run + 1 : 0;
    if (run > longest) longest = run;
  }
  return longest;
}

/** A code span: a backtick fence longer than any run inside, padded where CommonMark strips. */
export function mdCode(s: string): string {
  const text = oneLine(s);
  if (text === "") return EMPTY;
  const fence = "`".repeat(longestRun(text, "`") + 1);
  const pad =
    text.startsWith("`") ||
    text.endsWith("`") ||
    (text.startsWith(" ") && text.endsWith(" ") && !/^ *$/.test(text));
  return pad ? `${fence} ${text} ${fence}` : `${fence}${text}${fence}`;
}

/** A code span inside a GFM table cell: every pipe escaped, as cmark-gfm requires. */
export function mdCellCode(s: string): string {
  return s === "" ? EMPTY : mdCode(s).replace(/\|/g, "\\|");
}

/** The info strings the engine writes after an opening fence. */
export type FenceInfo = "json" | "text" | "http";

/** A fenced code block: at least three backticks and more than any run in the content. */
export function mdFence(content: string, info: FenceInfo): string {
  const body = content.replace(/\r\n?/g, "\n");
  const fence = "`".repeat(Math.max(3, longestRun(body, "`") + 1));
  return `${fence}${info}\n${body}\n${fence}\n`;
}
