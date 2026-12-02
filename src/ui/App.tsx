// The plain import screen (C3.5): choose or drop one HAR file, follow the real import phases,
// then read the session summary (counts and diagnostics with find numbers) or a clear error with
// what to do, and export what was found (C7.4). Each import replaces everything shown before. Unstyled beyond legibility until
// the C8 design system; nothing from the capture is rendered, only counts, codes and HAR field
// names the worker sends, as text.
import { useEffect, useId, useRef, useState, type ChangeEvent, type DragEvent } from "react";
import { Shell } from "./shell/Shell";
import { TitleBar } from "./shell/TitleBar";
import { useWindowChrome } from "./shell/WindowChrome";
import { applyTheme, readTheme, type ThemePreference } from "./theme";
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
  /** The opened file's own name (chosen by the user, not read from the capture). */
  const [captureName, setCaptureName] = useState<string | null>(null);
  const [theme, setTheme] = useState<ThemePreference>(readTheme);
  const [keyShown, setKeyShown] = useState(true);
  const picker = useRef<HTMLInputElement>(null);
  const chrome = useWindowChrome(platform.window);
  const exportRegion = useRef<HTMLDivElement>(null);
  const ready =
    status.kind === "done" && status.outcome.kind === "ready" ? status.outcome.summary : null;
  const canExport = ready !== null && ready.endpoints > 0;
  const startImport = () => picker.current?.click();
  /** Until the export dialog (C9.8), Export moves focus to the export section's heading. */
  const goToExport = () => {
    const heading = exportRegion.current?.querySelector<HTMLElement>("h2");
    if (heading === null || heading === undefined) return;
    heading.tabIndex = -1;
    heading.focus();
  };
  const chooseTheme = (t: ThemePreference) => {
    applyTheme(t);
    setTheme(t);
  };

  // Shortcuts named in the title bar (handoff S03): Ctrl O, Ctrl E, Ctrl L.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!e.ctrlKey || e.altKey || e.metaKey || e.shiftKey) return;
      const key = e.key.toLowerCase();
      if (key === "o") startImport();
      else if (key === "e" && canExport) goToExport();
      else if (key === "l") setKeyShown((v) => !v);
      else return;
      e.preventDefault();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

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
    setCaptureName(null);
    setStatus({ kind: "importing", progress: null });
    const outcome = await client.importFile(file, (progress) => {
      if (generation.current === mine) setStatus({ kind: "importing", progress });
    });
    if (outcome.kind !== "superseded" && generation.current === mine) {
      setImports((n) => n + 1);
      if (outcome.kind === "ready") setCaptureName(file.name);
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
    <Shell
      keyShown={keyShown}
      status={statusLine(status)}
      titleBar={
        <TitleBar
          captureName={captureName}
          entries={ready?.entries ?? null}
          onImport={startImport}
          onExport={canExport ? goToExport : undefined}
          theme={theme}
          onTheme={chooseTheme}
          keyShown={keyShown}
          onToggleKey={() => setKeyShown((v) => !v)}
          windowButtons={chrome.buttons}
          onBarMouseDown={chrome.onBarMouseDown}
        />
      }
    >
      <div className="app-page">
        <p>Running in the {platform.isDesktop ? "desktop app" : "browser"}.</p>
        <p>
          <label htmlFor={inputId}>Open a HAR file</label>{" "}
          <input
            ref={picker}
            id={inputId}
            type="file"
            accept=".har,application/json"
            onChange={onPick}
          />
        </p>
        <section aria-label="Drop area" onDragOver={(e) => e.preventDefault()} onDrop={onDrop}>
          <p>Or drop one HAR file here.</p>
        </section>
        {status.kind === "importing" ? <ImportProgress progress={status.progress} /> : null}
        {ready !== null ? <ImportSummary summary={ready} /> : null}
        {canExport ? (
          <div ref={exportRegion}>
            <ExportScreen
              key={imports}
              client={client}
              platform={platform}
              origins={ready.origins}
            />
          </div>
        ) : null}
        {status.kind === "done" && status.outcome.kind !== "ready" ? (
          <ImportError outcome={status.outcome} />
        ) : null}
      </div>
    </Shell>
  );
}

export default App;
