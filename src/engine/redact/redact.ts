// Redaction of every location (SPEC §5.2, ADR-0007, ADR-0009, ADR-0016, A15, A20, A24): pure
// functions that take raw evidence and return redacted copies, counting each redaction by
// location and rule in a RedactionReport. The stored evidence is never modified. Name rules
// (names.ts) hide a value by its name; value detectors (valuePatterns.ts) hide a value or token
// by its shape. URLs anywhere (headers, query values, JSON strings, text) go through the URL
// redactor. JSON bodies keep their captured tokens; a sensitive key hides its whole value, and a
// body deeper than the policy limit is withheld whole (redactJson.ts). Scans are linear; the
// replacement text is the policy placeholder. Running any function twice equals running it once.
import { opacity } from "../endpoints/report.ts";
import type { Header, NameValue, PostParam } from "../model/entry.ts";
import { policy } from "../policy.ts";
import { isSensitiveName, type NameLocation, type NameRule } from "./names.ts";
import { detectSecretValue, type ValueRule } from "./valuePatterns.ts";

export type Side = "request" | "response";
export type RedactLocation =
  `${Side}.header` | `${Side}.cookie` | `${Side}.body` | "query" | "url" | "form";

const R = policy.redact.placeholder;

/** Counts by location and rule; value-free, so it may reach the UI and exports. */
export class RedactionReport {
  private readonly counts = new Map<
    string,
    { location: RedactLocation; rule: string; count: number }
  >();
  add(location: RedactLocation, rule: string): void {
    const key = `${location}\n${rule}`;
    const row = this.counts.get(key);
    if (row === undefined) this.counts.set(key, { location, rule, count: 1 });
    else row.count++;
  }
  entries(): { location: RedactLocation; rule: string; count: number }[] {
    const text = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);
    return [...this.counts.values()]
      .map((r) => ({ ...r }))
      .sort((a, b) => text(a.location, b.location) || text(a.rule, b.rule));
  }
}

/** `REDACTED-<n>` numbers for withheld path segments, by distinct value (A20). */
export class SegmentNumbers {
  private readonly numbers = new Map<string, number>();
  number(value: string): number {
    let n = this.numbers.get(value);
    if (n === undefined) this.numbers.set(value, (n = this.numbers.size + 1));
    return n;
  }
}

export const nameRuleId = (r: NameRule): string => ("term" in r ? `${r.rule}:${r.term}` : r.rule);

function decode(s: string, plusIsSpace: boolean): string {
  try {
    return decodeURIComponent(plusIsSpace ? s.replaceAll("+", " ") : s);
  } catch {
    return s;
  }
}

/** A detector on the raw value, then on its percent-decoded form. */
function valueRule(raw: string, decoded = raw): ValueRule | undefined {
  return detectSecretValue(raw) ?? (decoded === raw ? undefined : detectSecretValue(decoded));
}

// ---- URLs ------------------------------------------------------------------------------------

function redactPairs(
  text: string,
  where: RedactLocation,
  as: NameLocation,
  report: RedactionReport,
): string {
  return text
    .split("&")
    .map((piece) => {
      const eq = piece.indexOf("=");
      if (eq < 0) {
        const rule = valueRule(piece, decode(piece, true));
        if (rule === undefined) return piece;
        report.add(where, rule);
        return R;
      }
      const name = piece.slice(0, eq);
      const value = piece.slice(eq + 1);
      const byName = isSensitiveName(decode(name, true), as);
      const rule =
        byName === undefined ? valueRule(value, decode(value, true)) : nameRuleId(byName);
      if (rule === undefined) return piece;
      report.add(where, rule);
      return `${name}=${R}`;
    })
    .join("&");
}

function redactSegment(
  segment: string,
  where: RedactLocation,
  report: RedactionReport,
  numbers: SegmentNumbers,
): string {
  const semi = segment.indexOf(";");
  const base = semi < 0 ? segment : segment.slice(0, semi);
  let out = base;
  const how = base === "" ? "shown" : opacity(base);
  const rule = how === "shown" ? valueRule(base, decode(base, false)) : undefined;
  if (how === "whole" || rule !== undefined) {
    report.add(where, rule ?? "opaque-segment");
    out = `REDACTED-${numbers.number(base)}`;
  } else if (how === "stem") {
    report.add(where, "opaque-segment");
    const dot = base.lastIndexOf(".");
    out = `REDACTED-${numbers.number(base.slice(0, dot))}${base.slice(dot)}`;
  }
  if (semi < 0) return out;
  // `;name=value` path parameters (A20) follow the name rules, like query pairs.
  const params = segment
    .slice(semi + 1)
    .split(";")
    .map((p) => redactPairs(p, where, "path", report));
  return [out, ...params].join(";");
}

