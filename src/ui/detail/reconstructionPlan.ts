// The reconstruction's plan (C10.3, storyboard 2, ADR-0034): which observed paths can be shown
// collapsing into the template, and when each part of the sequence starts. Pure and from the
// Safe view-model only: the paths are the detail's own original paths (redacted like any path),
// never made up, and only those whose segments line up with the template's are used.
import type { EndpointDetail, EvidenceLevel } from "../../engine/view/types";
import { DURATION } from "../../motion/tokens";

/** At most this many observed paths are stacked (storyboard 2). */
export const RECONSTRUCT_PATHS = 3;

export interface ReconCell {
  readonly text: string;
  /** True for a parameter segment: a `{name}` the engine inferred. */
  readonly param: boolean;
}

export interface ReconPlan {
  /** The template's segments, each with its leading "/" added by the caller. */
  readonly template: readonly ReconCell[];
  /** Up to three observed paths, lowest find number first, as segment texts. */
  readonly paths: readonly { readonly key: string; readonly cells: readonly string[] }[];
  readonly level: EvidenceLevel;
  readonly originalPathCount: number;
  readonly support: number;
  readonly outOf: number;
}

const split = (path: string) => (path === "/" || path === "" ? [] : path.split("/").slice(1));

/** Null when the template has no parameter: there is nothing to reconstruct. */
export function reconstructionOf(d: EndpointDetail): ReconPlan | null {
  const template: ReconCell[] = d.segments.map((s) =>
    s.kind === "param" ? { text: `{${s.name}}`, param: true } : { text: s.text, param: false },
  );
  if (!template.some((c) => c.param)) return null;
  const lined = d.originalPaths
    .map((p) => ({
      key: String(p.path),
      cells: split(p.path),
      first: Math.min(...p.entryIds.map(Number)),
    }))
    .filter(
      (p) =>
        p.cells.length === template.length &&
        template.every((c, i) => c.param || c.text === p.cells[i]),
    )
    .sort((a, b) => a.first - b.first || (a.key < b.key ? -1 : a.key > b.key ? 1 : 0))
    .slice(0, RECONSTRUCT_PATHS);
  return {
    template,
    paths: lined.map(({ key, cells }) => ({ key, cells })),
    level: d.templateClaim.level,
    originalPathCount: d.originalPathCount,
    support: d.templateClaim.support,
    outOf: d.templateClaim.outOf,
  };
}

/** The sequence, from the motion tokens (about 600 ms in all):
 *  rows slide together (travel), the varying segments crossfade into the parameter (enter),
 *  the frame is uncovered in two strokes from its top-left corner (outline each), and the
 *  count fades in as the frame closes (press). */
export const RECON_FADE_AT = DURATION.travel - DURATION.exit;
export const RECON_OUTLINE_AT = RECON_FADE_AT + DURATION.enter;
export const RECON_TOTAL_MS = RECON_OUTLINE_AT + 2 * DURATION.outline;
export const RECON_NOTE_AT = RECON_TOTAL_MS - DURATION.press;
