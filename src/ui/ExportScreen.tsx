// The plain export screen (C7.4; the designed dialog is C9.8): choose origins, formats and
// options, read the value-free report preview the worker builds for exactly those choices, then
// Export writes the files through the platform port (native save dialog per file on desktop,
// downloads in the browser) and shows each file's outcome. With several origins none is chosen
// until the user picks (SPEC F8). "Include observed values" is off by default and resets after
// each export (A7). Every string is app-authored, a count, an engine code, a portable file name
// or a Safe origin, rendered as React text. Unstyled beyond legibility until the C8 design system.
import { useEffect, useId, useMemo, useState } from "react";
import type { SafeText } from "../engine/view/types";
import type { FileOutcome, PlatformPort, SaveResult } from "../platform/port";
import type { EngineClient } from "../worker/client";
import type { WorkerRequest, WorkerResponse } from "../worker/protocol";

type Options = Extract<WorkerRequest, { type: "export" }>["options"];
type Bundle = Extract<WorkerResponse, { type: "exported" }>["bundle"];
type Format = Options["formats"][number];

const FORMATS: readonly [Format, string][] = [
  ["openapi-json", "OpenAPI JSON"],
  ["openapi-yaml", "OpenAPI YAML"],
  ["markdown", "Markdown"],
];

const OMITTED_TEXT: Readonly<Record<Bundle["report"]["omitted"][number]["what"], string>> = {
  "hidden-class": "of hidden traffic classes (static assets, CORS preflights)",
  "no-response": "with no recorded response (status 0)",
  "status-unknown": "with a status outside 100 to 599",
  "unsupported-method": "with a method OpenAPI 3.1 has no field for",
  "path-key-collision": "whose redacted path collided with another endpoint",
  "observed-values": "",
};

const OUTCOME_TEXT: Readonly<Record<FileOutcome, string>> = {
  saved: "saved",
  downloaded: "handed to the browser as a download",
  cancelled: "cancelled, not written",
  failed: "not written",
  "not-started":
    "not started: the browser allows 10 downloads per click; export the rest again with fewer origins",
};

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

function omittedLine(o: Bundle["report"]["omitted"][number]): string {
  return o.what === "observed-values"
    ? `${plural(o.count, "parameter whose observed values are", "parameters whose observed values are")} left out (option off)`
    : `${plural(o.count, "entry", "entries")} ${OMITTED_TEXT[o.what]}`;
}

function Preview({ bundle }: { bundle: Bundle }) {
  const id = useId();
  const { report } = bundle;
  return (
    <section aria-labelledby={id}>
      <h3 id={id}>Export preview</h3>
      <p>{plural(report.endpoints, "endpoint", "endpoints")} written.</p>
      <h4>Files</h4>
      <ul>
        {bundle.files.map((f) => (
          <li key={f.name}>{f.name}</li>
        ))}
      </ul>
      <h4>Left out</h4>
      {report.omitted.length === 0 ? (
        <p>Nothing.</p>
      ) : (
        <ul>
          {report.omitted.map((o) => (
            <li key={o.what}>{omittedLine(o)}</li>
          ))}
        </ul>
      )}
      <h4>Redacted (location: rule, count)</h4>
      {report.redacted.length === 0 ? (
        <p>No value needed redaction in these files.</p>
      ) : (
        <ul>
          {report.redacted.map((r) => (
            <li key={`${r.location} ${r.rule}`}>{`${r.location}: ${r.rule} (${r.count})`}</li>
          ))}
        </ul>
      )}
      <h4>Sampled bodies</h4>
      {report.sampled.length === 0 ? (
        <p>Every captured JSON body was used for the schemas.</p>
      ) : (
        <ul>
          {report.sampled.map((s, i) => (
            <li
              key={i}
            >{`${s.endpointId}: ${s.used} of ${s.observed} bodies used for the schema`}</li>
          ))}
        </ul>
      )}
    </section>
  );
}

