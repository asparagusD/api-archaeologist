// The export dialog (C9.8, SPEC F8, A7, ADR-0002, ADR-0032; handoff S04a, S04b, S04d). Choose:
// origins (with several, none until the user picks), formats, "Include observed values"
// (off on every opening and after every export, with a plain warning while on) and hidden traffic;
// the engine's value-free report for exactly those choices; where files go; then Write. On the
// desktop each file opens the native Save dialog, which asks before replacing a file, and a
// cancel stops the rest; the browser build hands each file to the browser. The result lists
// every file with what happened to it and offers to try again with the files not written. Every
// string is app-authored, a count, an engine code, a portable file name or Safe text.
import { useEffect, useId, useMemo, useState, type RefObject } from "react";
import type { EndpointRow, SafeText } from "../../engine/view/types";
import type { FileOutcome, PlatformPort, SaveResult } from "../../platform/port";
import type { EngineClient } from "../../worker/client";
import type { WorkerRequest, WorkerResponse } from "../../worker/protocol";
import { count } from "../detail/overviewText";
import { Button } from "../primitives/Button";
import { Withheld } from "../primitives/Evidence";
import { Checkbox } from "../primitives/Fields";
import { Banner, Dialog } from "../primitives/Overlays";

type Options = Extract<WorkerRequest, { type: "export" }>["options"];
type Bundle = Extract<WorkerResponse, { type: "exported" }>["bundle"];
type Report = Bundle["report"];
type Format = Options["formats"][number];

const FORMATS: readonly [Format, string][] = [
  ["openapi-json", "OpenAPI 3.1 · JSON"],
  ["openapi-yaml", "OpenAPI 3.1 · YAML"],
  ["markdown", "Markdown"],
];

const LOCATION_TEXT: Readonly<Record<Report["redacted"][number]["location"], string>> = {
  "request.header": "Request header values",
  "response.header": "Response header values",
  "request.cookie": "Request cookie values",
  "response.cookie": "Response cookie values",
  "request.body": "Request body values",
  "response.body": "Response body values",
  query: "Query values",
  url: "URL path segments",
  form: "Form field values",
};

const OMITTED_TEXT: Readonly<Record<Report["omitted"][number]["what"], string>> = {
  "hidden-class": "of hidden traffic classes (static assets, CORS preflights)",
  "unsupported-class":
    "of traffic this version analyses only as plain HTTP (WebSocket upgrades, GraphQL)",
  "no-response": "with no recorded response",
  "status-unknown": "with a status outside 100 to 599",
  "unsupported-method": "with a method OpenAPI 3.1 has no field for",
  "path-key-collision": "whose redacted path collided with another endpoint",
  "observed-values": "",
};

const plural = (n: number, one: string, many: string) => `${count(n)} ${n === 1 ? one : many}`;

function outcomeText(o: FileOutcome, desktop: boolean): string {
  switch (o) {
    case "saved":
      return "saved where you chose";
    case "downloaded":
      return "handed to the browser";
    case "cancelled":
      return "cancelled at the Save dialog";
    case "failed":
      return "could not be written";
    case "not-started":
      return desktop ? "not started" : "not started (the browser starts 10 downloads per click)";
  }
}
const WRITTEN: readonly FileOutcome[] = ["saved", "downloaded"];

function omittedLine(o: Report["omitted"][number]): string {
  return o.what === "observed-values"
    ? `${plural(o.count, "parameter whose observed values are", "parameters whose observed values are")} left out: "Include observed values" is off`
    : `${plural(o.count, "entry", "entries")} ${OMITTED_TEXT[o.what]}`;
}

