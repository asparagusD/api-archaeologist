// Test support for UI tests: builds the worker's value-free view models with the engine's real
// constructors, so UI tests never cast to a branded id and never import engine values
// themselves (layer rule: src/ui imports engine types only).
import { entryIdFromPosition } from "../../src/engine/model/ids.ts";
import type { DiagnosticGroup } from "../../src/engine/view/types.ts";

type GroupInput = Omit<DiagnosticGroup, "count" | "entryIds"> & {
  readonly count?: number;
  /** Find numbers, 1-based, as the UI shows them. */
  readonly entryIds?: readonly number[];
};

export function group({ count = 1, entryIds = [], ...rest }: GroupInput): DiagnosticGroup {
  return { ...rest, count, entryIds: entryIds.map((n) => entryIdFromPosition(n - 1)) };
}
