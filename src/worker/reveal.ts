// Reveal (SPEC §5.3, A13): the one path by which an original value crosses to the UI. A reveal
// names one entry and one indexed field; anything else is refused. It lives in the worker, not
// the engine, so engine code (exports included) cannot import it (rules.json engine-is-pure).
import type { NormalizedEntry } from "../engine/model/entry";
import type { FieldRef, RevealedValue } from "../engine/view/types";

/** The original value at `field`, or undefined when the reference names no value. */
export function originalValue(entry: NormalizedEntry, field: FieldRef): string | undefined {
  const { index } = field;
  if (!Number.isSafeInteger(index) || index < 0) return undefined;
  switch (field.location) {
    case "request.header":
      return entry.request.headers[index]?.value;
    case "response.header":
      return entry.response?.headers[index]?.value;
    case "request.cookie":
      return entry.request.cookies[index]?.value;
    case "response.cookie":
      return entry.response?.cookies[index]?.value;
    case "request.query":
      return entry.request.query[index]?.value;
    case "request.form":
      return entry.request.postData?.params?.[index]?.value;
    default:
      return undefined;
  }
}

/** Brands a value the user deliberately asked to see; called only by the reveal handler. */
export const asRevealed = (raw: string): RevealedValue => raw as unknown as RevealedValue;
