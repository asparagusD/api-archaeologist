// Sensitive-name rules (SPEC §5.2, ADR-0007, A14): decides from a name and where it was seen
// whether its value must be redacted, and names the rule that fired for the redaction report.
// Headers match `redact.headerNames` whole; every location matches `redact.nameTerms`: the whole
// name without separators, or, after splitting into ASCII words, a word or two adjacent words
// joined must equal a term (so `tokenizer` and `passwordless` stay visible, §9.4). Every cookie value is redacted
// (`redact.allCookies`), and names longer than `redact.maxNameLength` are redacted unsplit. One
// hand-written linear scan, no regex; the result holds only policy strings, never the name.
import { policy } from "../policy.ts";

/** Where a name was seen; `path` is a `;name=value` path parameter (A20). */
export type NameLocation = "header" | "query" | "form" | "json" | "cookie" | "path";

export type NameRule =
  | { readonly rule: "header-name"; readonly term: string }
  | { readonly rule: "name-term"; readonly term: string }
  | { readonly rule: "all-cookies" }
  | { readonly rule: "long-name" };

type CharClass = "lower" | "upper" | "digit" | "other";

function charClass(c: number): CharClass {
  if (c >= 97 && c <= 122) return "lower";
  if (c >= 65 && c <= 90) return "upper";
  if (c >= 48 && c <= 57) return "digit";
  return "other";
}

/** ASCII lower case without locale. */
function asciiLower(s: string): string {
  let out = "";
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    out += c >= 65 && c <= 90 ? String.fromCharCode(c + 32) : s.charAt(i);
  }
  return out;
}

/**
 * The ADR-0007 splitter: words of ASCII letters or digits, split at every other character, at
 * letter–digit and lower-to-upper boundaries, and before the last capital of an acronym run
 * followed by a lower-case letter (`APIKey` → `api`, `key`); lower-cased without locale.
 */
export function splitNameWords(name: string): string[] {
  const words: string[] = [];
  let start = -1;
  const end = (i: number) => {
    if (start >= 0) words.push(asciiLower(name.slice(start, i)));
    start = -1;
  };
  for (let i = 0; i < name.length; i++) {
    const cls = charClass(name.charCodeAt(i));
    if (cls === "other") {
      end(i);
      continue;
    }
    if (start >= 0) {
      const prev = charClass(name.charCodeAt(i - 1));
      const next = i + 1 < name.length ? charClass(name.charCodeAt(i + 1)) : "other";
      const letterDigit = (prev === "digit") !== (cls === "digit");
      const camel = prev === "lower" && cls === "upper";
      const acronymEnd = prev === "upper" && cls === "upper" && next === "lower";
      if (letterDigit || camel || acronymEnd) end(i);
    }
    if (start < 0) start = i;
  }
  end(name.length);
  return words;
}

const terms: ReadonlySet<string> = new Set(policy.redact.nameTerms);
const headerNames: ReadonlySet<string> = new Set(policy.redact.headerNames);

/**
 * The whole name without separators (SPEC §5.2's whole-name match in any case, so `pAsSwOrD`,
 * which splits like camel case, still matches), else the first term a word, or two adjacent
 * words joined, equals, in name order.
 */
function matchTerm(words: readonly string[]): string | undefined {
  const whole = words.join("");
  if (terms.has(whole)) return whole;
  for (let i = 0; i < words.length; i++) {
    const word = words[i] as string;
    if (terms.has(word)) return word;
    const next = words[i + 1];
    if (next !== undefined && terms.has(word + next)) return word + next;
  }
  return undefined;
}

/** The rule that makes this name's value sensitive at this location, or undefined. */
export function isSensitiveName(name: string, location: NameLocation): NameRule | undefined {
  if (location === "cookie" && policy.redact.allCookies) return { rule: "all-cookies" };
  if (name.length > policy.redact.maxNameLength) return { rule: "long-name" };
  if (location === "header") {
    const lname = asciiLower(name);
    if (headerNames.has(lname)) return { rule: "header-name", term: lname };
  }
  const term = matchTerm(splitNameWords(name));
  return term === undefined ? undefined : { rule: "name-term", term };
}
