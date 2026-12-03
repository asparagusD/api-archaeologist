// "Reveal original value" on one withheld value (C9.7b, SPEC §5.3, A13, ADR-0023, MOTION.md
// storyboard 3). A pointer holds the bar for the policy's time while a ring fills in place of
// the hatch; releasing early drains the ring and asks for nothing. Enter or Space opens a
// one-line confirm with the warning instead of a hold. The value comes from the worker's reveal
// request and lives only in this component's state: never in the store, never copied. It hides
// after the policy's seconds (paused while hovered or focused), on Hide, on window blur or a
// hidden page, when the endpoint or session changes, and when the component unmounts (tab
// change). The value is text, made visible by the worker like any Safe text.
import { RevealWipe } from "./RevealWipe";
import { useContext, useEffect, useRef, useState, type KeyboardEvent } from "react";
import type { FieldRef, RevealedValue } from "../../engine/view/types";
import { Withheld } from "../primitives/Evidence";
import { RevealContext } from "./RevealContext";
import { COUNTDOWN_TICK_MS, FETCHING_AFTER_MS } from "../../motion/timing";

type State =
  | { kind: "idle" }
  | { kind: "holding" }
  | { kind: "confirming" }
  | { kind: "pending"; slow: boolean }
  | { kind: "failed" }
  | { kind: "shown"; value: RevealedValue; first: boolean; left: number; kept: boolean };

interface Props {
  entryId: number;
  field: FieldRef;
  size?: "inline" | "code";
}

const warning = (seconds: number) =>
  `Shown for ${String(seconds)} s; never stored, copied or exported.`;

