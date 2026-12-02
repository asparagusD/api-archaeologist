// The import in progress (C9.2, handoff S02): one row per worker phase, driven only by the
// phase log the store keeps from the worker's real progress events (evidence-integrity rule 9).
// A phase with a total shows a solid fill and its percentage; a phase without one (parse, group)
// says it is running and draws no fill, because there is no honest partial count. Waiting phases
// show an empty frame. The handoff's progress is a solid ink fill: the ranging-pole bands were
// dropped in CD1.3 because they read as dashes (HANDOFF_SUMMARY). Cancel ends the worker.
// Excavation (C10.2, storyboard 1): each row is a stratum. Its cover carries the live counter;
// when the worker reports the phase done (the next phase starts), the cover lifts away and
// uncovers the record of what the phase did. Only that real change moves it (a CSS transition
// on data-state), so a stalled worker leaves it covered and a fast one lifts several at once.
import { useId } from "react";
import type { PhaseLog, PhaseRecord } from "../../state/store";
import type { Phase } from "../../worker/protocol";
import { Button } from "../primitives/Button";
import { Icon } from "../primitives/Icon";
import { Progress } from "../primitives/Progress";
import { count, displayName, formatSize } from "../importText";

const ORDER: readonly Phase[] = ["read", "parse", "normalize", "group"];

const LABEL: Readonly<Record<Phase, string>> = {
  read: "Reading",
  parse: "Parsing",
  normalize: "Normalizing",
  group: "Grouping",
};

/** What each phase works on, shown before it starts and while a phase has no count. */
const SUBJECT: Readonly<Record<Phase, string>> = {
  read: "the file",
  parse: "the JSON text",
  normalize: "entries",
  group: "entries into endpoints",
};

function detail(phase: Phase, r: PhaseRecord | undefined): string {
  if (r === undefined || r.total === null) return SUBJECT[phase];
  if (phase === "read")
    return r.endedAt === null
      ? `${formatSize(r.done)} of ${formatSize(r.total)}`
      : `${formatSize(r.total)} read`;
  return `${count(r.done)} of ${count(r.total)} ${SUBJECT[phase]}`;
}

function percent(r: PhaseRecord): string {
  if (r.total === null) return "running";
  const p = r.total === 0 ? 100 : Math.floor((r.done * 100) / r.total);
  return `${String(p)} %`;
}

const seconds = (ms: number) => `in ${(Math.max(0, ms) / 1000).toFixed(1)} s`;

function PhaseRow({ phase, record }: { phase: Phase; record: PhaseRecord | undefined }) {
  const state = record === undefined ? "waiting" : record.endedAt === null ? "running" : "done";
  const meta =
    record === undefined
      ? "waiting"
      : record.endedAt === null
        ? percent(record)
        : seconds(record.endedAt - record.startedAt);
  // A fill only for a real count, or for a finished phase (done is all of it).
  const bar =
    record !== undefined && (record.total !== null || record.endedAt !== null) ? (
      record.total === null ? (
        <Progress value={1} max={1} label={LABEL[phase]} />
      ) : (
        <Progress value={record.done} max={record.total} label={LABEL[phase]} />
      )
    ) : (
      <span className="progress" aria-hidden="true" />
    );
  const done = state === "done";
  return (
    <li className="phase" data-state={state}>
      {done ? (
        <span className="phase-record">
          <span className="phase-mark">
            <Icon name="check" />
          </span>
          <span className="phase-label">{LABEL[phase]}</span>
          <span className="phase-detail">{detail(phase, record)}</span>
          <span className="phase-meta">{meta}</span>
        </span>
      ) : null}
      <span className="phase-cover" aria-hidden={done || undefined}>
        <span className="phase-mark" />
        <span className="phase-label">{LABEL[phase]}</span>
        <span className="phase-track">
          <span className="phase-detail">{detail(phase, record)}</span>
          {bar}
        </span>
        <span className="phase-meta">{meta}</span>
      </span>
    </li>
  );
}

interface Props {
  fileName: string;
  phases: PhaseLog;
  onCancel: () => void;
}

export function ImportView({ fileName, phases, onCancel }: Props) {
  const nameId = useId();
  const soFarId = useId();
  const diagnostics = phases.normalize?.diagnostics;
  return (
    <div className="import-run">
      <section className="import-main" aria-labelledby={nameId}>
        <p className="caption">Importing</p>
        <h2 id={nameId} className="capture-name">
          {displayName(fileName)}
        </h2>
        <ol className="phases" aria-label="Import phases">
          {ORDER.map((p) => (
            <PhaseRow key={p} phase={p} record={phases[p]} />
          ))}
        </ol>
        <Button onClick={onCancel}>Cancel import</Button>
      </section>
      {diagnostics === undefined ? null : (
        <section className="raised import-so-far" aria-labelledby={soFarId}>
          <span className="corner corner-tl" />
          <span className="corner corner-tr" />
          <span className="corner corner-bl" />
          <span className="corner corner-br" />
          <h3 id={soFarId} className="caption">
            Diagnostics so far
          </h3>
          <p className="import-so-far-count">{count(diagnostics)}</p>
          <p className="import-so-far-note">
            Counted as entries are read. Each one names its find number in the summary when the
            import ends.
          </p>
        </section>
      )}
    </div>
  );
}