export interface ExportScreenProps {
  client: EngineClient;
  platform: PlatformPort;
  origins: readonly SafeText[];
}

export function ExportScreen({ client, platform, origins }: ExportScreenProps) {
  const headingId = useId();
  const [chosen, setChosen] = useState<readonly SafeText[]>(origins.length === 1 ? origins : []);
  const [formats, setFormats] = useState<readonly Format[]>(FORMATS.map(([f]) => f));
  const [values, setValues] = useState(false);
  const [hidden, setHidden] = useState(false);
  /** The latest reply and the options it answers; a reply for older choices never shows. */
  const [reply, setReply] = useState<{ key: string; bundle: Bundle | null } | null>(null);
  const [saving, setSaving] = useState(false);
  const [result, setResult] = useState<SaveResult | null>(null);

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
    if (!ready) return;
    let live = true;
    void client.exportFiles(options).then((r) => {
      if (live) setReply({ key, bundle: r.type === "exported" ? r.bundle : null });
    });
    return () => {
      live = false;
    };
  }, [client, options, key, ready]);

  const toggle = <T,>(list: readonly T[], item: T) =>
    list.includes(item) ? list.filter((x) => x !== item) : [...list, item];

  const onExport = async () => {
    if (bundle === null) return;
    setSaving(true);
    setResult(null);
    const outcome = await platform.saveTextFiles(
      bundle.files.map((f) => ({ name: f.name, mediaType: f.mediaType, text: f.text })),
    );
    setSaving(false);
    setResult(outcome);
    setValues(false); // A7: the option resets after each export
  };

  const statusText = !ready
    ? chosen.length === 0
      ? "Choose at least one origin to export."
      : "Choose at least one format."
    : preparing
      ? "Preparing the export preview."
      : saving
        ? "Writing the files."
        : bundle === null
          ? "The export could not be prepared."
          : `Ready to export ${plural(bundle.files.length, "file", "files")}.`;

  return (
    <section aria-labelledby={headingId}>
      <h2 id={headingId}>Export</h2>
      <fieldset>
        <legend>Origins</legend>
        {origins.map((o) => (
          <label key={o}>
            <input
              type="checkbox"
              checked={chosen.includes(o)}
              onChange={() => setChosen((c) => toggle(c, o))}
            />{" "}
            {o}
          </label>
        ))}
      </fieldset>
      <fieldset>
        <legend>Formats</legend>
        {FORMATS.map(([f, label]) => (
          <label key={f}>
            <input
              type="checkbox"
              checked={formats.includes(f)}
              onChange={() => setFormats((c) => toggle(c, f))}
            />{" "}
            {label}
          </label>
        ))}
      </fieldset>
      <fieldset>
        <legend>Options</legend>
        <label>
          <input type="checkbox" checked={values} onChange={() => setValues((v) => !v)} /> Include
          observed values in the Markdown (redacted, truncated)
        </label>
        {values ? (
          <p>
            Warning: the Markdown will contain real values from the capture, such as names, emails
            or IDs, with secrets still redacted. This option turns off after the export.
          </p>
        ) : null}
        <label>
          <input type="checkbox" checked={hidden} onChange={() => setHidden((v) => !v)} /> Include
          static assets and preflights
        </label>
      </fieldset>
      <p role="status" aria-live="polite">
        {statusText}
      </p>
      {bundle !== null ? <Preview bundle={bundle} /> : null}
      <p>
        <button
          type="button"
          disabled={bundle === null || saving || preparing}
          aria-busy={saving}
          onClick={() => void onExport()}
        >
          Export
        </button>
      </p>
      {result !== null ? (
        <section aria-label="Export result">
          <h3>Result</h3>
          <ul>
            {result.files.map((f) => (
              <li key={f.name}>{`${f.name}: ${OUTCOME_TEXT[f.outcome]}`}</li>
            ))}
          </ul>
        </section>
      ) : null}
    </section>
  );
}
