// The shell page of the Stratum lab (C8.5): the whole window — title bar, resizable sidebar,
// detail area with its tab strip, Key strip and status line — filled with static sample
// view-models on example.test hosts. Lab only: the app never shows sample data (constraint 1).
import { useState } from "react";
import { Shell } from "../ui/shell/Shell";
import { KeySummary } from "../ui/key/Key";
import { TitleBar } from "../ui/shell/TitleBar";
import { MethodLabel, StatusDigits, EvidenceChip } from "../ui/primitives/Chips";
import { Evidence } from "../ui/primitives/Evidence";
import { SearchField, Tabs } from "../ui/primitives/Fields";
import { Corners } from "../ui/primitives/Overlays";
import { applyTheme, readTheme, type ThemePreference } from "../ui/theme";

interface SampleRow {
  method: string;
  /** Path segments; `param` marks an inferred `{id}`. */
  path: readonly (string | { param: string })[];
  requests: number;
  statuses: readonly number[];
}

const ROWS: readonly SampleRow[] = [
  { method: "GET", path: ["users"], requests: 120, statuses: [200] },
  {
    method: "GET",
    path: ["users", { param: "{id}" }],
    requests: 5000,
    statuses: [200, 304, 404, 500],
  },
  { method: "PATCH", path: ["users", { param: "{id}" }], requests: 64, statuses: [200, 422] },
  { method: "POST", path: ["orders"], requests: 88, statuses: [201, 400] },
  { method: "GET", path: ["orders", { param: "{id}" }], requests: 171, statuses: [200, 404] },
  { method: "DELETE", path: ["carts", { param: "{id}" }], requests: 30, statuses: [204] },
  { method: "GET", path: ["products"], requests: 302, statuses: [200] },
  { method: "POST", path: ["auth", "token"], requests: 4, statuses: [200, 401] },
];

function Path({ path }: { path: SampleRow["path"] }) {
  return (
    <>
      {path.map((seg, i) => (
        <span key={i}>
          /
          {typeof seg === "string" ? (
            seg
          ) : (
            <Evidence level="Inferred from multiple samples">{seg.param}</Evidence>
          )}
        </span>
      ))}
    </>
  );
}

function Sidebar({ selected, onSelect }: { selected: number; onSelect: (i: number) => void }) {
  return (
    <>
      <div className="lab-shell-filter">
        <SearchField label="Filter endpoints" hint="Ctrl K" />
      </div>
      <p className="lab-shell-caption">{ROWS.length} endpoints (sample)</p>
      <ul className="lab-shell-rows">
        {ROWS.map((r, i) => (
          <li key={i}>
            <button
              type="button"
              aria-current={i === selected || undefined}
              onClick={() => onSelect(i)}
            >
              <MethodLabel method={r.method} />
              <span className="lab-shell-path">
                <Path path={r.path} />
              </span>
              <span className="lab-num">{r.requests.toLocaleString("en-US")}</span>
              <StatusDigits statuses={r.statuses} />
            </button>
          </li>
        ))}
      </ul>
    </>
  );
}

function Detail({ row }: { row: SampleRow }) {
  const panel = (name: string) => (
    <p className="lab-shell-panel">{name} panel (sample; built in C9).</p>
  );
  return (
    <div className="lab-shell-detail">
      <h2 className="lab-shell-title">
        <MethodLabel method={row.method} /> <Path path={row.path} />
      </h2>
      <p>
        <EvidenceChip level="Inferred from multiple samples" />{" "}
        {row.requests.toLocaleString("en-US")} requests
      </p>
      <div className="raised lab-shell-readouts">
        <Corners />
        <span>Requests {row.requests.toLocaleString("en-US")}</span>
        <span>
          Status <StatusDigits statuses={row.statuses} />
        </span>
      </div>
      <Tabs
        label="Endpoint"
        shortcuts
        items={[
          "Overview",
          "Parameters",
          "Headers",
          "Request",
          "Response",
          "Schema",
          "Evidence",
        ].map((name) => ({
          value: name.toLowerCase(),
          label: name,
          panel: panel(name),
        }))}
      />
    </div>
  );
}

export function ShellLab() {
  const [theme, setTheme] = useState<ThemePreference>(readTheme);
  const [keyShown, setKeyShown] = useState(true);
  const [keyOpen, setKeyOpen] = useState(false);
  const [selected, setSelected] = useState(1);
  const row = ROWS[selected] ?? ROWS[0];
  return (
    <Shell
      keyShown={keyShown}
      status="Sample data (lab)"
      sidebar={<Sidebar selected={selected} onSelect={setSelected} />}
      titleBar={
        <TitleBar
          captureName="checkout-session.har"
          entries={6431}
          onImport={() => undefined}
          onExport={() => undefined}
          theme={theme}
          onTheme={(t) => {
            applyTheme(t);
            setTheme(t);
          }}
          keyOpen={keyOpen}
          onKeyOpenChange={setKeyOpen}
          keyContent={
            <KeySummary
              stripShown={keyShown}
              onFullReference={() => setKeyOpen(false)}
              onToggleStrip={() => setKeyShown((v) => !v)}
            />
          }
        />
      }
    >
      {row !== undefined && <Detail row={row} />}
    </Shell>
  );
}
