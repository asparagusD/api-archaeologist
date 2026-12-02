// Test support for UI tests: builds the worker's value-free view models with the engine's real
// constructors, so UI tests never cast to a branded id and never import engine values
// themselves (layer rule: src/ui imports engine types only).
import { entryIdFromPosition } from "../../src/engine/model/ids.ts";
import type {
  DiagnosticGroup,
  EndpointDetail,
  EndpointRow,
  SafeText,
} from "../../src/engine/view/types.ts";
import type { EntryId } from "../../src/engine/model/ids.ts";
import { safeToken, ViewContext } from "../../src/engine/view/safe.ts";

type GroupInput = Omit<DiagnosticGroup, "count" | "entryIds"> & {
  readonly count?: number;
  /** Find numbers, 1-based, as the UI shows them. */
  readonly entryIds?: readonly number[];
};

export function group({ count = 1, entryIds = [], ...rest }: GroupInput): DiagnosticGroup {
  return { ...rest, count, entryIds: entryIds.map((n) => entryIdFromPosition(n - 1)) };
}

/** An entry id from a find number (1-based, as the UI shows it). */
export function findNumber(n: number): EntryId {
  return entryIdFromPosition(n - 1);
}

/** Display text made by the real Safe constructor (shape test and escaping), never a cast. */
export function safeText(text: string): SafeText {
  return safeToken(text, new ViewContext(), "url");
}

/** A detail view for a row with no parameters, bodies or times: the empty Overview (C9.4). */
export function emptyDetail(row: EndpointRow): EndpointDetail {
  const claim = {
    level: "Observed once" as const,
    kind: "observed" as const,
    support: 1,
    outOf: 1,
    limits: [],
    entryIds: [entryIdFromPosition(0)],
    entryCount: 1,
  };
  return {
    row,
    originalUrls: [],
    originalCount: 0,
    parameters: [],
    responseHeaders: [],
    cookieNames: [],
    auth: { authorizationSeen: 0, cookieSeen: 0, of: 1 },
    templateClaim: claim,
    segments: [],
    originalPaths: [],
    originalPathCount: 0,
    statusCounts: [],
    noResponse: 0,
    unknownStatus: 0,
    bodies: { request: 0, response: 0, of: 1 },
    traffic: { claim: { ...claim, kind: "inferred", rule: "A3-default" }, explanation: "" },
  };
}
