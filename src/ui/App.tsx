// The app inside the Stratum shell. Before a capture: the empty screen (drop area, privacy line,
// how to save a HAR, and the error of a failed import). During an import: the real phases from
// the worker, with Cancel. After it: the Explorer, with the export dialog behind Export and
// Ctrl E (C9.8): the sidebar list, the selected endpoint's detail or else the no-selection page,
// and the no-endpoints screen when nothing was found. Each import replaces everything shown
// before: the session store (C9.1, ADR-0008) clears itself and drops replies from a replaced
// import. Only what the worker sends is rendered (counts, codes, HAR field names and Safe
// view-model strings), always as text.
import { useEffect, useMemo, useRef, useState, type ChangeEvent } from "react";
import { Shell } from "./shell/Shell";
import { TitleBar } from "./shell/TitleBar";
import { useWindowChrome } from "./shell/WindowChrome";
import { applyTheme, readTheme, type ThemePreference } from "./theme";
import type { PlatformPort } from "../platform/port";
import { createSessionStore, type ImportState } from "../state/store";
import { useSessionState } from "../state/useSessionState";
import type { EngineClient } from "../worker/client";
import { KeyPage, KeySummary } from "./key/Key";
import { Banner } from "./primitives/Overlays";
import { DiagnosticsPanel } from "./states/DiagnosticsPanel";
import { NoEndpoints } from "./states/NoEndpoints";
import { UnsupportedNotice } from "./states/UnsupportedNotice";
import { EmptyScreen, type FileLimits } from "./import/EmptyScreen";
import { ImportView } from "./import/ImportView";
import { useExcavationFinish } from "./import/excavation";
import { useReducedMotion } from "../motion/reducedMotion";
import { Sidebar } from "./sidebar/Sidebar";
import { DetailView } from "./detail/DetailView";
import { ExportDialog } from "./export/ExportDialog";
import { NoSelection } from "./detail/NoSelection";
import {
  aboveSupportedText,
  CANCELLED_TEXT,
  count,
  openedText,
  PHASE_TEXT,
  revealedText,
} from "./importText";
import { RevealContext, type RevealSettings } from "./reveal/RevealContext";
import { createRevealer } from "./reveal/revealer";

/** A one-off line for the status bar, cleared by the next import. */
type Notice = "drop-one" | "cancelled" | null;

function statusLine(
  status: ImportState,
  summary: Parameters<typeof openedText>[0] | null,
  notice: Notice,
  revealed: number,
): string {
  if (notice === "drop-one") return "Drop one file at a time.";
  if (notice === "cancelled") return CANCELLED_TEXT;
  switch (status.kind) {
    case "idle":
      return "No file opened yet.";
    case "importing":
      return PHASE_TEXT[status.progress?.phase ?? "read"];
    case "ready":
      return summary === null
        ? "No file opened yet."
        : `${openedText(summary)}${revealedText(revealed)}`;
    case "invalid":
    case "failed":
      return "This file could not be opened.";
  }
}

export interface AppProps {
  client: EngineClient;
  platform: PlatformPort;
  /** The policy's file limits, passed in by main.tsx (the UI imports engine types only). */
  limits: FileLimits;
  /** The policy's reveal hold and auto-hide times (C9.7b), passed in the same way. */
  reveal: Pick<RevealSettings, "holdMs" | "autoHideSeconds">;
}

