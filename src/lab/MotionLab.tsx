// The motion page of the Stratum lab (C8.4): each UI duration token (all but fill and the three
// demo durations) played on a plain square with its own curve, the presence and shared-element
// helpers, the skippable stagger, and a reduced-motion preview. Each play toggles a real state;
// the animation only bridges to it.
import { useLayoutEffect, useRef, useState, type MouseEvent } from "react";
import { flip, measure, type Point } from "../motion/flip";
import { play, type Frame } from "../motion/play";
import { usePresence } from "../motion/presence";
import { previewReducedMotion, useReducedMotion } from "../motion/reducedMotion";
import { skippable } from "../motion/skip";
import { DURATION, STAGGER_ROW_MS, type DurationName } from "../motion/tokens";
import { Button } from "../ui/primitives/Button";

type Kind = "move" | "fade" | "scale" | "fill" | "wipe" | "press";
/** [off, on] resting frames; lab.css draws the same resting styles for data-on. */
const FRAMES: Record<Kind, [Frame, Frame]> = {
  move: [{ transform: "translateX(0)" }, { transform: "translateX(600%)" }],
  fade: [
    { opacity: 1, transform: "none" },
    { opacity: 0, transform: "translateY(4px)" },
  ],
  scale: [
    { opacity: 1, transform: "none" },
    { opacity: 0, transform: "scale(0.97)" },
  ],
  fill: [{ transform: "scaleX(1)" }, { transform: "scaleX(0)" }],
  wipe: [{ transform: "translateX(0)" }, { transform: "translateX(100%)" }],
  press: [{ transform: "none" }, { transform: "translateY(1px)" }],
};

const CURVE = { out: "--ease-out", inOut: "--ease-in-out", time: "--ease-time" } as const;

const ROWS: [DurationName, Kind, "out" | "inOut" | "time", string][] = [
  ["press", "press", "out", "button press, chip fill, copy check"],
  ["tooltip-in", "scale", "out", "tooltip appears"],
  ["tooltip-out", "scale", "out", "tooltip leaves"],
  ["enter", "fade", "out", "popover, dialog, toast enter"],
  ["exit", "fade", "out", "popover, dialog, toast leave"],
  ["slide", "move", "out", "tab underline"],
  ["reorder", "move", "inOut", "sort, 40 rows or fewer"],
  ["drain", "fill", "out", "hold released early"],
  ["wipe", "wipe", "out", "reveal cover slides off"],
  ["rehatch", "wipe", "out", "reveal cover slides back"],
  ["settle", "fade", "out", "row settles after import"],
  ["travel", "move", "inOut", "selection, row to header"],
  ["lift", "fade", "inOut", "import stratum lifts"],
  ["outline", "fill", "inOut", "reconstruction frame grows"],
  ["hold", "fill", "time", "press-and-hold reveal (a timer)"],
  ["crossfade", "fade", "out", "every reduced-motion replacement"],
];

function TokenRow({
  name,
  kind,
  easing,
  use,
}: {
  name: DurationName;
  kind: Kind;
  easing: "out" | "inOut" | "time";
  use: string;
}) {
  const [on, setOn] = useState(false);
  const shape = useRef<HTMLSpanElement>(null);
  const played = useRef(on);
  useLayoutEffect(() => {
    if (played.current === on || shape.current === null) return;
    played.current = on;
    const [off, onFrame] = FRAMES[kind];
    play(shape.current, on ? [off, onFrame] : [onFrame, off], { duration: name, easing });
  }, [on, kind, name, easing]);
  return (
    <tr>
      <th scope="row">
        <code>--dur-{name}</code>
      </th>
      <td className="lab-num">{DURATION[name]} ms</td>
      <td>
        <code>{CURVE[easing]}</code>
      </td>
      <td>{use}</td>
      <td>
        <span className={`lab-track lab-track-${kind}`}>
          <span ref={shape} className={`lab-shape lab-shape-${kind}`} data-on={on || undefined} />
        </span>
      </td>
      <td>
        <Button size="sm" aria-label={`Play --dur-${name}`} onClick={() => setOn((v) => !v)}>
          Play
        </Button>
      </td>
    </tr>
  );
}

