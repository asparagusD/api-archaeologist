// The empty screen (C9.2, handoff S01, S01b, S06a, S06b): what a HAR file is, the drop area with
// the real size limits, the privacy line, and how to save a HAR from a browser. A failed
// import shows its error above the drop area. The file name is the user's own, shown as text.
// The framed slot holds the looping demo of the same three steps (C10.5a, HarDemo).
import { useEffect, useId, useRef, useState, type DragEvent } from "react";
import type { ImportState } from "../../state/store";
import { Banner } from "../primitives/Overlays";
import { Button, Kbd } from "../primitives/Button";
import { Icon } from "../primitives/Icon";
import { displayName, errorText, formatSize } from "../importText";
import { HarDemo, useDemoPlayback } from "./demo/HarDemo";

export interface FileLimits {
  /** Files above this are refused before reading (SPEC §5.4). */
  readonly fileRefuseBytes: number;
  /** Above this a file is read with a warning (A17). */
  readonly supportedFileBytes: number;
}

type Failure = Extract<ImportState, { kind: "invalid" | "failed" }>;

interface Props {
  limits: FileLimits;
  failure: Failure | null;
  onChoose: () => void;
  /** Focus the Choose file button when the screen appears (after a cancel or an error). */
  focusOnMount?: boolean | undefined;
}

function ImportFailure({ failure }: { failure: Failure }) {
  const { reason, advice } = errorText(
    failure.kind === "invalid"
      ? { kind: "invalid", error: failure.error, diagnostic: failure.diagnostic }
      : { kind: "failed", code: failure.code },
  );
  return (
    <section className="import-failure" aria-label="This file could not be opened">
      <Banner kind="error">
        <strong>{displayName(failure.fileName)} was not opened.</strong> {reason}
        <span className="import-advice">{advice}</span>
      </Banner>
    </section>
  );
}

/** The drop target: a file dragged over it lights the frame; the window handles the drop. */
function DropZone({ limits, onChoose, focusOnMount }: Omit<Props, "failure">) {
  const [over, setOver] = useState(false);
  /** dragenter and dragleave fire for every child crossed; count them. */
  const depth = useRef(0);
  const button = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (focusOnMount === true) button.current?.focus();
  }, [focusOnMount]);
  const hasFiles = (e: DragEvent) => Array.from(e.dataTransfer.types).includes("Files");
  const onDragEnter = (e: DragEvent) => {
    if (!hasFiles(e)) return;
    depth.current += 1;
    setOver(true);
  };
  const onDragLeave = (e: DragEvent) => {
    if (!hasFiles(e)) return;
    depth.current = Math.max(0, depth.current - 1);
    if (depth.current === 0) setOver(false);
  };
  const onDrop = () => {
    depth.current = 0;
    setOver(false);
  };
  return (
    <section
      className="dropzone"
      aria-label="Drop area"
      data-over={over || undefined}
      onDragEnter={onDragEnter}
      onDragLeave={onDragLeave}
      onDragOver={(e) => e.preventDefault()}
      onDrop={onDrop}
    >
      <h3 className="dropzone-title">Drop a .har file here</h3>
      <p className="dropzone-limits">
        {over
          ? "Release to open the file."
          : `One capture at a time, up to ${formatSize(limits.fileRefuseBytes)}. A file above ${formatSize(limits.supportedFileBytes)} is read with a warning that it may run out of memory.`}
      </p>
      <Button ref={button} variant="primary" onClick={onChoose} aria-keyshortcuts="Control+O">
        Choose file… <Kbd>Ctrl O</Kbd>
      </Button>
    </section>
  );
}

/** Menu wording checked 2026-12-03: Chromium DevTools "Export HAR (sanitized)…", Firefox
 *  "Save All as HAR". */
const STEPS = [
  "Open DevTools (F12) and the Network panel.",
  "Reload the page and use the site as usual.",
  'Export the log: "Export HAR" in Chrome and Edge, "Save All as HAR" in Firefox.',
] as const;

/** The demo and the three steps it shows. */
function HowTo() {
  const headingId = useId();
  const playback = useDemoPlayback();
  return (
    <section className="howto" aria-labelledby={headingId}>
      <HarDemo playback={playback} />
      <div className="howto-head">
        <h3 id={headingId} className="howto-title">
          Save a HAR from your browser
        </h3>
        {playback.motion ? (
          <Button size="sm" onClick={() => playback.setPaused(!playback.paused)}>
            {playback.paused ? "Play demo" : "Pause demo"}
          </Button>
        ) : null}
      </div>
      <ol className="howto-steps">
        {STEPS.map((s) => (
          <li key={s}>{s}</li>
        ))}
      </ol>
    </section>
  );
}

export function EmptyScreen({ limits, failure, onChoose, focusOnMount }: Props) {
  return (
    <div className="empty-screen">
      <div className="empty-main">
        <h2 className="empty-title">Reconstruct an API from captured traffic</h2>
        <p className="empty-intro">
          A HAR file is the network log your browser saves. The app reads it, groups the requests
          into endpoints, and marks what it observed apart from what it inferred.
        </p>
        {failure === null ? null : <ImportFailure failure={failure} />}
        <DropZone limits={limits} onChoose={onChoose} focusOnMount={focusOnMount} />
        <p className="privacy">
          <Icon name="lock" />
          <strong>The app sends nothing anywhere.</strong>
          <span>No network requests, no account, no telemetry.</span>
        </p>
      </div>
      <HowTo />
    </div>
  );
}
