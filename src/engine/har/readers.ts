// Tolerant readers for untrusted HAR values (ADR-0004 rule table). Own properties only, so a
// `__proto__` or `constructor` key in the capture never supplies a field; `null` counts as
// absent; a value of the wrong type is reported as such and never coerced. None of them throws.

export type Read<T> =
  | { readonly state: "absent" }
  | { readonly state: "wrong" }
  | { readonly state: "ok"; readonly value: T };

const ABSENT: Read<never> = Object.freeze({ state: "absent" });
const WRONG: Read<never> = Object.freeze({ state: "wrong" });
const ok = <T>(value: T): Read<T> => ({ state: "ok", value });

/** A plain object (not null, not an array), or undefined. */
export function asObject(value: unknown): object | undefined {
  return typeof value === "object" && value !== null && !Array.isArray(value) ? value : undefined;
}

/** The own property `key` of `value`, or undefined for non-objects and inherited keys. */
export function readField(value: unknown, key: string): unknown {
  const object = asObject(value);
  if (object === undefined || !Object.hasOwn(object, key)) return undefined;
  return (object as Readonly<Record<string, unknown>>)[key];
}

function read<T>(value: unknown, key: string, check: (v: unknown) => v is T): Read<T> {
  const v = readField(value, key);
  if (v === undefined || v === null) return ABSENT;
  return check(v) ? ok(v) : WRONG;
}

const isString = (v: unknown): v is string => typeof v === "string";
const isFinite = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);
const isArray = (v: unknown): v is readonly unknown[] => Array.isArray(v);
const isObject = (v: unknown): v is object => asObject(v) !== undefined;

export const readString = (value: unknown, key: string) => read(value, key, isString);
export const readNumber = (value: unknown, key: string) => read(value, key, isFinite);
export const readArray = (value: unknown, key: string) => read(value, key, isArray);
export const readObject = (value: unknown, key: string) => read(value, key, isObject);

/** ASCII lower case only, so header comparison never depends on locale rules (F1). */
export function asciiLower(text: string): string {
  let out = "";
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i);
    out += c >= 65 && c <= 90 ? String.fromCharCode(c + 32) : text.charAt(i);
  }
  return out;
}
