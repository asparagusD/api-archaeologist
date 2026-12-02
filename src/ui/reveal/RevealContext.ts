// What a withheld value needs to offer "Reveal original value" (C9.7b): the revealer, the policy's
// hold and auto-hide times, the session's reveal count, and an epoch that changes with the
// endpoint and the session, so a revealed value hides when either changes. Without a provider a
// withheld value is only the hatched bar.
import { createContext } from "react";
import type { Reveal } from "./revealer";

export interface RevealSettings {
  readonly reveal: Reveal;
  readonly holdMs: number;
  readonly autoHideSeconds: number;
  /** `session:endpoint`: a change hides every revealed value and cancels every hold. */
  readonly epoch: string;
  /** Values revealed this session before this one (0: show the first-time warning). */
  readonly revealCount: number;
}

export const RevealContext = createContext<RevealSettings | null>(null);
