// The empty screen (C9.2, handoff S01, S01b, S06a, S06b): what a HAR file is, the drop area with
// the real size limits, the privacy line, and how to save a HAR from a browser. The framed panel
// beside the steps is the slot the C10.5 demo fills; until then it is a still drawing of the same
// three steps the list below spells out (the handoff's 12 s loop has no storyboard yet). A failed
// import shows its error above the drop area. The file name is the user's own, shown as text.
import { useEffect, useId, useRef, useState, type DragEvent } from "react";
import type { ImportState } from "../../state/store";
import { Banner } from "../primitives/Overlays";
import { Button, Kbd } from "../primitives/Button";
import { Icon } from "../primitives/Icon";
import { displayName, errorText, formatSize } from "../importText";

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

const STEPS = [
  "Open DevTools (F12) and the Network panel.",
  "Reload the page and use the site as usual.",
  'Choose "Save all as HAR" in the Network panel.',
] as const;

/** The three steps, drawn still in the app's own style; C10.5 puts the demo in this frame. */
function HowTo() {
  const headingId = useId();
  return (
    <section className="howto" aria-labelledby={headingId}>
      <figure className="howto-frame" data-slot="demo" aria-hidden="true">
        <div className="howto-panel">
          <span className="howto-num">1</span>
          <span className="howto-key">F12</span>
          <span className="howto-cap">open DevTools</span>
        </div>
        <div className="howto-panel">
          <span className="howto-num">2</span>
          <span className="howto-rows">
            <span />
            <span />
            <span />
            <span />
            <span />
          </span>
          <span className="howto-cap">reload; requests appear</span>
        </div>
        <div className="howto-panel">
          <span className="howto-num">3</span>
          <span className="howto-save">Save all as HAR</span>
          <span className="howto-cap">save the log</span>
        </div>
      </figure>
      <h3 id={headingId} className="howto-title">
        Save a HAR from your browser
      </h3>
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
          <strong>Nothing leaves this computer.</strong>
          <span>No network, no account, no telemetry.</span>
        </p>
      </div>
      <HowTo />
    </div>
  );
}
