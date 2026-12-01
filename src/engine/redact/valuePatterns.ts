// Secret value detectors (ADR-0007, ADR-0016, A14): a value is hidden whatever its name when the
// whole value has a credential's shape. Each detector is anchored on the whole value and linear:
// hand-written scans, or a bounded policy pattern whose quantified classes exclude the next
// literal, so no input backtracks. Every shape and bound comes from `policy.redact`; the result is
// a rule id, never the value. Identifiers (UUID, ULID, 24-hex ObjectId) are not secrets by shape.
import { policy } from "../policy.ts";

export type ValueRule =
  "bearer" | "basic" | "jwt" | "key-prefix" | "opaque-hex" | "opaque-base64url";

// Policy strings, never capture text, become the only regexes here.
const bearer = new RegExp(policy.redact.bearer);
const basic = new RegExp(policy.redact.basic);
const jwt = new RegExp(policy.redact.jwt);

const isDigit = (c: number) => c >= 48 && c <= 57;
const isUpper = (c: number) => c >= 65 && c <= 90;
const isLower = (c: number) => c >= 97 && c <= 122;
const isHex = (c: number) => isDigit(c) || (c >= 65 && c <= 70) || (c >= 97 && c <= 102);
/** base64url alphabet: letters, digits, `-`, `_`. */
const isTokenChar = (c: number) => isDigit(c) || isUpper(c) || isLower(c) || c === 45 || c === 95;

/** The body without at most `opaqueMaxPadding` trailing `=` or `%3D` (as captured, ADR-0014). */
export function withoutPadding(s: string): string {
  let body = s;
  for (let i = 0; i < policy.redact.opaqueMaxPadding; i++) {
    if (body.endsWith("=")) body = body.slice(0, -1);
    else if (body.slice(-3).toUpperCase() === "%3D") body = body.slice(0, -3);
    else break;
  }
  return body;
}

/** ADR-0009/0014: base64url within the policy bounds, with upper case, lower case and a digit. */
export function isOpaqueBase64url(s: string): boolean {
  const { opaqueBase64urlMinLength: min, opaqueBase64urlMaxLength: max } = policy.redact;
  const body = withoutPadding(s);
  if (body.length < min || body.length > max) return false;
  let upper = false;
  let lower = false;
  let digit = false;
  for (let i = 0; i < body.length; i++) {
    const c = body.charCodeAt(i);
    if (!isTokenChar(c)) return false;
    upper ||= isUpper(c);
    lower ||= isLower(c);
    digit ||= isDigit(c);
  }
  return upper && lower && digit;
}

/** ADR-0007: the policy JWT shape; also used for URL path segments (A20). */
export const isJwt = (s: string): boolean => jwt.test(s);

/** Hex in the policy bounds with a letter a–f and a digit, in one case (not a long number). */
function isOpaqueHex(s: string): boolean {
  const { valueHexMinLength: min, valueHexMaxLength: max } = policy.redact;
  if (s.length < min || s.length > max) return false;
  let digit = false;
  let upper = false;
  let lower = false;
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    if (!isHex(c)) return false;
    digit ||= isDigit(c);
    upper ||= isUpper(c);
    lower ||= isLower(c);
  }
  return digit && upper !== lower;
}

/** A known vendor prefix followed by a bounded run of base64url characters or `.` (case-sensitive). */
function hasKeyPrefix(s: string): boolean {
  const { keyPrefixes, keyPrefixMinTail: min, keyPrefixMaxTail: max } = policy.redact;
  for (const prefix of keyPrefixes) {
    if (!s.startsWith(prefix)) continue;
    const tail = s.length - prefix.length;
    if (tail < min || tail > max) continue;
    let ok = true;
    for (let i = prefix.length; i < s.length && ok; i++) {
      const c = s.charCodeAt(i);
      ok = isTokenChar(c) || c === 46; // `.`: GitLab tokens may carry dot-separated parts
    }
    if (ok) return true;
  }
  return false;
}

/** The first detector the whole value matches, in a fixed order, or undefined. */
export function detectSecretValue(value: string): ValueRule | undefined {
  if (bearer.test(value)) return "bearer";
  if (basic.test(value)) return "basic";
  if (isJwt(value)) return "jwt";
  if (hasKeyPrefix(value)) return "key-prefix";
  if (isOpaqueHex(value)) return "opaque-hex";
  if (isOpaqueBase64url(value)) return "opaque-base64url";
  return undefined;
}
