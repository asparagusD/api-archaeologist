// Body text into display lines (C9.6a, A15). JSON is re-indented token by token from the Safe
// text the worker sends: numbers, strings and literals are copied exactly as written (never
// parsed into values), so 12345678901234567890 and 1.0 stay as captured and duplicate keys stay.
// One linear pass with a depth counter, no regex on the body. Anything that does not lex as
// exactly one JSON value returns null, and the caller shows the captured text unchanged. A
// string that is exactly the redaction placeholder is marked withheld; in plain text every
// "[REDACTED]" is. Control and bidirectional characters become a visible mark (U+FFFD).
import type { FieldRef } from "../../engine/view/types";
import { displayName } from "../importText";

export type TokenKind =
  "key" | "string" | "number" | "literal" | "punct" | "space" | "text" | "withheld";

export interface Token {
  readonly kind: TokenKind;
  readonly text: string;
  /** A withheld header value's place in its entry, so it can offer a reveal (C9.7b). */
  readonly reveal?: { readonly entryId: number; readonly field: FieldRef };
}

export interface Line {
  readonly indent: number;
  readonly tokens: readonly Token[];
}

/** The engine's placeholder for a withheld value (policy.redact.placeholder, SPEC §5.2). */
export const WITHHELD = "[REDACTED]";

type Lexeme = { kind: "string" | "number" | "literal" | "punct"; text: string };

const isDigit = (c: string) => c >= "0" && c <= "9";

/** Lexes JSON into tokens without whitespace, or null on the first error. */
function lex(src: string): Lexeme[] | null {
  const out: Lexeme[] = [];
  let i = 0;
  const n = src.length;
  while (i < n) {
    const c = src.charAt(i);
    if (c === " " || c === "\t" || c === "\n" || c === "\r") {
      i++;
    } else if ("{}[]:,".includes(c)) {
      out.push({ kind: "punct", text: c });
      i++;
    } else if (c === '"') {
      let j = i + 1;
      let closed = false;
      while (j < n) {
        const d = src.charAt(j);
        if (d === "\\") j += 2;
        else if (d === '"') {
          closed = true;
          break;
        } else if (d < " ") return null;
        else j++;
      }
      if (!closed) return null;
      out.push({ kind: "string", text: src.slice(i, j + 1) });
      i = j + 1;
    } else if (c === "-" || isDigit(c)) {
      let j = i;
      if (src.charAt(j) === "-") j++;
      if (src.charAt(j) === "0") j++;
      else if (isDigit(src.charAt(j))) while (isDigit(src.charAt(j))) j++;
      else return null;
      if (src.charAt(j) === ".") {
        j++;
        if (!isDigit(src.charAt(j))) return null;
        while (isDigit(src.charAt(j))) j++;
      }
      if (src.charAt(j) === "e" || src.charAt(j) === "E") {
        j++;
        if (src.charAt(j) === "+" || src.charAt(j) === "-") j++;
        if (!isDigit(src.charAt(j))) return null;
        while (isDigit(src.charAt(j))) j++;
      }
      if (isDigit(src.charAt(j))) return null; // "01"
      out.push({ kind: "number", text: src.slice(i, j) });
      i = j;
    } else {
      const word = ["true", "false", "null"].find((w) => src.startsWith(w, i));
      if (word === undefined) return null;
      out.push({ kind: "literal", text: word });
      i += word.length;
    }
  }
  return out;
}