const isSchemeChar = (c: number) =>
  (c >= 97 && c <= 122) ||
  (c >= 65 && c <= 90) ||
  (c >= 48 && c <= 57) ||
  c === 43 ||
  c === 45 ||
  c === 46;

/** Userinfo, path segments, `;` parameters, query pairs and the fragment (pairs or path) of a URL. */
export function redactUrl(
  url: string,
  report: RedactionReport,
  numbers: SegmentNumbers,
  where: RedactLocation = "url",
): string {
  let head = "";
  let rest = url;
  const schemeEnd = url.indexOf("://");
  let scheme = schemeEnd > 0;
  for (let i = 0; i < schemeEnd && scheme; i++) scheme = isSchemeChar(url.charCodeAt(i));
  if (scheme) {
    const start = schemeEnd + 3;
    let end = start;
    while (end < url.length && !"/?#".includes(url.charAt(end))) end++;
    let authority = url.slice(start, end);
    const at = authority.lastIndexOf("@");
    if (at >= 0) {
      report.add(where, "userinfo");
      authority = `REDACTED@${authority.slice(at + 1)}`;
    }
    head = url.slice(0, start) + authority;
    rest = url.slice(end);
  }
  const hash = rest.indexOf("#");
  const beforeHash = hash < 0 ? rest : rest.slice(0, hash);
  const q = beforeHash.indexOf("?");
  const path = q < 0 ? beforeHash : beforeHash.slice(0, q);
  const segments = (p: string) =>
    p
      .split("/")
      .map((s) => redactSegment(s, where, report, numbers))
      .join("/");
  let out = head + segments(path);
  if (q >= 0) out += `?${redactPairs(beforeHash.slice(q + 1), where, "query", report)}`;
  if (hash >= 0) {
    const fragment = rest.slice(hash + 1);
    out += `#${fragment.includes("=") ? redactPairs(fragment, where, "query", report) : segments(fragment)}`;
  }
  return out;
}

// ---- Free text -------------------------------------------------------------------------------

/** Characters of a token in text: letters, digits and `. _ ~ - + /` (JWTs, keys, base64). */
const isTextTokenChar = (c: number) =>
  (c >= 97 && c <= 122) ||
  (c >= 65 && c <= 90) ||
  (c >= 48 && c <= 57) ||
  c === 46 ||
  c === 95 ||
  c === 126 ||
  c === 45 ||
  c === 43 ||
  c === 47;
/** Between a name and its value: whitespace and `= : " ' > ;` (query, headers, JSON, XML, multipart). */
const isNameValueGap = (s: string) => {
  for (let i = 0; i < s.length; i++) if (!" \t\r\n=:\"'>;".includes(s.charAt(i))) return false;
  return true;
};
const isSpaceOnly = (s: string) => s.length > 0 && s.trim() === "";
const asciiLower = (s: string) =>
  s.replace(/[A-Z]/g, (c) => String.fromCharCode(c.charCodeAt(0) + 32));

function redactTokens(text: string, where: RedactLocation, report: RedactionReport): string {
  let out = "";
  let prev: string | undefined;
  let gapStart = 0;
  let i = 0;
  while (i < text.length) {
    if (!isTextTokenChar(text.charCodeAt(i))) {
      out += text.charAt(i++);
      continue;
    }
    let j = i;
    while (j < text.length && isTextTokenChar(text.charCodeAt(j))) j++;
    const token = text.slice(i, j);
    const gap = text.slice(gapStart, i);
    const scheme = prev === undefined ? "" : asciiLower(prev);
    let rule: string | undefined;
    if ((scheme === "bearer" || scheme === "basic") && isSpaceOnly(gap)) rule = scheme;
    else if (prev !== undefined && isNameValueGap(gap)) {
      const byName = isSensitiveName(prev, "json");
      if (byName?.rule === "name-term") rule = nameRuleId(byName);
    }
    rule ??= detectSecretValue(token);
    if (rule === undefined) out += token;
    else {
      report.add(where, rule);
      out += R;
    }
    prev = token;
    gapStart = j;
    i = j;
  }
  return out;
}

/** Text with absolute URLs redacted as URLs and every other token tested (ADR-0016). */
export function redactText(
  text: string,
  where: Side | RedactLocation,
  report: RedactionReport,
  numbers = new SegmentNumbers(),
): string {
  const location: RedactLocation =
    where === "request" || where === "response" ? `${where}.body` : where;
  const lower = asciiLower(text);
  let out = "";
  let from = 0;
  for (;;) {
    const http = lower.indexOf("http", from);
    const start =
      http < 0
        ? -1
        : lower.startsWith("http://", http) || lower.startsWith("https://", http)
          ? http
          : -2;
    if (start === -2) {
      out += redactTokens(text.slice(from, http + 4), location, report);
      from = http + 4;
      continue;
    }
    if (start < 0) return out + redactTokens(text.slice(from), location, report);
    let end = start;
    while (end < text.length && !" \t\r\n\"'<>`".includes(text.charAt(end))) end++;
    out += redactTokens(text.slice(from, start), location, report);
    out += redactUrl(text.slice(start, end), report, numbers, location);
    from = end;
  }
}

