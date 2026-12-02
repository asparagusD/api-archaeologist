// The Key (C9.9a, handoff S05a, S05b): what every mark in the app means. KeySummary is the
// title bar's popover (Key, Ctrl L): the four line styles, the presence pie and the find number,
// each with its sample and a few words, then Full reference and the strip toggle. KeyPage is the
// full reference in the main panel: each line style beside a live example drawn by the grammar
// components themselves, the four evidence levels of SPEC Feature 7 in their exact words, presence,
// find numbers, methods, status and traffic classes. Examples are labelled as examples; nothing
// here is read from a capture.
import { useEffect, useRef, type ReactNode } from "react";
import type { EvidenceLevel } from "../../engine/view/types";
import { Button } from "../primitives/Button";
import { EvidenceRule, Evidence, Withheld, WithheldRule } from "../primitives/Evidence";
import { MethodLabel, StatusClassChip, TrafficChip } from "../primitives/Chips";
import { FindNumber } from "../primitives/FindNumber";
import { PresenceKeySample } from "../primitives/PresencePie";
import type { TrafficClass } from "../../engine/view/types";

interface StyleRow {
  readonly word: string;
  readonly sample: ReactNode;
  readonly short: string;
  readonly long: string;
  readonly example: ReactNode;
}

const STYLES: readonly StyleRow[] = [
  {
    word: "Observed",
    sample: <EvidenceRule level="Observed multiple times" />,
    short: "Seen in the capture",
    long: "Seen in the capture: methods, literal path segments, status codes, header names, original URLs.",
    example: <Evidence level="Observed multiple times">/users/</Evidence>,
  },
  {
    word: "Inferred",
    sample: <EvidenceRule level="Inferred from multiple samples" />,
    short: "Worked out by the tool from two or more samples",
    long: "Worked out by the tool from two or more samples: path parameters, types, schemas, “in every sample”.",
    example: <Evidence level="Inferred from multiple samples">{"{id}"}</Evidence>,
  },
  {
    word: "Withheld",
    sample: <WithheldRule />,
    short: "A secret, hidden by default",
    long: "A secret, hidden by default. Hold the bar, or press Enter and confirm, to see one value for a few seconds; it is never exported by default.",
    example: <Withheld />,
  },
  {
    word: "Uncertain",
    sample: <EvidenceRule level="Uncertain" />,
    short: "One sample, conflicting types or a limit reached",
    long: "One sample, conflicting types or a limit reached. Treat it as a lead, not a fact.",
    example: <Evidence level="Uncertain">debug</Evidence>,
  },
];

/** SPEC Feature 7, the four indicators and their conditions, in its words. */
const LEVELS: readonly [EvidenceLevel, string][] = [
  ["Observed once", "An observed fact seen in exactly one entry."],
  ["Observed multiple times", "An observed fact seen in two or more entries."],
  [
    "Inferred from multiple samples",
    "An inference from two or more samples, with no conflicts and no limits reached.",
  ],
  ["Uncertain", "An inference from one sample, from conflicting types, or with a limit reached."],
];

const TRAFFIC: readonly TrafficClass[] = [
  "api",
  "static-asset",
  "preflight",
  "unsupported",
  "no-response",
  "other",
];

export function KeySummary({
  stripShown,
  onFullReference,
  onToggleStrip,
}: {
  stripShown: boolean;
  onFullReference: () => void;
  onToggleStrip: () => void;
}) {
  return (
    <div className="key-summary">
      <ul className="key-rows" aria-label="Line styles and marks">
        {STYLES.map((s) => (
          <li key={s.word}>
            <span className="key-sample" aria-hidden="true">
              {s.sample}
            </span>
            <span>
              <strong>{s.word}</strong> {s.short}
            </span>
          </li>
        ))}
        <li>
          <span className="key-sample" aria-hidden="true">
            <PresenceKeySample />
          </span>
          <span>
            <strong>Present in k/n samples</strong> the filled share of the circle
          </span>
        </li>
        <li>
          <span className="key-sample find" aria-hidden="true">
            №
          </span>
          <span>
            <strong>Find number</strong> the entry&rsquo;s place in the HAR file
          </span>
        </li>
      </ul>
      <p className="key-actions">
        <Button size="sm" onClick={onFullReference}>
          Full reference
        </Button>
        <Button size="sm" variant="ghost" onClick={onToggleStrip}>
          {stripShown ? "Hide the Key strip" : "Show the Key strip"}
        </Button>
      </p>
    </div>
  );
}