function PresenceDemo() {
  const [open, setOpen] = useState(true);
  const ref = useRef<HTMLDivElement>(null);
  const mounted = usePresence(open, ref);
  return (
    <div className="lab-demo">
      <Button onClick={() => setOpen((v) => !v)}>{open ? "Hide panel" : "Show panel"}</Button>
      <div className="lab-demo-stage">
        {mounted && (
          <div ref={ref} className="lab-panel">
            Panel (opacity and 4 px rise; 180 ms in, 120 ms out)
          </div>
        )}
      </div>
    </div>
  );
}

function SharedDemo() {
  const [slot, setSlot] = useState<"a" | "b">("a");
  const chip = useRef<HTMLSpanElement>(null);
  const from = useRef<{ at: Point; input: "pointer" | "keyboard" } | null>(null);
  useLayoutEffect(() => {
    if (from.current === null || chip.current === null) return;
    flip(chip.current, from.current.at, from.current.input);
    from.current = null;
  }, [slot]);
  const move = (e: MouseEvent) => {
    if (chip.current !== null) {
      from.current = { at: measure(chip.current), input: e.detail === 0 ? "keyboard" : "pointer" };
    }
    setSlot((s) => (s === "a" ? "b" : "a"));
  };
  const el = (
    <span ref={chip} className="lab-chip-move">
      GET /orders/{"{id}"}
    </span>
  );
  return (
    <div className="lab-demo">
      <Button onClick={move}>Move (Enter or Space moves at once)</Button>
      <div className="lab-slots">
        <div className="lab-slot">{slot === "a" && el}</div>
        <div className="lab-slot lab-slot-b">{slot === "b" && el}</div>
      </div>
    </div>
  );
}

function StaggerDemo() {
  const list = useRef<HTMLOListElement>(null);
  const run = () => {
    const rows = [...(list.current?.children ?? [])] as HTMLElement[];
    const animations = rows.flatMap((row, i) => {
      const a = play(
        row,
        [
          { opacity: 0, transform: "translateY(4px)" },
          { opacity: 1, transform: "none" },
        ],
        {
          duration: "settle",
          easing: "out",
          delay: i * STAGGER_ROW_MS,
        },
      );
      return a === null ? [] : [a];
    });
    skippable(animations);
  };
  return (
    <div className="lab-demo">
      <Button onClick={run}>Settle 8 rows (Esc, a click or any key skips)</Button>
      <ol ref={list} className="lab-rows">
        {Array.from({ length: 8 }, (_, i) => (
          <li key={i}>row {i + 1}</li>
        ))}
      </ol>
    </div>
  );
}

export function MotionLab() {
  const reduced = useReducedMotion();
  const [preview, setPreview] = useState(false);
  const toggle = () => {
    previewReducedMotion(!preview);
    setPreview(!preview);
  };
  return (
    <>
      <h2>Reduced motion</h2>
      <label className="lab-inline">
        <input type="checkbox" checked={preview} onChange={toggle} />
        Preview reduced motion
      </label>
      <p className="lab-value">Now: {reduced ? "reduced (movement removed)" : "full"}</p>
      <h2>Durations and curves</h2>
      <table className="lab-table">
        <thead>
          <tr>
            <th scope="col">Token</th>
            <th scope="col">Value</th>
            <th scope="col">Curve</th>
            <th scope="col">Purpose</th>
            <th scope="col">Shape</th>
            <th scope="col">Action</th>
          </tr>
        </thead>
        <tbody>
          {ROWS.map(([name, kind, easing, use]) => (
            <TokenRow key={name} name={name} kind={kind} easing={easing} use={use} />
          ))}
        </tbody>
      </table>
      <h2>Presence</h2>
      <PresenceDemo />
      <h2>Shared element</h2>
      <SharedDemo />
      <h2>Stagger and skip</h2>
      <StaggerDemo />
    </>
  );
}