export function RevealValue({ entryId, field, size = "code" }: Props) {
  const ctx = useContext(RevealContext);
  const [state, setState] = useState<State>({ kind: "idle" });
  const [paused, setPaused] = useState(false);
  const hold = useRef<ReturnType<typeof setTimeout> | null>(null);
  /** Bumps on every hide, so a reply that arrives later is dropped. */
  const ask = useRef({ n: 0 });
  const bar = useRef<HTMLButtonElement>(null);
  const confirmButton = useRef<HTMLButtonElement>(null);
  const hideButton = useRef<HTMLButtonElement>(null);
  /** A keyboard reveal unmounts the focused Reveal button: focus goes to Hide instead. */
  const focusHide = useRef(false);
  const refocus = useRef(false);
  const target = `${ctx?.epoch ?? ""}|${String(entryId)}|${field.location}|${String(field.index)}`;

  const clearHold = () => {
    if (hold.current !== null) clearTimeout(hold.current);
    hold.current = null;
  };
  const hide = () => {
    clearHold();
    ask.current.n++;
    setPaused(false);
    setState({ kind: "idle" });
  };

  // A new endpoint, session, entry or field: hide and cancel any hold or request.
  const [seen, setSeen] = useState(target);
  if (seen !== target) {
    setSeen(target);
    setState({ kind: "idle" });
    setPaused(false);
  }
  useEffect(() => {
    const asked = ask.current;
    const held = hold;
    return () => {
      if (held.current !== null) clearTimeout(held.current);
      held.current = null;
      asked.n++;
    };
  }, [target]);

  const shown = state.kind === "shown";
  // The window loses focus or the page is hidden: hide, whatever "Keep shown" said.
  useEffect(() => {
    if (!shown) return;
    const asked = ask.current;
    const away = () => {
      asked.n++;
      setPaused(false);
      setState({ kind: "idle" });
    };
    const onHidden = () => {
      if (document.visibilityState === "hidden") away();
    };
    window.addEventListener("blur", away);
    document.addEventListener("visibilitychange", onHidden);
    return () => {
      window.removeEventListener("blur", away);
      document.removeEventListener("visibilitychange", onHidden);
    };
  }, [shown]);

  // The countdown, once a second, paused while hovered or focused or kept.
  const ticking = state.kind === "shown" && !state.kept && !paused;
  useEffect(() => {
    if (!ticking) return;
    const id = setInterval(() => {
      setState((s) => {
        if (s.kind !== "shown") return s;
        if (s.left <= 1) {
          ask.current.n++;
          return { kind: "idle" };
        }
        return { ...s, left: s.left - 1 };
      });
    }, COUNTDOWN_TICK_MS);
    return () => clearInterval(id);
  }, [ticking]);

  useEffect(() => {
    if (state.kind === "confirming") confirmButton.current?.focus();
    if (state.kind === "shown" && focusHide.current) {
      focusHide.current = false;
      hideButton.current?.focus();
    }
    if (state.kind === "idle" && refocus.current) {
      refocus.current = false;
      bar.current?.focus();
    }
  }, [state.kind]);

  if (ctx === null) return <Withheld size={size} />;
  const { reveal, holdMs, autoHideSeconds, revealCount } = ctx;

  const request = () => {
    clearHold();
    const n = ++ask.current.n;
    const first = revealCount === 0;
    setState({ kind: "pending", slow: false });
    const slow = setTimeout(() => {
      if (ask.current.n === n) setState({ kind: "pending", slow: true });
    }, FETCHING_AFTER_MS);
    void reveal(entryId, field).then((value) => {
      clearTimeout(slow);
      if (ask.current.n !== n) return;
      setState(
        value === null
          ? { kind: "failed" }
          : { kind: "shown", value, first, left: autoHideSeconds, kept: false },
      );
    });
  };

  const release = () => {
    if (state.kind !== "holding") return;
    clearHold();
    setState({ kind: "idle" });
  };

  const onKeyDown = (e: KeyboardEvent<HTMLButtonElement>) => {
    if (e.key !== "Enter" && e.key !== " ") return;
    e.preventDefault();
    if (state.kind === "idle" || state.kind === "failed") setState({ kind: "confirming" });
  };

  if (state.kind === "shown") {
    const within = (e: { currentTarget: HTMLElement; relatedTarget: EventTarget | null }) =>
      e.relatedTarget instanceof Node && e.currentTarget.contains(e.relatedTarget);
    return (
      <span
        className="reveal-shown"
        role="group"
        aria-label="Revealed original value"
        onPointerEnter={() => setPaused(true)}
        onPointerLeave={() => setPaused(false)}
        onFocus={() => setPaused(true)}
        onBlur={(e) => {
          if (!within(e)) setPaused(false);
        }}
      >
        <span className="reveal-value">
          {state.value}
          <RevealWipe />
        </span>
        <span className="reveal-timer" aria-live="off">
          {state.kept ? "shown until you leave" : `hides in ${String(state.left)} s`}
        </span>
        {state.kept ? null : (
          <button
            type="button"
            className="reveal-action"
            onClick={() => setState({ ...state, kept: true })}
          >
            Keep shown
          </button>
        )}
        <button
          ref={hideButton}
          type="button"
          className="reveal-action"
          onClick={() => {
            refocus.current = true;
            hide();
          }}
        >
          Hide
        </button>
        {state.first ? <span className="reveal-note">{warning(autoHideSeconds)}</span> : null}
      </span>
    );
  }

  return (
    <span className="reveal" data-state={state.kind}>
      <button
        ref={bar}
        type="button"
        className="reveal-bar"
        // The visible word first, then the action (C11.1, WCAG 2.5.3 Label in Name).
        aria-label="[REDACTED], Reveal original value"
        aria-expanded={state.kind === "confirming"}
        onPointerDown={(e) => {
          if (e.button !== 0 || state.kind === "pending") return;
          e.currentTarget.setPointerCapture?.(e.pointerId);
          clearHold();
          setState({ kind: "holding" });
          hold.current = setTimeout(request, holdMs);
        }}
        onPointerUp={release}
        onPointerCancel={release}
        onLostPointerCapture={release}
        onKeyDown={onKeyDown}
        onClick={(e) => {
          // A screen reader's activation has no pointer: it gets the confirm step too.
          if (e.detail === 0 && (state.kind === "idle" || state.kind === "failed"))
            setState({ kind: "confirming" });
        }}
      >
        <Withheld size={size} />
        <span className="reveal-ring" aria-hidden="true">
          <span className="reveal-track" />
          <span className="reveal-half" data-half="r">
            <span className="reveal-arc" />
          </span>
          <span className="reveal-half" data-half="l">
            <span className="reveal-arc" />
          </span>
        </span>
      </button>
      <span className="reveal-hint" aria-hidden="true">
        {state.kind === "holding" ? "Hold to reveal" : "Reveal original value"}
      </span>
      {state.kind === "pending" && state.slow ? (
        <span className="reveal-status" role="status">
          fetching
        </span>
      ) : null}
      {state.kind === "failed" ? (
        <span className="reveal-status" role="status">
          Could not reveal this value
        </span>
      ) : null}
      {state.kind === "confirming" ? (
        <span
          className="reveal-confirm"
          role="group"
          aria-label="Reveal original value"
          onKeyDown={(e) => {
            if (e.key !== "Escape") return;
            e.preventDefault();
            refocus.current = true;
            setState({ kind: "idle" });
          }}
        >
          <span>{warning(autoHideSeconds)}</span>
          <button
            ref={confirmButton}
            type="button"
            className="reveal-action"
            onClick={() => {
              focusHide.current = true;
              request();
            }}
          >
            Reveal
          </button>
          <button
            type="button"
            className="reveal-action"
            onClick={() => {
              refocus.current = true;
              setState({ kind: "idle" });
            }}
          >
            Cancel
          </button>
        </span>
      ) : null}
    </span>
  );
}