/** A free-standing value: hidden whole by shape, else redacted as text. */
export function redactValue(
  value: string,
  where: RedactLocation,
  report: RedactionReport,
  numbers: SegmentNumbers,
): string {
  const rule = detectSecretValue(value);
  if (rule === undefined) return redactText(value, where, report, numbers);
  report.add(where, rule);
  return R;
}

// ---- Headers, cookies, query, form -----------------------------------------------------------

/** One `name=value` cookie piece: name kept unless secret-shaped, value hidden; no `=`: hidden (A24). */
function redactCookiePair(piece: string, where: RedactLocation, report: RedactionReport): string {
  const lead = piece.length - piece.trimStart().length;
  const body = piece.slice(lead);
  if (body === "") return piece;
  report.add(where, "all-cookies");
  const eq = body.indexOf("=");
  if (eq < 0) return piece.slice(0, lead) + R;
  const name = body.slice(0, eq);
  return `${piece.slice(0, lead)}${detectSecretValue(name.trim()) === undefined ? name : R}=${R}`;
}

export function redactHeaders(
  headers: readonly Header[],
  side: Side,
  report: RedactionReport,
  numbers: SegmentNumbers,
): Header[] {
  const where: RedactLocation = `${side}.header`;
  const urlHeaders: readonly string[] = policy.redact.urlHeaders;
  return headers.map((h) => {
    let value: string;
    if (h.lname === "cookie")
      value = h.value
        .split(";")
        .map((p) => redactCookiePair(p, where, report))
        .join(";");
    else if (h.lname === "set-cookie") {
      value = h.value
        .split("\n")
        .map((line) => {
          const semi = line.indexOf(";");
          const pair = semi < 0 ? line : line.slice(0, semi);
          return redactCookiePair(pair, where, report) + (semi < 0 ? "" : line.slice(semi));
        })
        .join("\n");
    } else {
      const byName = isSensitiveName(h.name, "header");
      if (byName !== undefined) {
        report.add(where, nameRuleId(byName));
        value = R;
      } else if (urlHeaders.includes(h.lname)) value = redactUrl(h.value, report, numbers, where);
      else value = redactValue(h.value, where, report, numbers);
    }
    return { name: h.name, lname: h.lname, value };
  });
}

export function redactCookies(
  cookies: readonly NameValue[],
  side: Side,
  report: RedactionReport,
): NameValue[] {
  const where: RedactLocation = `${side}.cookie`;
  return cookies.map((c) => {
    const byName = isSensitiveName(c.name, "cookie");
    if (byName !== undefined) report.add(where, nameRuleId(byName));
    const name = detectSecretValue(c.name) === undefined ? c.name : R;
    return { name, value: byName === undefined ? c.value : R };
  });
}

/** Decoded query pairs (`request.query`). */
export function redactQuery(
  pairs: readonly NameValue[],
  report: RedactionReport,
  numbers = new SegmentNumbers(),
): NameValue[] {
  return pairs.map((p) => {
    const byName = isSensitiveName(p.name, "query");
    if (byName === undefined)
      return { name: p.name, value: redactValue(p.value, "query", report, numbers) };
    report.add("query", nameRuleId(byName));
    return { name: p.name, value: R };
  });
}

/** `postData.params`: values by name or shape; a secret-shaped file name is hidden too. */
export function redactForm(
  params: readonly PostParam[],
  report: RedactionReport,
  numbers = new SegmentNumbers(),
): PostParam[] {
  return params.map((p) => {
    const out: { -readonly [K in keyof PostParam]: PostParam[K] } = { name: p.name };
    if (p.value !== undefined) {
      const byName = isSensitiveName(p.name, "form");
      if (byName !== undefined) report.add("form", nameRuleId(byName));
      out.value = byName === undefined ? redactValue(p.value, "form", report, numbers) : R;
    }
    if (p.fileName !== undefined) {
      const hidden = opacity(p.fileName) !== "shown" || detectSecretValue(p.fileName) !== undefined;
      if (hidden) report.add("form", "opaque-file-name");
      out.fileName = hidden ? R : p.fileName;
    }
    if (p.contentType !== undefined) out.contentType = p.contentType;
    return out;
  });
}

/** An `application/x-www-form-urlencoded` body. */
export function redactFormText(text: string, report: RedactionReport): string {
  return redactPairs(text, "form", "form", report);
}
