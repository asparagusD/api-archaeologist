// The export bundle (DATA_MODEL "Export bundle", ADR-0002, ADR-0007, A7): the files the user
// chose, per chosen origin and format, plus a value-free report shown before saving. One fresh
// ViewContext per bundle, so REDACTED-<n> numbers agree across a bundle's files and the report
// counts only this export's redactions. OpenAPI files never carry observed values; with
// includeObservedValues the Markdown adds redacted, truncated values and bodies. The report
// gives endpoints written, redactions by location and rule, what was left out and why, sampled
// body groups and the options used. Names come from exportFileName and are unique per bundle.
import { originKey } from "../endpoints/url.ts";
import { ViewContext, safeToken, type SafeText } from "../view/safe.ts";
import { exportFileName, type ExportFormat } from "./fileName.ts";
import { markdownFor } from "./markdown.ts";
import {
  buildOpenApi,
  type OmittedReason,
  type OpenApiExport,
  type OpenApiInput,
} from "./openapi.ts";
import { toJson, toYaml, type ExportText } from "./serialize.ts";

export type { ExportFormat } from "./fileName.ts";

export interface ExportOptions {
  /** Origin keys as the session view lists them (`scheme://host:port`); absent means all. */
  readonly origins?: readonly string[];
  readonly formats: readonly ExportFormat[];
  /** A7: redacted, truncated values in the Markdown; off by default. */
  readonly includeObservedValues?: boolean;
  /** A3: static assets and preflights; off by default. */
  readonly includeHidden?: boolean;
}

export interface ExportFile {
  readonly name: string;
  readonly mediaType: string;
  readonly format: ExportFormat;
  readonly origin: SafeText;
  readonly text: ExportText;
}

export type ReportOmission = OmittedReason | "observed-values";

export interface ExportReport {
  readonly endpoints: number;
  readonly origins: readonly {
    readonly origin: SafeText;
    readonly endpoints: number;
    readonly omitted: readonly { readonly what: OmittedReason; readonly count: number }[];
  }[];
  readonly redacted: readonly {
    readonly location: string;
    readonly rule: string;
    readonly count: number;
  }[];
  readonly omitted: readonly { readonly what: ReportOmission; readonly count: number }[];
  readonly sampled: readonly {
    readonly endpointId: string;
    readonly used: number;
    readonly observed: number;
  }[];
  readonly options: {
    readonly formats: readonly ExportFormat[];
    readonly includeObservedValues: boolean;
    readonly includeHidden: boolean;
  };
}

export interface ExportBundle {
  readonly files: readonly ExportFile[];
  readonly report: ExportReport;
}

const MEDIA: Readonly<Record<ExportFormat, string>> = {
  "openapi-json": "application/json",
  "openapi-yaml": "application/yaml",
  markdown: "text/markdown",
};
const FORMAT_ORDER: readonly ExportFormat[] = ["openapi-json", "openapi-yaml", "markdown"];
const OMISSION_ORDER: readonly ReportOmission[] = [
  "hidden-class",
  "unsupported-class",
  "no-response",
  "status-unknown",
  "unsupported-method",
  "path-key-collision",
  "observed-values",
];

type Obj = Record<string, unknown>;
const obj = (v: unknown): Obj => (v !== null && typeof v === "object" ? (v as Obj) : {});
const list = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);

/** Every operation of a document, with its x-archaeologist. */
function operations(x: OpenApiExport): Obj[] {
  return Object.values(obj(x.document.paths)).flatMap((item) => Object.values(obj(item)).map(obj));
}

/** Parameters and observed headers whose values a Markdown file would show with the option on. */
function valueSlots(x: OpenApiExport): number {
  return operations(x).reduce(
    (n, op) =>
      n + list(op.parameters).length + list(obj(op["x-archaeologist"]).observedHeaders).length,
    0,
  );
}

function sampled(x: OpenApiExport): ExportReport["sampled"][number][] {
  const out: ExportReport["sampled"][number][] = [];
  for (const op of operations(x)) {
    const endpointId = String(obj(op["x-archaeologist"]).endpoint);
    const bodies = [op.requestBody, ...Object.values(obj(op.responses))];
    for (const b of bodies)
      for (const media of Object.values(obj(obj(b).content))) {
        const s = obj(obj(obj(media)["x-archaeologist"]).sampled);
        if (typeof s.chosen === "number" && typeof s.observed === "number" && s.chosen < s.observed)
          out.push({ endpointId, used: Number(s.parsed), observed: s.observed });
      }
  }
  return out;
}

export function exportBundle(input: OpenApiInput, options: ExportOptions): ExportBundle {
  const ctx = new ViewContext();
  const selector = new ViewContext(); // the origin keys' Safe text, kept out of the report
  const chosen = options.origins === undefined ? undefined : new Set(options.origins);
  const endpoints = input.endpoints.filter(
    (c) =>
      chosen === undefined || chosen.has(safeToken(originKey(c.origin.value), selector, "url")),
  );
  const scoped: OpenApiInput = { ...input, endpoints };
  const flags = {
    includeObservedValues: options.includeObservedValues === true,
    includeHidden: options.includeHidden === true,
  };
  const formats = FORMAT_ORDER.filter((f) => options.formats.includes(f));
  const exports = buildOpenApi(scoped, ctx, flags);

  const taken = new Set<string>();
  const files: ExportFile[] = [];
  for (const x of exports)
    for (const format of formats) {
      const text =
        format === "openapi-json"
          ? toJson(x.document)
          : format === "openapi-yaml"
            ? toYaml(x.document)
            : markdownFor(x, scoped, ctx, flags).text;
      const name = exportFileName(x.origin, format, taken);
      files.push({ name, mediaType: MEDIA[format], format, origin: x.origin, text });
    }

  const totals = new Map<ReportOmission, number>();
  const add = (what: ReportOmission, count: number) =>
    count > 0 && totals.set(what, (totals.get(what) ?? 0) + count);
  for (const x of exports) for (const o of x.omitted) add(o.what, o.count);
  if (formats.includes("markdown") && !flags.includeObservedValues)
    for (const x of exports) add("observed-values", valueSlots(x));

  const origins = exports.map((x) => ({
    origin: x.origin,
    endpoints: operations(x).length,
    omitted: x.omitted,
  }));
  return {
    files,
    report: {
      endpoints: origins.reduce((n, o) => n + o.endpoints, 0),
      origins,
      redacted: ctx.report.entries(),
      omitted: OMISSION_ORDER.filter((w) => totals.has(w)).map((what) => ({
        what,
        count: totals.get(what) ?? 0,
      })),
      sampled: exports.flatMap(sampled),
      options: { formats, ...flags },
    },
  };
}
