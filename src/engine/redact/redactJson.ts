// JSON body redaction (A15, ADR-0016): the captured tokens are kept and only values change. A
// sensitive key (decoded from escapes) hides its whole value; a secret-shaped key is replaced;
// string values are redacted as free values (shape, embedded URLs, tokens). Tolerant: a truncated
// body is redacted to its end, and from the first syntax error the rest is redacted as text.
// Deeper than `maxBodyJsonDepth`: withheld whole. One linear pass; the input is never modified.
import { policy } from "../policy.ts";
import { isSensitiveName, type NameRule } from "./names.ts";
import { detectSecretValue } from "./valuePatterns.ts";
import {
  nameRuleId,
  redactText,
  redactValue,
  SegmentNumbers,
  type RedactionReport,
  type RedactLocation,
  type Side,
} from "./redact.ts";

const R = policy.redact.placeholder;

export type BodyRedaction =
  { readonly kind: "text"; readonly text: string } | { readonly kind: "too-deep" };

/** Index after the JSON string starting at `i` (its quote), or the text's end when unterminated. */
function stringEnd(text: string, i: number): number {
  for (let j = i + 1; j < text.length; j++) {
    const c = text.charCodeAt(j);
    if (c === 92) j++;
    else if (c === 34) return j + 1;
  }
  return text.length;
}

const ESCAPES: Readonly<Record<string, string>> = Object.freeze({
  b: "\b",
  f: "\f",
  n: "\n",
  r: "\r",
  t: "\t",
});

/** The text of a JSON string token (escapes decoded; a bad escape keeps its character). */
function decodeJsonString(raw: string): string {
  const inner = raw.slice(1, raw.length > 1 && raw.endsWith('"') ? -1 : undefined);
  let out = "";
  for (let i = 0; i < inner.length; i++) {
    const ch = inner.charAt(i);
    if (ch !== "\\" || i + 1 >= inner.length) {
      out += ch;
      continue;
    }
    const e = inner.charAt(++i);
    const hex = inner.slice(i + 1, i + 5);
    if (
      e === "u" &&
      hex.length === 4 &&
      [...hex].every((h) => "0123456789abcdefABCDEF".includes(h))
    ) {
      out += String.fromCharCode(parseInt(hex, 16));
      i += 4;
    } else out += Object.hasOwn(ESCAPES, e) ? (ESCAPES[e] as string) : e;
  }
  return out;
}

const isDelimiter = (ch: string) =>
  ch === "," || ch === "}" || ch === "]" || ch === ":" || " \t\r\n".includes(ch);

/** Index after the JSON value starting at `i`, counting nesting outside strings; linear. */
function valueEnd(text: string, i: number): number {
  const ch = text.charAt(i);
  if (ch === '"') return stringEnd(text, i);
  if (ch !== "{" && ch !== "[") {
    let j = i;
    while (j < text.length && !isDelimiter(text.charAt(j))) j++;
    return j;
  }
  let depth = 0;
  for (let j = i; j < text.length; j++) {
    const c = text.charAt(j);
    if (c === '"') j = stringEnd(text, j) - 1;
    else if (c === "{" || c === "[") depth++;
    else if ((c === "}" || c === "]") && --depth === 0) return j + 1;
  }
  return text.length;
}

interface Frame {
  readonly object: boolean;
  expectKey: boolean;
  keyRule?: NameRule;
}

/**
 * A JSON body redacted token by token (A15): a sensitive key (decoded from escapes) hides its
 * whole value; a secret-shaped key is replaced; string values are redacted as free values (shape,
 * embedded URLs, tokens). Tolerant: a truncated body is redacted up to its end, and from the first
 * syntax error on the rest is redacted as text. Deeper than `maxBodyJsonDepth`: withheld whole.
 */
export function redactJsonText(
  text: string,
  side: Side,
  report: RedactionReport,
  numbers = new SegmentNumbers(),
): BodyRedaction {
  const where: RedactLocation = `${side}.body`;
  const stack: Frame[] = [];
  let out = "";
  let i = 0;
  while (i < text.length) {
    const ch = text.charAt(i);
    const top = stack[stack.length - 1];
    if (" \t\r\n".includes(ch) || ch === ":") {
      out += ch;
      i++;
    } else if (ch === ",") {
      if (top?.object) {
        top.expectKey = true;
        delete top.keyRule;
      }
      out += ch;
      i++;
    } else if (ch === "}" || ch === "]") {
      stack.pop();
      out += ch;
      i++;
    } else if (top?.object && top.expectKey) {
      if (ch !== '"')
        return { kind: "text", text: out + redactText(text.slice(i), where, report, numbers) };
      const end = stringEnd(text, i);
      const key = decodeJsonString(text.slice(i, end));
      const byName = isSensitiveName(key, "json");
      if (byName !== undefined) top.keyRule = byName;
      const keyShape = detectSecretValue(key);
      if (keyShape !== undefined) report.add(where, keyShape);
      out += keyShape === undefined ? text.slice(i, end) : `"${R}"`;
      top.expectKey = false;
      i = end;
    } else if (top?.object && top.keyRule !== undefined) {
      const end = valueEnd(text, i);
      report.add(where, nameRuleId(top.keyRule));
      delete top.keyRule;
      out += `"${R}"`;
      i = end;
    } else if (ch === '"') {
      const end = stringEnd(text, i);
      const raw = text.slice(i, end);
      const value = decodeJsonString(raw);
      const redacted = redactValue(value, where, report, numbers);
      out += redacted === value ? raw : JSON.stringify(redacted);
      i = end;
    } else if (ch === "{" || ch === "[") {
      stack.push({ object: ch === "{", expectKey: ch === "{" });
      if (stack.length > policy.limits.maxBodyJsonDepth) {
        report.add(where, "body-too-deep");
        return { kind: "too-deep" };
      }
      out += ch;
      i++;
    } else if (ch === "-" || ch === "t" || ch === "f" || ch === "n" || (ch >= "0" && ch <= "9")) {
      const end = valueEnd(text, i);
      out += text.slice(i, end);
      i = end;
    } else {
      return { kind: "text", text: out + redactText(text.slice(i), where, report, numbers) };
    }
  }
  return { kind: "text", text: out };
}
