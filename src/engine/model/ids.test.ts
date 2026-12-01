import { describe, expect, it } from "vitest";
import {
  endpointId,
  entryIdFromPosition,
  sessionId,
  textRef,
  type EntryId,
  type SessionId,
} from "./ids.ts";

describe("ids", () => {
  it("makes the find number from the 0-based position (A9)", () => {
    expect(entryIdFromPosition(0)).toBe(1);
    expect(entryIdFromPosition(41)).toBe(42);
  });

  it("makes the other ids from 1-based counters and table indexes", () => {
    expect(endpointId(1)).toBe("ep-1");
    expect(sessionId(3)).toBe(3);
    expect(textRef(0)).toBe(0);
  });

  it("refuses positions and counters that are not safe integers in range", () => {
    for (const bad of [-1, 1.5, Number.NaN, Number.MAX_SAFE_INTEGER]) {
      expect(() => entryIdFromPosition(bad)).toThrow(RangeError);
    }
    for (const bad of [0, -2, 2.5]) {
      expect(() => endpointId(bad)).toThrow(RangeError);
      expect(() => sessionId(bad)).toThrow(RangeError);
    }
    expect(() => textRef(-1)).toThrow(RangeError);
  });

  it("does not accept a plain number or another id where an EntryId is expected", () => {
    // @ts-expect-error: a plain number is not an EntryId
    const fromNumber: EntryId = 5;
    // @ts-expect-error: a SessionId is not an EntryId
    const fromSession: EntryId = sessionId(1) satisfies SessionId;
    const id: number = entryIdFromPosition(0); // an EntryId still reads as a number
    expect([fromNumber, fromSession, id]).toEqual([5, 1, 1]);
  });
});
