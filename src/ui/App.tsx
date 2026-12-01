// The plain import screen (C3.5): choose or drop one HAR file, follow the real import phases,
// then read the session summary (counts and diagnostics with find numbers) or a clear error with
// what to do, and export what was found (C7.4). Each import replaces everything shown before. Unstyled beyond legibility until
// the C8 design system; nothing from the capture is rendered, only counts, codes and HAR field
// names the worker sends, as text.
import { useEffect, useId, useRef, useState, type ChangeEvent, type DragEvent } from "react";
import type { PlatformPort } from "../platform/port";
import type { EngineClient, ImportOutcome } from "../worker/client";
import type { Progress } from "../worker/protocol";
import { ExportScreen } from "./ExportScreen";
import { ImportError, ImportProgress, ImportSummary } from "./ImportResult";
import { openedText, PHASE_TEXT } from "./importText";

type Status =
  | { kind: "idle" }
  | { kind: "importing"; progress: Progress | null }
  | { kind: "done"; outcome: Exclude<ImportOutcome, { kind: "superseded" }> }
  | { kind: "drop-one" };

function statusLine(status: Status): string {
  switch (status.kind) {
    case "idle":
      return "No file opened yet.";
    case "drop-one":
      return "Drop one file at a time.";
    case "importing":
      return PHASE_TEXT[status.progress?.phase ?? "read"];
    case "done":
      return status.outcome.kind === "ready"
        ? openedText(status.outcome.summary)
        : "This file could not be opened.";
  }
}

export interface AppProps {
  client: EngineClient;
  platform: PlatformPort;
}

function App({ client, platform }: AppProps) {
  const inputId = useId();
  const [status, setStatus] = useState<Status>({ kind: "idle" });
  /** Counts finished imports, so each capture gets a fresh export screen. */
  const [imports, setImports] = useState(0);
  /** Increments per import, so progress from a replaced import is ignored. */
  const generation = useRef(0);

  // ADR-0002: a drop outside the drop area must not navigate the page away.
  useEffect(() => {
    const block = (e: Event) => e.preventDefault();
    window.addEventListener("dragover", block);
    window.addEventListener("drop", block);
    return () => {
      window.removeEventListener("dragover", block);
      window.removeEventListener("drop", block);
    };
  }, []);

  const open = async (file: File) => {
    const mine = ++generation.current;
    setStatus({ kind: "importing", progress: null });
    const outcome = await client.importFile(file, (progress) => {
      if (generation.current === mine) setStatus({ kind: "importing", progress });
    });
    if (outcome.kind !== "superseded" && generation.current === mine) {
      setImports((n) => n + 1);
      setStatus({ kind: "done", outcome });
    }
  };

  const onPick = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.currentTarget.files?.[0];
    e.currentTarget.value = "";
    if (file !== undefined) void open(file);
  };

  const onDrop = (e: DragEvent<HTMLElement>) => {
    e.preventDefault();
    const files = e.dataTransfer.files;
    const file = files[0];
    if (files.length !== 1 || file === undefined) setStatus({ kind: "drop-one" });
    else void open(file);
  };

  return (
    <main>
      <h1>API Archaeologist</h1>
      <p>Running in the {platform.isDesktop ? "desktop app" : "browser"}.</p>
      <p>
        <label htmlFor={inputId}>Open a HAR file</label>{" "}
        <input id={inputId} type="file" accept=".har,application/json" onChange={onPick} />
      </p>
      <section aria-label="Drop area" onDragOver={(e) => e.preventDefault()} onDrop={onDrop}>
        <p>Or drop one HAR file here.</p>
      </section>
      <p role="status" aria-live="polite">
        {statusLine(status)}
      </p>
      {status.kind === "importing" ? <ImportProgress progress={status.progress} /> : null}
      {status.kind === "done" && status.outcome.kind === "ready" ? (
        <ImportSummary summary={status.outcome.summary} />
      ) : null}
      {status.kind === "done" &&
      status.outcome.kind === "ready" &&
      status.outcome.summary.endpoints > 0 ? (
        <ExportScreen
          key={imports}
          client={client}
          platform={platform}
          origins={status.outcome.summary.origins}
        />
      ) : null}
      {status.kind === "done" && status.outcome.kind !== "ready" ? (
        <ImportError outcome={status.outcome} />
      ) : null}
    </main>
  );
}

export default App;
