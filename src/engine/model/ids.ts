// Branded ids (DATA_MODEL "Ids"). The functions below are their only constructors: a lint rule
// bans `as EntryId` and the other id casts everywhere else, so every id was range-checked once.
// They throw only on a caller bug (an internal counter out of range), never on capture input,
// and the message names the parameter, never a value.

declare const brand: unique symbol;
type Brand<T, B extends string> = T & { readonly [brand]: B };

/** Find number: 0-based position in `log.entries` + 1 (A9). */
export type EntryId = Brand<number, "EntryId">;
/** `ep-<n>`, n assigned after sorting candidates, so it is deterministic and carries no capture text. */
export type EndpointId = Brand<string, "EndpointId">;
/** One per import, from the client's counter; lets the client drop replies from an old worker. */
export type SessionId = Brand<number, "SessionId">;
/** Index into the session's body text table (DATA_MODEL NormalizedEntry). */
export type TextRef = Brand<number, "TextRef">;
/** Per session, increasing; a plain number because it never identifies capture data. */
export type RequestId = number;

function count(value: number, min: number, name: string): number {
  if (!Number.isSafeInteger(value) || value < min || value >= Number.MAX_SAFE_INTEGER) {
    throw new RangeError(`${name} must be a safe integer of at least ${min}`);
  }
  return value;
}

export function entryIdFromPosition(position: number): EntryId {
  return (count(position, 0, "position") + 1) as EntryId;
}

export function endpointId(n: number): EndpointId {
  return `ep-${count(n, 1, "endpoint number")}` as EndpointId;
}

export function sessionId(n: number): SessionId {
  return count(n, 1, "session number") as SessionId;
}

export function textRef(index: number): TextRef {
  return count(index, 0, "text index") as TextRef;
}
