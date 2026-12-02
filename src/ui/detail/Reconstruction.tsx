// The reconstruction (C10.3, storyboard 2, ADR-0034): the first time an endpoint whose template
// has a parameter is opened in a session (a click, Enter or Space: arrow keys only move the
// cursor), up to three of its real observed paths stand stacked over the template, slide
// together, their varying segments crossfade into the parameter names, and the frame of the
// template's evidence level is uncovered in two strokes; then the count fades in. About 600 ms,
// once per endpoint per session, any key or click ends it (and still does its own job).
// Reduced motion: the resting block fades in once. At rest the block is the template with its
// parameters framed and the count: the original paths themselves stay listed below (constraint 6).
import { useLayoutEffect, useRef, useState, type CSSProperties } from "react";
import { play } from "../../motion/play";
import { prefersReducedMotion } from "../../motion/reducedMotion";
import { DURATION } from "../../motion/tokens";
import { EvidenceChip } from "../primitives/Chips";
import { Evidence } from "../primitives/Evidence";
import { count } from "./overviewText";
import {
  RECON_FADE_AT,
  RECON_NOTE_AT,
  RECON_OUTLINE_AT,
  RECON_TOTAL_MS,
  type ReconPlan,
} from "./reconstructionPlan";

interface Props {
  plan: ReconPlan;
  /** Endpoints this session has already shown it for, and this one's key. */
  played: Set<string>;
  playKey: string;
}

const ALL = (el: HTMLElement, selector: string) => [...el.querySelectorAll<HTMLElement>(selector)];

/** Starts every part of the sequence; returns the animations that started. */
function sequence(root: HTMLElement): Animation[] {
  const started: (Animation | null)[] = [];
  const at = (delay: number) => ({ input: "event" as const, delay });
  ALL(root, ".recon-path").forEach((line, k) => {
    if (k > 0)
      started.push(
        play(line, [{ transform: `translateY(${String(k * 100)}%)` }, { transform: "none" }], {
          duration: "travel",
          easing: "inOut",
          ...at(0),
        }),
      );
  });
  // The rows that slide onto the first one hand their equal segments over as they land, so
  // one copy is left (three stacked copies would draw heavier than the template at rest).
  for (const same of ALL(root, ".recon-path")
    .slice(1)
    .flatMap((line) => ALL(line, ".recon-same")))
    started.push(
      play(same, [{ opacity: 1 }, { opacity: 0 }], {
        duration: "exit",
        easing: "out",
        hold: true,
        ...at(DURATION.travel - DURATION.exit),
      }),
    );
  for (const cell of ALL(root, ".recon-path .recon-vary"))
    started.push(
      play(cell, [{ opacity: 1 }, { opacity: 0 }], {
        duration: "enter",
        easing: "out",
        hold: true,
        ...at(RECON_FADE_AT),
      }),
    );
  for (const name of ALL(root, ".recon-template .recon-name"))
    started.push(
      play(name, [{ opacity: 0 }, { opacity: 1 }], {
        duration: "enter",
        easing: "out",
        ...at(RECON_FADE_AT),
      }),
    );
  // Two strokes from the top-left corner: top then right, left then bottom. Each cover slides
  // off its edge inside a clip, so the pattern is uncovered where it lies, never stretched.
  const stroke = (selector: string, transform: string, second: boolean) => {
    for (const cover of ALL(root, selector))
      started.push(
        play(cover, [{ transform: "none" }, { transform }], {
          duration: "outline",
          easing: "inOut",
          hold: true,
          ...at(RECON_OUTLINE_AT + (second ? DURATION.outline : 0)),
        }),
      );
  };
  stroke(".recon-edge-top > i", "translateX(100%)", false);
  stroke(".recon-edge-left > i", "translateY(100%)", false);
  stroke(".recon-edge-right > i", "translateY(100%)", true);
  stroke(".recon-edge-bottom > i", "translateX(100%)", true);
  for (const note of ALL(root, ".recon-note"))
    started.push(
      play(note, [{ opacity: 0 }, { opacity: 1 }], {
        duration: "press",
        easing: "out",
        ...at(RECON_NOTE_AT),
      }),
    );
  return started.filter((a): a is Animation => a !== null);
}