/** Checks the token order is exactly one JSON value (a small stack machine, no recursion). */
function wellFormed(tokens: readonly Lexeme[]): boolean {
  const stack: ("{" | "[")[] = [];
  // What may come next: a value, a key (or close), a colon, a comma (or close), or the end.
  let expect:
    "value" | "value-or-close" | "key-or-close" | "key" | "colon" | "comma-or-close" | "end" =
    "value";
  for (const t of tokens) {
    const isValue = t.kind !== "punct" || t.text === "{" || t.text === "[";
    if (expect === "end") return false;
    if (expect === "colon") {
      if (t.text !== ":" || t.kind !== "punct") return false;
      expect = "value";
      continue;
    }
    if (expect === "key" || expect === "key-or-close") {
      if (t.kind === "string") {
        expect = "colon";
        continue;
      }
      if (expect === "key-or-close" && t.text === "}" && t.kind === "punct") {
        stack.pop();
      } else return false;
    } else if (expect === "comma-or-close") {
      const top = stack.at(-1);
      if (t.kind !== "punct") return false;
      if (t.text === ",") {
        expect = top === "{" ? "key" : "value";
        continue;
      }
      if ((t.text === "}" && top === "{") || (t.text === "]" && top === "[")) stack.pop();
      else return false;
    } else {
      // value or value-or-close
      if (expect === "value-or-close" && t.text === "]" && t.kind === "punct") {
        stack.pop();
      } else if (!isValue) return false;
      else if (t.text === "{" && t.kind === "punct") {
        stack.push("{");
        expect = "key-or-close";
        continue;
      } else if (t.text === "[" && t.kind === "punct") {
        stack.push("[");
        expect = "value-or-close";
        continue;
      }
    }
    expect = stack.length === 0 ? "end" : "comma-or-close";
  }
  return expect === "end";
}

const visible = (s: string) => displayName(s);

/** Pretty lines for a JSON body, or null when it is not exactly one well-formed JSON value. */
export function jsonLines(src: string): Line[] | null {
  const tokens = lex(src);
  if (tokens === null || tokens.length === 0 || !wellFormed(tokens)) return null;
  const lines: Line[] = [];
  let indent = 0;
  let current: Token[] = [];
  let lineIndent = 0;
  const flush = () => {
    if (current.length > 0) lines.push({ indent: lineIndent, tokens: current });
    current = [];
    lineIndent = indent;
  };
  for (let k = 0; k < tokens.length; k++) {
    const t = tokens[k] as Lexeme;
    const next = tokens[k + 1];
    if (t.kind === "punct") {
      if (t.text === "{" || t.text === "[") {
        const close = t.text === "{" ? "}" : "]";
        if (next?.kind === "punct" && next.text === close) {
          current.push({ kind: "punct", text: t.text + close });
          k++;
          continue;
        }
        current.push({ kind: "punct", text: t.text });
        indent++;
        flush();
      } else if (t.text === "}" || t.text === "]") {
        indent--;
        flush();
        current.push({ kind: "punct", text: t.text });
      } else if (t.text === ",") {
        current.push({ kind: "punct", text: "," });
        flush();
      } else {
        current.push({ kind: "punct", text: ":" }, { kind: "space", text: " " });
      }
      continue;
    }
    const isKey = t.kind === "string" && next?.kind === "punct" && next.text === ":";
    const kind: TokenKind = isKey
      ? "key"
      : t.kind === "string" && t.text === `"${WITHHELD}"`
        ? "withheld"
        : t.kind;
    current.push({ kind, text: visible(t.text) });
  }
  flush();
  return lines;
}

/** Plain text lines; each "[REDACTED]" inside a line becomes a withheld token. */
export function textLines(src: string): Line[] {
  return src.split(/\r\n|\r|\n/).map((raw) => {
    const line = visible(raw);
    const tokens: Token[] = [];
    let from = 0;
    for (;;) {
      const at = line.indexOf(WITHHELD, from);
      if (at < 0) break;
      if (at > from) tokens.push({ kind: "text", text: line.slice(from, at) });
      tokens.push({ kind: "withheld", text: WITHHELD });
      from = at + WITHHELD.length;
    }
    if (from < line.length || tokens.length === 0)
      tokens.push({ kind: "text", text: line.slice(from) });
    return { indent: 0, tokens };
  });
}

/** Display lines for a body: JSON re-indented by token when it lexes, else the text as captured. */
export function bodyLines(
  text: string,
  mediaType: string | undefined,
): { readonly lines: readonly Line[]; readonly formatted: boolean } {
  if ((mediaType ?? "").toLowerCase().includes("json")) {
    const json = jsonLines(text);
    if (json !== null) return { lines: json, formatted: true };
  }
  return { lines: textLines(text), formatted: false };
}