function App({ client, platform, limits, reveal }: AppProps) {
  const store = useMemo(() => createSessionStore(client), [client]);
  const revealer = useMemo(() => createRevealer(client, store), [client, store]);
  const session = useSessionState(store);
  const status = session.import;
  const reducedMotion = useReducedMotion();
  /** The excavation's finish (C10.2): once per import, after the real ready. */
  const finish = useExcavationFinish(status, session.session, reducedMotion);
  const [notice, setNotice] = useState<Notice>(null);
  const [theme, setTheme] = useState<ThemePreference>(readTheme);
  const [keyShown, setKeyShown] = useState(true);
  /** The Key popover (Ctrl L, S05a), the Key reference page (S05b), the diagnostics panel. */
  const [keyOpen, setKeyOpen] = useState(false);
  const [keyPage, setKeyPage] = useState(false);
  const [diagnosticsOpen, setDiagnosticsOpen] = useState(false);
  /** Where focus goes back when the Key page or the diagnostics panel closes. */
  const opener = useRef<HTMLElement | null>(null);
  const remember = () => {
    opener.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
  };
  const restore = () => {
    const el = opener.current;
    opener.current = null;
    if (el !== null && el.isConnected) el.focus();
  };
  const picker = useRef<HTMLInputElement>(null);
  const chrome = useWindowChrome(platform.window);
  const exportButton = useRef<HTMLButtonElement>(null);
  const keyButton = useRef<HTMLButtonElement>(null);
  /** Endpoints whose reconstruction played (C10.3): keys carry the session, so a new import
   *  starts afresh without clearing anything. */
  const [reconstructed] = useState(() => new Set<string>());
  const [exporting, setExporting] = useState(false);
  // A new import or a closed session closes the export dialog: it belongs to one capture.
  const [exportSession, setExportSession] = useState(session.session);
  if (exportSession !== session.session) {
    setExportSession(session.session);
    setExporting(false);
    setDiagnosticsOpen(false);
  }
  const ready = status.kind === "ready" ? session.summary : null;
  /** The opened file's own name (chosen by the user, not read from the capture). */
  const captureName =
    status.kind === "ready" || status.kind === "importing" ? status.fileName : null;
  const canExport = ready !== null && ready.endpoints > 0;
  const startImport = () => picker.current?.click();
  /** Ctrl E and the Export button open the export dialog (C9.8). */
  const goToExport = () => setExporting(true);
  const chooseTheme = (t: ThemePreference) => {
    applyTheme(t);
    setTheme(t);
  };

  const open = (file: File) => {
    setNotice(null);
    void store.importFile(file);
  };
  const cancel = () => {
    store.closeSession();
    setNotice("cancelled");
  };

  // Shortcuts named in the title bar (handoff S03): Ctrl O, Ctrl E, Ctrl L.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!e.ctrlKey || e.altKey || e.metaKey || e.shiftKey) return;
      const key = e.key.toLowerCase();
      if (key === "o") startImport();
      else if (key === "e" && canExport) goToExport();
      else if (key === "l") setKeyOpen((v) => !v);
      else return;
      e.preventDefault();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  // SPEC §6.2: a file dropped anywhere in the window opens; ADR-0002: a drop never navigates
  // the page away, whatever is dropped.
  useEffect(() => {
    const block = (e: Event) => e.preventDefault();
    const onDrop = (e: DragEvent) => {
      e.preventDefault();
      const files = e.dataTransfer?.files;
      if (files === undefined || files.length === 0) return;
      const file = files[0];
      if (files.length !== 1 || file === undefined) {
        setNotice("drop-one");
        return;
      }
      setNotice(null);
      void store.importFile(file);
    };
    window.addEventListener("dragover", block);
    window.addEventListener("drop", onDrop);
    return () => {
      window.removeEventListener("dragover", block);
      window.removeEventListener("drop", onDrop);
    };
  }, [store]);

  const onPick = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.currentTarget.files?.[0];
    e.currentTarget.value = "";
    if (file !== undefined) open(file);
  };

  const failure = status.kind === "invalid" || status.kind === "failed" ? status : null;
  const allRows = session.rows.kind === "ready" ? session.rows.rows : null;
  const selectedRow =
    ready === null || session.selectedId === null
      ? null
      : (allRows?.find((r) => r.id === session.selectedId) ?? null);
  const sidebar =
    ready === null || allRows === null || allRows.length === 0 ? undefined : (
      <Sidebar
        allRows={allRows}
        rows={store.visibleRows()}
        filters={session.filters}
        sort={session.sort}
        selectedId={session.selectedId}
        onSelect={(id) => store.select(id)}
        onFilter={(patch) => store.setFilter(patch)}
        onSort={(order) => store.setSort(order)}
        settle={finish !== null && !reducedMotion}
        deepSearch={
          session.deepMatches !== null &&
          session.deepMatches.text === session.filters.text &&
          session.deepMatches.status !== "ready"
            ? session.deepMatches.status
            : undefined
        }
      />
    );

  const groups = ready?.diagnostics.filter((g) => g.severity !== "fatal") ?? [];
  const diagnosticCount = groups.reduce((n, g) => n + g.count, 0);
  const diagnosticsLabel =
    ready === null
      ? null
      : ready.skipped > 0
        ? `${count(ready.skipped)} skipped`
        : diagnosticCount > 0
          ? `${count(diagnosticCount)} ${diagnosticCount === 1 ? "diagnostic" : "diagnostics"}`
          : null;
  const openDiagnostics = () => {
    remember();
    setDiagnosticsOpen(true);
  };
  const above = ready?.diagnostics.find((g) => g.code === "file-above-supported");

  return (
    <Shell
      keyShown={keyShown}
      cover={
        finish?.cover === true ? (
          <div className="excavation-cover" aria-hidden="true" inert>
            <ImportView
              fileName={finish.fileName}
              phases={finish.phases}
              onCancel={() => undefined}
            />
          </div>
        ) : undefined
      }
      sidebar={sidebar}
      status={statusLine(status, session.summary, notice, session.revealCount)}
      titleBar={
        <TitleBar
          captureName={captureName}
          entries={ready?.entries ?? null}
          onImport={startImport}
          onExport={canExport ? goToExport : undefined}
          exportRef={exportButton}
          theme={theme}
          onTheme={chooseTheme}
          keyOpen={keyOpen}
          onKeyOpenChange={setKeyOpen}
          keyRef={keyButton}
          keyContent={
            <KeySummary
              stripShown={keyShown}
              onFullReference={() => {
                setKeyOpen(false);
                setKeyPage(true);
              }}
              onToggleStrip={() => setKeyShown((v) => !v)}
            />
          }
          diagnostics={
            diagnosticsLabel === null
              ? undefined
              : { label: diagnosticsLabel, onOpen: openDiagnostics }
          }
          windowButtons={chrome.buttons}
          onBarMouseDown={chrome.onBarMouseDown}
        />
      }
    >
      {/* Opened only by Ctrl O and the Import and Choose file buttons, which are the controls
          assistive tech sees; the input itself stays out of the tab order and the tree. */}
      <input
        ref={picker}
        className="visually-hidden"
        type="file"
        accept=".har,application/json"
        aria-label="Open a HAR file"
        aria-hidden="true"
        tabIndex={-1}
        onChange={onPick}
      />
      <div className="app-main">
        <div className="app-view">
          {ready !== null && above !== undefined && !keyPage ? (
            <div className="app-banner">
              <Banner kind="warn">{aboveSupportedText(above)}</Banner>
            </div>
          ) : null}
          {status.kind === "importing" ? (
            <ImportView
              key={session.session}
              fileName={status.fileName}
              phases={status.phases}
              onCancel={cancel}
            />
          ) : keyPage ? (
            <KeyPage
              onClose={() => {
                setKeyPage(false);
                keyButton.current?.focus();
              }}
            />
          ) : ready === null ? (
            <EmptyScreen
              limits={limits}
              failure={failure}
              onChoose={startImport}
              focusOnMount={notice === "cancelled" || failure !== null}
            />
          ) : ready.endpoints === 0 ? (
            <NoEndpoints
              fileName={captureName ?? ""}
              summary={ready}
              largest={ready.entries}
              onImport={startImport}
              onDiagnostics={openDiagnostics}
            />
          ) : selectedRow !== null ? (
            <RevealContext.Provider
              value={{
                reveal: revealer,
                holdMs: reveal.holdMs,
                autoHideSeconds: reveal.autoHideSeconds,
                epoch: `${String(session.session)}:${selectedRow.id}`,
                revealCount: session.revealCount,
              }}
            >
              <DetailView
                row={selectedRow}
                state={session.details.get(store.detailKey(selectedRow.id)) ?? { kind: "loading" }}
                largest={ready.entries}
                onRetry={() => store.select(selectedRow.id)}
                schemas={session.schemas.get(store.detailKey(selectedRow.id))}
                evidenceOf={(id) => session.evidence.get(store.evidenceKey(id))}
                loadSchemas={() => store.loadSchemas(selectedRow.id)}
                loadEvidence={(id) => store.loadEvidence(id)}
                strataOf={(offset) => session.strata.get(store.strataKey(selectedRow.id, offset))}
                loadStrata={(offset) => store.loadStrata(selectedRow.id, offset)}
                jumpTo={(find) => store.jumpToEntry(selectedRow.id, find)}
                played={reconstructed}
                playKey={`${String(session.session)}:${selectedRow.id}`}
              />
            </RevealContext.Provider>
          ) : (
            <div className="app-page">
              <UnsupportedNotice rows={allRows ?? []} />
              {allRows !== null && allRows.length > 0 ? (
                <NoSelection
                  rows={store.visibleRows()}
                  entries={ready.entries}
                  hidden={ready.hidden}
                  diagnostics={diagnosticCount}
                  onSelect={(id) => store.select(id)}
                  onDiagnostics={openDiagnostics}
                />
              ) : null}
            </div>
          )}
        </div>
        {diagnosticsOpen && ready !== null ? (
          <DiagnosticsPanel
            summary={ready}
            largest={ready.entries}
            onClose={() => {
              setDiagnosticsOpen(false);
              restore();
            }}
          />
        ) : null}
      </div>
      {canExport && ready !== null ? (
        <ExportDialog
          open={exporting}
          onOpenChange={setExporting}
          client={client}
          platform={platform}
          origins={ready.origins}
          rows={allRows ?? []}
          finalFocus={exportButton}
        />
      ) : null}
    </Shell>
  );
}

export default App;
