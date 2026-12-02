// Import screens in the lab (C9.2): the states a real import passes through too quickly, or too
// rarely, to screenshot (drop-over, mid-import, a refused 612 MB file), drawn from fixed sample
// props inside the real shell. `#import/<state>` picks one. Lab only: never shipped (lab.test).
import { useEffect, useRef, useState } from "react";
import type { PhaseLog } from "../state/store";
import { EmptyScreen } from "../ui/import/EmptyScreen";
import { ImportView } from "../ui/import/ImportView";
import { Shell } from "../ui/shell/Shell";
import { TitleBar } from "../ui/shell/TitleBar";
import { applyTheme, readTheme, type ThemePreference } from "../ui/theme";

export const IMPORT_STATES = [
  "empty",
  "over",
  "not-a-har",
  "too-large",
  "running",
  "grouping",
] as const;
export type ImportLabState = (typeof IMPORT_STATES)[number];

const LIMITS = { fileRefuseBytes: 500_000_000, supportedFileBytes: 100_000_000 };

const RUNNING: PhaseLog = {
  read: { done: 64_200_000, total: 64_200_000, startedAt: 0, endedAt: 800 },
  parse: { done: 0, total: null, startedAt: 800, endedAt: 2_700 },
  normalize: { done: 1_240, total: 3_400, diagnostics: 9, startedAt: 2_700, endedAt: null },
};
const GROUPING: PhaseLog = {
  ...RUNNING,
  normalize: { done: 3_400, total: 3_400, diagnostics: 14, startedAt: 2_700, endedAt: 4_100 },
  group: { done: 0, total: null, startedAt: 4_100, endedAt: null },
};

/** Drags a file over the drop area the way the browser does, so the real handler lights it. */
function useDragOver(on: boolean) {
  const done = useRef(false);
  useEffect(() => {
    if (!on || done.current) return;
    done.current = true;
    const zone = document.querySelector(".dropzone");
    const data = new DataTransfer();
    data.items.add(new File(["{}"], "checkout-session.har"));
    zone?.dispatchEvent(new DragEvent("dragenter", { bubbles: true, dataTransfer: data }));
  }, [on]);
}

export function ImportLab({ state }: { state: ImportLabState }) {
  const [theme, setTheme] = useState<ThemePreference>(readTheme);
  useDragOver(state === "over");
  const importing = state === "running" || state === "grouping";
  const fileName =
    state === "not-a-har"
      ? "orders-export.json"
      : state === "too-large"
        ? "checkout-full.har"
        : "checkout-session.har";
  return (
    <Shell
      keyShown
      status={importing ? "Reading entries…" : "No file opened yet."}
      titleBar={
        <TitleBar
          captureName={importing ? fileName : null}
          entries={null}
          onImport={() => undefined}
          theme={theme}
          onTheme={(t) => {
            applyTheme(t);
            setTheme(t);
          }}
          keyOpen={false}
          onKeyOpenChange={() => undefined}
        />
      }
    >
      {importing ? (
        <ImportView
          fileName={fileName}
          phases={state === "running" ? RUNNING : GROUPING}
          onCancel={() => undefined}
        />
      ) : (
        <EmptyScreen
          limits={LIMITS}
          onChoose={() => undefined}
          failure={
            state === "not-a-har"
              ? {
                  kind: "invalid",
                  fileName,
                  error: "not-a-har",
                  diagnostic: { code: "missing-entries", severity: "fatal", field: "log.entries" },
                }
              : state === "too-large"
                ? {
                    kind: "invalid",
                    fileName,
                    error: "too-large",
                    diagnostic: {
                      code: "file-too-large",
                      severity: "fatal",
                      detail: { limit: 500_000_000, actual: 612_000_000 },
                    },
                  }
                : null
          }
        />
      )}
    </Shell>
  );
}