function Aside({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="key-aside" aria-label={title}>
      <p className="section-caption">{title}</p>
      {children}
    </section>
  );
}

export function KeyPage({ onClose }: { onClose: () => void }) {
  const back = useRef<HTMLButtonElement>(null);
  useEffect(() => back.current?.focus(), []);
  return (
    <section
      className="key-page"
      aria-label="Key"
      onKeyDown={(e) => {
        if (e.key !== "Escape") return;
        e.preventDefault();
        onClose();
      }}
    >
      <div className="key-main">
        <p className="key-back">
          <Button ref={back} size="sm" variant="ghost" onClick={onClose}>
            Back
          </Button>
        </p>
        <h2 className="key-title">Key</h2>
        <p className="key-lead">One rule everywhere: the line says how the app knows.</p>
        <table className="key-table" aria-label="Line styles">
          <thead className="visually-hidden">
            <tr>
              <th scope="col">Line</th>
              <th scope="col">Style</th>
              <th scope="col">Meaning</th>
              <th scope="col">Example</th>
            </tr>
          </thead>
          <tbody>
            {STYLES.map((s) => (
              <tr key={s.word}>
                <td aria-hidden="true">{s.sample}</td>
                <th scope="row">{s.word}</th>
                <td>{s.long}</td>
                <td className="key-example">{s.example}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <h3 className="key-subtitle">Evidence levels</h3>
        <table className="key-table key-levels" aria-label="Evidence levels">
          <thead className="visually-hidden">
            <tr>
              <th scope="col">Line</th>
              <th scope="col">Level</th>
              <th scope="col">When it is used</th>
            </tr>
          </thead>
          <tbody>
            {LEVELS.map(([level, when]) => (
              <tr key={level}>
                <td aria-hidden="true">
                  <EvidenceRule level={level} length="sm" />
                </td>
                <th scope="row">{level}</th>
                <td>{when}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="key-side">
        <Aside title="Presence">
          <p className="key-pies" aria-hidden="true">
            <PresenceKeySample fraction={0.25} />
            <PresenceKeySample fraction={0.5} />
            <PresenceKeySample fraction={0.75} />
            <PresenceKeySample fraction={1} />
            <PresenceKeySample fraction={0.2} once />
          </p>
          <p>
            The share of samples a property or parameter appeared in, with its count beside it. A
            dotted ring means it appeared in one sample only. With a single sample in all, only the
            count is shown.
          </p>
        </Aside>
        <Aside title="Find number">
          <p>
            <FindNumber value={142} largest={1000} tag />{" "}
            <span className="key-example-word">example</span>
          </p>
          <p>
            The entry&rsquo;s position in the HAR file, counted from 1. The same number appears in
            exports and diagnostics.
          </p>
        </Aside>
        <Aside title="Methods">
          <p className="key-methods">
            {["GET", "POST", "PUT", "PATCH", "DELETE", "HEAD", "OPTIONS"].map((m) => (
              <MethodLabel key={m} method={m} />
            ))}
          </p>
          <p>
            A method is shown as its word. Weight marks writes (POST, PUT, PATCH, DELETE); slant
            marks partial or meta methods (PATCH, HEAD, OPTIONS).
          </p>
        </Aside>
        <Aside title="Status classes">
          <p className="key-chips">
            {([2, 3, 4, 5] as const).map((c) => (
              <StatusClassChip key={c} cls={c} />
            ))}
          </p>
          <p>Each status keeps its number; the square only groups them.</p>
        </Aside>
        <Aside title="Traffic classes">
          <p className="key-chips">
            {TRAFFIC.map((t) => (
              <TrafficChip key={t} cls={t} />
            ))}
          </p>
          <p>
            The tool&rsquo;s label for each endpoint, an inference, so it is drawn dashed. Static
            assets and preflights are hidden from the list until you show them.
          </p>
        </Aside>
      </div>
    </section>
  );
}
