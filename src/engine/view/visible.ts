// Display escaping shared by the Safe constructors and the CLI report (untrusted-input rule 6,
// T9): control, DEL, C1, zero-width, bidirectional and Unicode line/paragraph separator
// characters become `\u{..}`, so captured text cannot restyle a terminal, reorder what a reader
// sees, or break a line in an exported YAML file read by a YAML 1.1 tool. Everything else is kept.

export function visible(text: string): string {
  let out = "";
  for (const ch of text) {
    const c = ch.codePointAt(0) as number;
    const hidden =
      c < 0x20 ||
      (c >= 0x7f && c < 0xa0) ||
      (c >= 0x200b && c <= 0x200f) ||
      c === 0x2028 ||
      c === 0x2029 ||
      (c >= 0x202a && c <= 0x202e) ||
      (c >= 0x2066 && c <= 0x2069) ||
      c === 0xfeff;
    out += hidden ? `\\u{${c.toString(16)}}` : ch;
  }
  return out;
}