function ReportView({ report, rows }: { report: Report; rows: readonly EndpointRow[] }) {
  const byLocation = new Map<string, number>();
  for (const r of report.redacted) {
    const key = LOCATION_TEXT[r.location] ?? r.location;
    byLocation.set(key, (byLocation.get(key) ?? 0) + r.count);
  }
  const name = (id: string) => {
    const r = rows.find((x) => x.id === id);
    return r === undefined ? id : `${r.method} ${r.template}`;
  };
  return (
    <section className="export-report" aria-label="What the export contains">
      <div>
        <p className="section-caption">Will be written</p>
        <p>{plural(report.endpoints, "endpoint", "endpoints")}</p>
        <p className="section-caption">Values withheld</p>
        {byLocation.size === 0 ? (
          <p>Nothing in these files needs withholding.</p>
        ) : (
          <>
            <ul className="export-list">
              {[...byLocation].map(([where, n]) => (
                <li key={where}>{`${where}: ${count(n)}`}</li>
              ))}
            </ul>
            <p className="export-withheld">
              Each is written as <Withheld />
            </p>
          </>
        )}
      </div>
      <div>
        <p className="section-caption">Left out</p>
        {report.omitted.length === 0 ? (
          <p>Nothing.</p>
        ) : (
          <ul className="export-list">
            {report.omitted.map((o) => (
              <li key={o.what}>{omittedLine(o)}</li>
            ))}
          </ul>
        )}
        <p className="section-caption">Samples used for schemas</p>
        {report.sampled.length === 0 ? (
          <p>Every captured JSON body was used.</p>
        ) : (
          <ul className="export-list">
            {report.sampled.map((s) => (
              <li key={s.endpointId}>
                {`${name(s.endpointId)}: ${count(s.used)} of ${count(s.observed)} bodies (sample limit)`}
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}

export interface ExportDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  client: Pick<EngineClient, "exportFiles">;
  platform: PlatformPort;
  origins: readonly SafeText[];
  /** The session's endpoint rows, to name sampled endpoints. */
  rows: readonly EndpointRow[];
  /** The control that opened the dialog; focus returns there on close. */
  finalFocus?: RefObject<HTMLElement | null>;
}

interface Written {
  readonly bundle: Bundle;
  readonly result: SaveResult;
  readonly values: boolean;
}

export function ExportDialog(props: ExportDialogProps) {
  const { open, onOpenChange, client, platform, origins, rows, finalFocus } = props;
  const desktop = platform.isDesktop;
  const firstChoice = () => (origins.length === 1 ? origins : []);
  const [chosen, setChosen] = useState<readonly SafeText[]>(firstChoice);
  const [formats, setFormats] = useState<readonly Format[]>(FORMATS.map(([f]) => f));
  const [values, setValues] = useState(false);
  const [hidden, setHidden] = useState(false);
  const [reply, setReply] = useState<{ key: string; bundle: Bundle | null } | null>(null);
  const [writing, setWriting] = useState(false);
  const [written, setWritten] = useState<Written | null>(null);
  const titleId = useId();

  // Every opening starts from the safe defaults (A7) with no result shown.
  const [wasOpen, setWasOpen] = useState(open);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) {
      setChosen(firstChoice());
      setFormats(FORMATS.map(([f]) => f));
      setValues(false);
      setHidden(false);
      setWritten(null);
    }
  }

  const ready = chosen.length > 0 && formats.length > 0;
  const options = useMemo<Options>(
    () => ({
      origins: [...chosen],
      formats: FORMATS.map(([f]) => f).filter((f) => formats.includes(f)),
      includeObservedValues: values,
      includeHidden: hidden,
    }),
    [chosen, formats, values, hidden],
  );
  const key = JSON.stringify(options);
  const current = reply !== null && reply.key === key ? reply : null;
  const bundle = ready ? (current?.bundle ?? null) : null;
  const preparing = ready && current === null;

  useEffect(() => {
    if (!open || !ready || written !== null) return;
    let live = true;
    void client.exportFiles(options).then((r) => {
      if (live) setReply({ key, bundle: r.type === "exported" ? r.bundle : null });
    });
    return () => {
      live = false;
    };
  }, [client, options, key, ready, open, written]);

  const toggle = <T,>(list: readonly T[], item: T) =>
    list.includes(item) ? list.filter((x) => x !== item) : [...list, item];

  const save = async (b: Bundle, names: readonly string[] | null, previous: Written | null) => {
    setWriting(true);
    const files = b.files.filter((f) => names === null || names.includes(f.name));
    const outcome = await platform.saveTextFiles(
      files.map((f) => ({ name: f.name, mediaType: f.mediaType, text: f.text })),
    );
    // A retry merges its outcomes into the earlier result, file by file.
    const merged: SaveResult =
      previous === null
        ? outcome
        : {
            files: previous.result.files.map(
              (f) => outcome.files.find((o) => o.name === f.name) ?? f,
            ),
          };
    setWriting(false);
    setWritten({ bundle: b, result: merged, values: previous?.values ?? values });
    setValues(false); // A7: the option turns itself off after every export
  };

  const verb = desktop ? "Write" : "Download";
  const status = !ready
    ? chosen.length === 0
      ? "Choose at least one origin to export."
      : "Choose at least one format."
    : preparing
      ? "Preparing the report for these choices…"
      : bundle === null
        ? "The export could not be prepared from this capture."
        : null;

  if (written !== null) {
    const files = written.result.files;
    const done = files.filter((f) => WRITTEN.includes(f.outcome));
    const rest = files.filter((f) => !WRITTEN.includes(f.outcome)).map((f) => f.name);
    const complete = rest.length === 0;
    const failed = files.some((f) => f.outcome === "failed");
    return (
      <Dialog
        open={open}
        onOpenChange={onOpenChange}
        wide
        {...(finalFocus === undefined ? {} : { finalFocus })}
        title={
          complete
            ? `${plural(done.length, "file", "files")} ${desktop ? "written" : "handed to the browser"}`
            : "Export stopped"
        }
        description={
          complete
            ? undefined
            : `${count(done.length)} of ${plural(files.length, "file", "files")} written`
        }
        footer={
          <>
            {complete ? null : (
              <Button
                disabled={writing}
                loading={writing}
                onClick={() => void save(written.bundle, rest, written)}
              >
                {`Try again with ${plural(rest.length, "file", "files")}`}
              </Button>
            )}
            <Button
              variant={complete ? "primary" : "secondary"}
              onClick={() => onOpenChange(false)}
            >
              {complete ? "Done" : "Close"}
            </Button>
          </>
        }
      >
        <ul className="export-files" aria-label="Files">
          {files.map((f) => (
            <li key={f.name} data-outcome={f.outcome}>
              <span className="export-file-name">{f.name}</span>
              <span className="export-file-outcome">{outcomeText(f.outcome, desktop)}</span>
            </li>
          ))}
        </ul>
        {failed ? (
          <Banner kind="error">
            A file could not be written: the folder may not allow writing, or the disk may be full.
            Try again and choose another folder in the Save dialog.
          </Banner>
        ) : null}
        <p className="export-after">
          {written.values
            ? `Observed values were included. "Include observed values" is off again.`
            : "Observed values were not included."}
          {written.bundle.report.redacted.length > 0
            ? " Withheld values were written as [REDACTED]."
            : null}
        </p>
      </Dialog>
    );
  }

  const fileCount = bundle?.files.length ?? 0;
  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      wide
      {...(finalFocus === undefined ? {} : { finalFocus })}
      title="Export"
      description="OpenAPI 3.1 and Markdown; every claim keeps its evidence label."
      footer={
        <>
          <Button onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button
            variant="primary"
            disabled={bundle === null || writing || preparing}
            loading={writing}
            onClick={() => {
              if (bundle !== null) void save(bundle, null, null);
            }}
          >
            {`${verb} ${plural(fileCount, "file", "files")}`}
          </Button>
        </>
      }
    >
      <div className="export-choices" aria-describedby={titleId}>
        <fieldset className="export-group">
          <legend className="section-caption">Origins</legend>
          {origins.map((o) => {
            // What this origin adds to the export (S04a): its endpoints and requests, static
            // assets and preflights only when that option is on (C10.7h).
            const mine = rows.filter((r) => r.origin === o && (hidden || !r.hidden));
            const requests = mine.reduce((n, r) => n + r.requestCount, 0);
            return (
              <div key={o} className="export-origin">
                <Checkbox
                  label={o}
                  checked={chosen.includes(o)}
                  onCheckedChange={() => setChosen((c) => toggle(c, o))}
                />
                <span className="export-origin-count">
                  {`${plural(mine.length, "endpoint", "endpoints")} · ${plural(requests, "request", "requests")}`}
                </span>
              </div>
            );
          })}
        </fieldset>
        <fieldset className="export-group">
          <legend className="section-caption">Formats</legend>
          {FORMATS.map(([f, label]) => (
            <Checkbox
              key={f}
              label={label}
              checked={formats.includes(f)}
              onCheckedChange={() => setFormats((c) => toggle(c, f))}
            />
          ))}
        </fieldset>
      </div>
      <div className="export-options">
        {/* A checkbox like the option below it: both are options of this export, not settings
            that act at once; the switch beside a checkbox read as unclear state (G6). */}
        <Checkbox
          label="Include observed values"
          checked={values}
          onCheckedChange={(v) => setValues(v)}
        />
        {values ? (
          <Banner kind="warn">
            Adds parameter values observed in this capture to the Markdown. They can contain names,
            emails or IDs. Secrets stay [REDACTED]. This option turns itself off after this export.
          </Banner>
        ) : null}
        <Checkbox
          label="Include static assets and preflights"
          checked={hidden}
          onCheckedChange={(v) => setHidden(v)}
        />
      </div>
      <p id={titleId} className="export-status" role="status">
        {status}
      </p>
      {bundle !== null ? <ReportView report={bundle.report} rows={rows} /> : null}
      <section className="export-destination" aria-label="Destination">
        <p className="section-caption">Destination</p>
        <p>
          {desktop
            ? "Each file opens the Windows Save dialog with its name filled in; choose the folder there. Windows asks before replacing a file with the same name. Cancelling a Save dialog stops the export."
            : "Each file is handed to the browser as a download; the browser decides the folder and the name it keeps."}
        </p>
      </section>
    </Dialog>
  );
}
