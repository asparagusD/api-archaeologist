// Our own scans of JSON text (ADR-0003): a string- and escape-aware nesting pre-scan that runs
// before JSON.parse, and a grammar check that runs only after JSON.parse failed, to find where.
// Positions come from these scans, never from the engine's error message, which may quote the
// file. Both read char codes only and return numbers; neither copies any text.

const QUOTE = 34; // "
const BACKSLASH = 92;
const OPEN = new Set([123, 91]); // { [
const CLOSE = new Set([125, 93]); // } ]
const ESCAPES = new Set([34, 92, 47, 98, 102, 110, 114, 116]); // " \ / b f n r t

const isHex = (c: number) => (c >= 48 && c <= 57) || (c >= 65 && c <= 70) || (c >= 97 && c <= 102);

/** True when brackets outside strings nest deeper than `limit` (the root counts as level 1). */
export function nestsDeeperThan(text: string, limit: number): boolean {
  let depth = 0;
  let inString = false;
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i);
    if (inString) {
      if (c === BACKSLASH) i++;
      else if (c === QUOTE) inString = false;
    } else if (c === QUOTE) {
      inString = true;
    } else if (OPEN.has(c)) {
      if (++depth > limit) return true;
    } else if (CLOSE.has(c) && depth > 0) {
      depth--;
    }
  }
  return false;
}

/**
 * Offset of the first character that breaks the JSON grammar, `text.length` when the text ends
 * before the value is complete, or -1 when the text is valid JSON. Recursion depth is bounded:
 * callers run it only after `nestsDeeperThan` passed with the policy depth.
 */
export function firstSyntaxError(text: string): number {
  let i = 0;
  const at = () => (i < text.length ? text.charCodeAt(i) : -1);
  const ws = () => {
    for (let c = at(); c === 32 || c === 9 || c === 10 || c === 13; c = at()) i++;
  };
  const digits = (): boolean => {
    const start = i;
    while (at() >= 48 && at() <= 57) i++;
    return i > start;
  };
  const word = (w: string): boolean => {
    for (let k = 0; k < w.length; k++, i++) if (at() !== w.charCodeAt(k)) return false;
    return true;
  };
  const string = (): boolean => {
    i++; // opening quote
    for (let c = at(); c !== QUOTE; c = at()) {
      if (c < 0x20) return false; // end of text (-1) or an unescaped control character
      if (c === BACKSLASH) {
        i++;
        const e = at();
        if (e === 117) {
          i++; // u
          for (let k = 0; k < 4; k++, i++) if (!isHex(at())) return false;
          continue;
        }
        if (!ESCAPES.has(e)) return false;
      }
      i++;
    }
    i++;
    return true;
  };
  const number = (): boolean => {
    if (at() === 45) i++; // -
    if (at() === 48) i++;
    else if (!digits()) return false;
    if (at() === 46) {
      i++;
      if (!digits()) return false;
    }
    if (at() === 101 || at() === 69) {
      i++;
      if (at() === 43 || at() === 45) i++;
      if (!digits()) return false;
    }
    return true;
  };
  const members = (close: number, member: () => boolean): boolean => {
    i++; // opening bracket
    ws();
    if (at() !== close) {
      for (;;) {
        if (!member()) return false;
        ws();
        if (at() === close) break;
        if (at() !== 44) return false; // ,
        i++;
      }
    }
    i++; // closing bracket
    return true;
  };
  const value = (): boolean => {
    ws();
    const c = at();
    if (c === 123) {
      return members(125, () => {
        ws();
        if (at() !== QUOTE || !string()) return false;
        ws();
        if (at() !== 58) return false; // :
        i++;
        return value();
      });
    }
    if (c === 91) return members(93, value);
    if (c === QUOTE) return string();
    if (c === 45 || (c >= 48 && c <= 57)) return number();
    if (c === 116) return word("true");
    if (c === 102) return word("false");
    if (c === 110) return word("null");
    return false;
  };
  if (!value()) return Math.min(i, text.length);
  ws();
  return i < text.length ? i : -1;
}

/** 1-based line and column (UTF-16 units) of an offset; \n, \r\n and \r each end a line. */
export function lineAndColumn(text: string, offset: number): { line: number; column: number } {
  let line = 1;
  let lineStart = 0;
  for (let i = 0; i < offset; i++) {
    const c = text.charCodeAt(i);
    if (c === 10 || (c === 13 && text.charCodeAt(i + 1) !== 10)) {
      line++;
      lineStart = i + 1;
    }
  }
  return { line, column: offset - lineStart + 1 };
}
