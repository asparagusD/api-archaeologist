// The plain import screen (C3.5): choose or drop one HAR file, follow the real import phases,
// then read the session summary (counts and diagnostics with find numbers) or a clear error with
// what to do, and export what was found (C7.4). Each import replaces everything shown before: the
// session store (C9.1, ADR-0008) clears itself and drops replies from a replaced import. Nothing
// from the capture is rendered, only counts, codes and HAR field names the worker sends, as text.
import {
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type DragEvent,
} from "react";
import { Shell } from "./shell/Shell";
import { TitleBar } from "./shell/TitleBar";
import { useWindowChrome } from "./shell/WindowChrome";
import { applyTheme, readTheme, type ThemePreference } from "./theme";
import type { PlatformPort } from "../platform/port";
import { createSessionStore, type ImportState } from "../state/store";
import { useSessionState } from "../state/useSessionState";
import type { EngineClient } from "../worker/client";
import { ExportScreen } from "./ExportScreen";
import { ImportError, ImportProgress, ImportSummary } from "./ImportResult";
import { openedText, PHASE_TEXT } from "./importText";

function statusLine(
  status: ImportState,
  summary: Parameters<typeof openedText>[0] | null,
  dropOne: boolean,
): string {
  if (dropOne) return "Drop one file at a time.";
  switch (status.kind) {
    case "idle":
      return "No file opened yet.";
    case "importing":
      return PHASE_TEXT[status.progress?.phase ?? "read"];
    case "ready":
      return summary === null ? "No file opened yet." : openedText(summary);
    case "invalid":
    case "failed":
      return "This file could not be opened.";
  }
}

export interface AppProps {
  client: EngineClient;
  platform: PlatformPort;
}

function App({ client, platform }: AppProps) {
  const inputId = useId();
  const store = useMemo(() => createSessionStore(client), [client]);
  const session = useSessionState(store);
  const status = session.import;
  /** Several files were dropped: said in the status line until the next import. */
  const [dropOne, setDropOne] = useState(false);
  const [theme, setTheme] = useState<ThemePreference>(readTheme);
  const [keyShown, setKeyShown] = useState(true);
  const picker = useRef<HTMLInputElement>(null);
  const chrome = useWindowChrome(platform.window);
  const exportRegion = useRef<HTMLDivElement>(null);
  const ready = status.kind === "ready" ? session.summary : null;
  /** The opened file's own name (chosen by the user, not read from the capture). */
  const captureName = status.kind === "ready" ? status.fileName : null;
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

  const open = (file: File) => {
    setDropOne(false);
    void store.importFile(file);
  };

  const onPick = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.currentTarget.files?.[0];
    e.currentTarget.value = "";
    if (file !== undefined) open(file);
  };

  const onDrop = (e: DragEvent<HTMLElement>) => {
    e.preventDefault();
    const files = e.dataTransfer.files;
    const file = files[0];
    if (files.length !== 1 || file === undefined) setDropOne(true);
    else open(file);
  };

  return (
    <Shell
      keyShown={keyShown}
      status={statusLine(status, session.summary, dropOne)}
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
              key={session.session}
              client={client}
              platform={platform}
              origins={ready.origins}
            />
          </div>
        ) : null}
        {status.kind === "invalid" ? (
          <ImportError
            outcome={{ kind: "invalid", error: status.error, diagnostic: status.diagnostic }}
          />
        ) : null}
        {status.kind === "failed" ? (
          <ImportError outcome={{ kind: "failed", code: status.code }} />
        ) : null}
      </div>
    </Shell>
  );
}

export default App;