export function Reconstruction({ plan, played, playKey }: Props) {
  const root = useRef<HTMLElement>(null);
  /** Stacked paths show only while the sequence runs; never again for this endpoint. */
  const [playing, setPlaying] = useState(
    () => plan.paths.length >= 2 && !played.has(playKey) && !prefersReducedMotion(),
  );

  useLayoutEffect(() => {
    const el = root.current;
    if (el === null || played.has(playKey)) return;
    if (!playing) {
      // Reduced motion (or nothing to stack): the resting block fades in, once.
      if (plan.paths.length >= 2 && prefersReducedMotion()) {
        play(el, [{ opacity: 0 }, { opacity: 1 }], { duration: "enter", easing: "out" });
        played.add(playKey);
      }
      return;
    }
    const animations = sequence(el);
    // A timer, not the animations, ends it (MOTION.md); a key or click jumps to the end and
    // is left to do its own job (no preventDefault).
    const done = () => {
      off();
      for (const a of animations) if (a.playState !== "finished") a.finish();
      played.add(playKey);
      setPlaying(false);
    };
    const timer = setTimeout(done, RECON_TOTAL_MS);
    const off = () => {
      clearTimeout(timer);
      window.removeEventListener("keydown", done, true);
      window.removeEventListener("pointerdown", done, true);
    };
    window.addEventListener("keydown", done, true);
    window.addEventListener("pointerdown", done, true);
    return () => {
      off();
      for (const a of animations) a.cancel();
    };
    // After it ends, `playing` is false and the key is recorded: a re-run starts nothing.
  }, [playing, plan.paths.length, played, playKey]);

  const cols = { "--recon-cols": plan.template.length } as CSSProperties;
  return (
    <section
      ref={root}
      className="recon"
      aria-labelledby="recon-title"
      data-playing={playing || undefined}
    >
      <h3 id="recon-title" className="section-caption">
        Template
      </h3>
      <div className="recon-stage" style={cols}>
        <p className="recon-line recon-template">
          {plan.template.map((c, i) => (
            <span key={i} className="recon-cell">
              <span className="recon-lit">/</span>
              {c.param ? (
                <Evidence level={plan.level} shape="frame" className="recon-frame">
                  <span className="recon-name">{c.text}</span>
                  {playing ? (
                    <span className="recon-edges" aria-hidden="true">
                      <span className="recon-edge-top">
                        <i />
                      </span>
                      <span className="recon-edge-right">
                        <i />
                      </span>
                      <span className="recon-edge-bottom">
                        <i />
                      </span>
                      <span className="recon-edge-left">
                        <i />
                      </span>
                    </span>
                  ) : null}
                </Evidence>
              ) : (
                <span className="recon-lit">{c.text}</span>
              )}
            </span>
          ))}
        </p>
        {playing
          ? plan.paths.map((p) => (
              <p key={p.key} className="recon-line recon-path" aria-hidden="true">
                {p.cells.map((text, i) => (
                  <span key={i} className="recon-cell">
                    <span className="recon-same">/</span>
                    {plan.template[i]?.param === true ? (
                      <span className="recon-vary">{text}</span>
                    ) : (
                      <span className="recon-same">{text}</span>
                    )}
                  </span>
                ))}
              </p>
            ))
          : null}
      </div>
      <p className="recon-note">
        <span>
          From {count(plan.originalPathCount)} original{" "}
          {plan.originalPathCount === 1 ? "path" : "paths"}
        </span>
        <EvidenceChip level={plan.level} />
        <span className="claim-support">
          {count(plan.support)} of {count(plan.outOf)}
        </span>
      </p>
    </section>
  );
}
