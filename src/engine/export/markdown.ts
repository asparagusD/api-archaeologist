// Markdown documentation, one document per observed origin (SPEC F9, ADR-0007, A7). It is
// generated from the OpenAPI documents (openapi.ts), so all three formats describe the same
// operations, status codes, parameters, schemas, evidence and omissions; the endpoint id in each
// operation's x-archaeologist finds the candidate for its original paths and, only when the
// "Include observed values" option is on, its redacted and truncated values and bodies. By
// default examples are type skeletons generated from the inferred schemas. Engine prose is
// written here; every captured string (names, paths, media types, values) goes through an
// encode.ts encoder, and URLs and paths are written as code so viewers never link them.
// Evidence columns say "k of n"; nothing is called required (SPEC F4, evidence-integrity 8).
import type { EndpointCandidate } from "../endpoints/group.ts";
import { originKey } from "../endpoints/url.ts";
import type { NormalizedEntry } from "../model/entry.ts";
import { extractParameters } from "../params/extractParameters.ts";
import { policy } from "../policy.ts";
import {
  safeBody,
  safeHeaderValue,
  safeNamedValue,
  safeSegment,
  safeToken,
  safeUrl,
  type SafeValue,
  type ViewContext,
} from "../view/safe.ts";
import { mdCell, mdCellCode, mdCode, mdFence, type FenceInfo } from "./encode.ts";
import {
  buildOpenApi,
  type OmittedReason,
  type OpenApiExport,
  type OpenApiInput,
  type OpenApiOptions,
} from "./openapi.ts";
import { markdownText, type ExportText } from "./serialize.ts";

export interface MarkdownOptions extends OpenApiOptions {
  /** A7: redacted, truncated parameter values and example bodies; off by default. */
  readonly includeObservedValues?: boolean;
}

export interface MarkdownExport {
  readonly origin: OpenApiExport["origin"];
  readonly text: ExportText;
}

type Obj = Record<string, unknown>;
const obj = (v: unknown): Obj => (v !== null && typeof v === "object" ? (v as Obj) : {});
const list = (v: unknown): Obj[] => (Array.isArray(v) ? (v as Obj[]) : []);
const str = (v: unknown): string => (typeof v === "string" ? v : "");
const num = (v: unknown): number => (typeof v === "number" ? v : 0);

const NOTHING = "Nothing observed in this capture.";
const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
const times = (n: number) => (n === 1 ? "once" : `${n} times`);

const OMITTED_TEXT: Readonly<Record<OmittedReason, string>> = {
  "hidden-class": "of hidden traffic classes (static assets, CORS preflights)",
  "no-response": "with no recorded response (status 0)",
  "status-unknown": "with a status outside 100 to 599",
  "unsupported-method": "with a method OpenAPI 3.1 has no field for",
  "path-key-collision": "whose redacted path collided with another endpoint",
};

/** At most `max` code points, never splitting a surrogate pair; longer text is marked. */
function truncate(s: string, max: number): string {
  const points = Array.from(s);
  return points.length <= max
    ? s
    : `${points.slice(0, max).join("")}… (truncated, ${points.length} characters)`;
}

/** A JSON example built from the schema's types only: "<string>", 0, true, null (A7). */
function skeleton(schema: Obj): unknown {
  const oneOf = list(schema.oneOf);
  if (oneOf.length > 0) return `<one of: ${oneOf.map((b) => str(b.type) || "any").join(" | ")}>`;
  switch (schema.type) {
    case "object": {
      const out = Object.create(null) as Obj;
      for (const [name, sub] of Object.entries(obj(schema.properties)))
        out[name] = skeleton(obj(sub));
      return out;
    }
    case "array":
      return schema.items === undefined ? [] : [skeleton(obj(schema.items))];
    case "string":
      return "<string>";
    case "integer":
    case "number":
      return 0;
    case "boolean":
      return true;
    case "null":
      return null;
    default:
      return "<any>";
  }
}

/** The schema without x-archaeologist, for reading. */
function plainSchema(v: unknown): unknown {
  if (Array.isArray(v)) return v.map(plainSchema);
  if (v === null || typeof v !== "object") return v;
  const out = Object.create(null) as Obj;
  for (const [k, x] of Object.entries(v)) if (k !== "x-archaeologist") out[k] = plainSchema(x);
  return out;
}

const json = (v: unknown) => JSON.stringify(v, null, 2);
/** A fenced block as lines of this document (the encoder's final newline is the line break). */
const block = (content: string, info: FenceInfo) => mdFence(content, info).replace(/\n$/, "");
const essence = (mime: string | undefined) => (mime ?? "").split(";")[0]?.trim().toLowerCase();

interface Context {
  readonly ctx: ViewContext;
  readonly input: OpenApiInput;
  readonly values: boolean;
}

/** Observed values per parameter (option on only), keyed by location and Safe name. */
function parameterValues(c: EndpointCandidate, k: Context): Map<string, string> {
  const out = new Map<string, string>();
  if (!k.values) return out;
  const origin = originKey(c.origin.value);
  for (const p of extractParameters(c, k.input.store).parameters) {
    const raw = p.name.value;
    const name =
      p.location === "path"
        ? raw
        : safeToken(raw, k.ctx, p.location === "query" ? "query" : "request.header");
    const shown = [...p.values].slice(0, policy.export.maxValuesPerParameter).map(([v, ids]) => {
      const safe: SafeValue =
        p.location === "path"
          ? safeSegment(v, origin, k.ctx)
          : p.location === "query"
            ? safeNamedValue(raw, v, "query", origin, k.ctx)
            : safeHeaderValue(
                { name: raw, lname: raw.toLowerCase(), value: v },
                "request",
                origin,
                k.ctx,
              );
      return `${mdCellCode(truncate(safe.text, policy.export.maxValueChars))} (${ids.length})`;
    });
    const more = p.values.size - shown.length + p.moreValues;
    const key = `${p.location}\n${p.location === "header" ? name.toLowerCase() : name}`;
    out.set(key, `${shown.join(", ")}${more > 0 ? `, and ${more} more` : ""}`);
  }
  return out;
}

interface Row {
  readonly name: string;
  readonly type: string;
  readonly presence: Obj;
  readonly typeEvidence: Obj;
  readonly note?: string;
  readonly key: string;
}

function table(rows: readonly Row[], values: Map<string, string>, k: Context): string[] {
  if (rows.length === 0) return [NOTHING];
  const withheld = "withheld (export option off)";
  return [
    "| Name | Inferred type | Observed values | Seen in | Evidence | Indicator |",
    "| --- | --- | --- | --- | --- | --- |",
    ...rows.map((r) => {
      const seen = num(r.presence.seenIn);
      const of = num(r.presence.of);
      const seenIn = `${seen} of ${of}${seen === of ? " (all requests)" : ""}`;
      const evidence = `type from ${num(r.typeEvidence.support)} of ${num(r.typeEvidence.outOf)} samples${r.note ?? ""}`;
      const shown = k.values ? (values.get(r.key) ?? "none recorded") : withheld;
      return `| ${mdCellCode(r.name)} | ${mdCell(r.type)} | ${shown} | ${seenIn} | ${evidence} | ${str(r.typeEvidence.indicator)} |`;
    }),
  ];
}

function rowOf(p: Obj, key: string): Row {
  const schema = obj(p.schema);
  return {
    name: str(p.name),
    type: str(schema.type),
    presence: obj(obj(p["x-archaeologist"]).presence),
    typeEvidence: obj(schema["x-archaeologist"]),
    key,
  };
}

function headerRows(op: Obj): Row[] {
  const params = list(op.parameters)
    .filter((p) => p.in === "header")
    .map((p) => rowOf(p, `header\n${str(p.name).toLowerCase()}`));
  const observed = list(obj(op["x-archaeologist"]).observedHeaders).map((h): Row => {
    const type = obj(h.type);
    return {
      name: str(h.name),
      type: str(type.value),
      presence: obj(h.presence),
      typeEvidence: type,
      note: h.group === "standard" ? "; set by the browser (inferred)" : "",
      key: `header\n${str(h.name).toLowerCase()}`,
    };
  });
  const byName = (a: Row, b: Row) => (a.key < b.key ? -1 : a.key > b.key ? 1 : 0);
  return [...params, ...observed].sort(byName);
}

/** One body example: a redacted, truncated captured body (option on) or a type skeleton. */
function example(media: string, entry: Obj, sample: string | undefined): string {
  if (sample !== undefined) return truncate(sample, policy.export.maxExampleBodyChars);
  const schema = obj(entry.schema);
  if (entry.schema !== undefined) return json(skeleton(schema));
  return `<${media === "*/*" ? "body" : `${media} body`} not shown>`;
}

/** The first captured body of the candidate for this side, status and media type (option on). */
function sampleBody(
  c: EndpointCandidate,
  side: "request" | "response",
  media: string,
  status: number | undefined,
  k: Context,
): string | undefined {
  if (!k.values) return undefined;
  const origin = originKey(c.origin.value);
  for (const id of c.entryIds) {
    const e: NormalizedEntry | undefined = k.input.store.entry(id);
    if (e === undefined) continue;
    const body =
      side === "request"
        ? { text: e.request.postData?.text, mime: e.request.postData?.mimeType, base64: false }
        : e.response?.status === status
          ? {
              text: e.response?.content?.text,
              mime: e.response?.content?.mimeType,
              base64: e.response?.content?.base64 ?? false,
            }
          : undefined;
    if (body?.text === undefined) continue;
    const type = essence(body.mime) || "*/*";
    if (safeToken(type, k.ctx, `${side}.body`) !== media) continue;
    const b = safeBody(body.text, body.mime, body.base64, side, origin, k.ctx);
    return b.text ?? `<${b.state} body>`;
  }
  return undefined;
}

function content(map: unknown, empty: string): string[] {
  const entries = Object.entries(obj(map));
  if (entries.length === 0) return [empty];
  const out: string[] = [];
  for (const [media, m] of entries) {
    const media_ = obj(m);
    const ev = obj(media_["x-archaeologist"]);
    const label = media === "*/*" ? "Content type not declared" : `Content type ${mdCode(media)}`;
    const bodies = plural(num(ev.bodies), "body", "bodies");
    if (media_.schema === undefined) {
      out.push(
        `${label}: ${bodies} observed. ${
          ev.note === "no body could be parsed"
            ? "No body could be parsed (too deep or malformed JSON), so no schema was inferred."
            : "Schema inference unavailable for this content type."
        }`,
        "",
      );
      continue;
    }
    const s = obj(obj(media_.schema)["x-archaeologist"]);
    out.push(
      `${label}: ${bodies} observed. Inferred schema (${num(s.support)} of ${num(s.outOf)} samples, ${str(s.indicator)}):`,
      "",
      block(json(plainSchema(media_.schema)), "json"),
      "",
    );
  }
  while (out.at(-1) === "") out.pop(); // the caller places the blank line after the section
  return out;
}

function endpoint(
  path: string,
  method: string,
  op: Obj,
  c: EndpointCandidate,
  k: Context,
): string[] {
  const ev = obj(op["x-archaeologist"]);
  const n = num(ev.requests);
  const responses = obj(op.responses);
  const statuses = Object.keys(responses);
  const template = c.template.value;
  const auth = obj(ev.authorization);
  const description = [
    `${method.toUpperCase()} request observed ${times(n)} in this capture.`,
    `Status codes observed: ${statuses.map((s) => `${s} (${times(num(obj(obj(responses[s])["x-archaeologist"]).observations))})`).join(", ")}.`,
    template.rules.length > 0
      ? `Path template inferred (rules ${template.rules.join(", ")}): placeholders stand for the original segments listed under Observed Examples.`
      : "Path observed as is, not normalized.",
    ...(c.statuses.noResponse.length > 0
      ? [`No response recorded for ${c.statuses.noResponse.length} of ${n} requests.`]
      : []),
    ...(num(auth.seenIn) > 0
      ? [`Authorization header observed on ${num(auth.seenIn)} of ${n} requests (value redacted).`]
      : []),
  ].join(" ");

  const values = parameterValues(c, k);
  const params = list(op.parameters);
  const rows = (where: string) =>
    params.filter((p) => p.in === where).map((p) => rowOf(p, `${where}\n${str(p.name)}`));

  const origin = originKey(c.origin.value);
  const originals = [...c.originalPaths.keys()];
  const listed = originals.slice(0, policy.export.maxOriginalPathsListed);
  const requestContent = Object.entries(obj(obj(op.requestBody).content));
  const [reqMedia, reqEntry] = requestContent[0] ?? [];
  const firstStatus = statuses[0] ?? "";
  const [resMedia, resEntry] = Object.entries(obj(obj(responses[firstStatus]).content))[0] ?? [];
  const firstPath = listed[0] === undefined ? path : safeUrl(listed[0], origin, k.ctx);
  const request = [
    `${method.toUpperCase()} ${firstPath}`,
    ...(reqMedia === undefined
      ? []
      : ["", example(reqMedia, obj(reqEntry), sampleBody(c, "request", reqMedia, undefined, k))]),
  ].join("\n");
  const response = [
    `HTTP ${firstStatus}`,
    ...(resMedia === undefined
      ? []
      : [
          "",
          example(
            resMedia,
            obj(resEntry),
            sampleBody(c, "response", resMedia, Number(firstStatus), k),
          ),
        ]),
  ].join("\n");

  return [
    `### ${mdCode(`${method.toUpperCase()} ${path}`)}`,
    "",
    "#### Description",
    "",
    description,
    "",
    "#### Path Parameters",
    "",
    ...table(rows("path"), values, k),
    "",
    "#### Query Parameters",
    "",
    ...table(rows("query"), values, k),
    "",
    "#### Request Headers",
    "",
    ...table(headerRows(op), values, k),
    "",
    "#### Request Body",
    "",
    ...(op.requestBody === undefined ? [NOTHING] : content(obj(op.requestBody).content, NOTHING)),
    "",
    "#### Responses",
    "",
    ...statuses.flatMap((s) => {
      const r = obj(responses[s]);
      return [
        `**${s}**: ${str(r.description)}`,
        "",
        ...content(r.content, "No response body observed."),
        "",
      ];
    }),
    "#### Observed Examples",
    "",
    `Original paths (${originals.length}${originals.length > listed.length ? `, first ${listed.length} shown` : ""}):`,
    "",
    block(listed.map((p) => safeUrl(p, origin, k.ctx)).join("\n"), "text"),
    "",
    `Example request${k.values ? " (redacted)" : " (type skeleton)"}:`,
    "",
    block(request, "http"),
    "",
    `Example response${k.values ? " (redacted)" : " (type skeleton)"}:`,
    "",
    block(response, "http"),
  ];
}

function howToRead(k: Context): string[] {
  const redactions = k.ctx.report.entries();
  const rules = [...new Set(redactions.map((r) => `${mdCode(r.location)}: ${mdCode(r.rule)}`))];
  const placeholder = mdCode(policy.redact.placeholder);
  return [
    "## How to read this document",
    "",
    "This document describes HTTP traffic recorded in a browser and saved as a HAR file. It reports what was seen in that capture and what was inferred from it; it is not a description of how the API is designed or what it expects.",
    "",
    "- **Observed**: seen directly in the capture, such as an origin, a method, a path, a status code or a header name.",
    "- **Inferred**: derived from several observations by a named rule, such as a path template with a placeholder like `{id}`, a parameter type or a JSON schema.",
    '- **k of n**: present in k of the n requests or samples examined. "2 of 2 (all requests)" means present every time in this capture, nothing more.',
    "- **Find number**: the 1-based position of an entry in the HAR file's `log.entries`; the OpenAPI files list the find numbers behind each item under `x-archaeologist`.",
    "",
    "Every item carries one of four indicators:",
    "",
    "- **Observed once**: an observed fact seen in exactly one entry.",
    "- **Observed multiple times**: an observed fact seen in two or more entries.",
    "- **Inferred from multiple samples**: an inference from two or more samples, with no conflict and no limit reached.",
    "- **Uncertain**: an inference from one sample, from conflicting types (shown as `oneOf`), or where a limit was reached.",
    "",
    `Secret values are replaced by ${placeholder}. Path segments that look like secrets or one-off tokens are shown as \`REDACTED-<n>\`, where the same n stands for the same value. Names stay visible.`,
    "",
    ...(rules.length === 0
      ? ["No redaction rule fired while this export was written."]
      : [
          "Redaction rules that fired while this export was written (location: rule):",
          "",
          ...rules.map((r) => `- ${r}`),
        ]),
    "",
    k.values
      ? `Observed values are included (export option "Include observed values"), redacted, with each value cut at ${policy.export.maxValueChars} characters and each example body at ${policy.export.maxExampleBodyChars}.`
      : 'Observed values are left out: parameter tables say "withheld" and examples are type skeletons (`"<string>"`, `0`, `true`) built from the inferred schemas. The export option "Include observed values" adds redacted, truncated values.',
  ];
}

function overview(x: OpenApiExport, k: Context, endpoints: number): string[] {
  const { entries, skipped } = k.input.summary;
  const omitted = x.omitted.map(
    (o) => `${plural(o.count, "entry", "entries")} ${OMITTED_TEXT[o.what]}`,
  );
  return [
    "## Overview",
    "",
    `- Source file: ${mdCode(safeToken(k.input.sourceName, k.ctx, "url"))}`,
    `- ${plural(entries, "entry", "entries")} in the file, ${skipped} skipped as unreadable.`,
    `- ${plural(endpoints, "endpoint", "endpoints")} in this document for this origin.`,
    omitted.length === 0 ? "- Left out: nothing." : `- Left out: ${omitted.join("; ")}.`,
    `- Rules: policy ${mdCode(policy.version)}.`,
    "- Each item below is labelled observed or inferred, with its k of n and indicator; see How to read this document.",
  ];
}

function document(x: OpenApiExport, byId: Map<string, EndpointCandidate>, k: Context): string[] {
  const paths = obj(x.document.paths);
  const sections: string[] = [];
  let count = 0;
  for (const [path, item] of Object.entries(paths)) {
    for (const [method, op] of Object.entries(obj(item))) {
      const c = byId.get(str(obj(obj(op)["x-archaeologist"]).endpoint));
      if (c === undefined) continue; // every operation names its candidate (openapi.ts)
      count++;
      sections.push(...endpoint(path, method, obj(op), c, k), "");
    }
  }
  const servers = list(x.document.servers).map((s) => `- ${mdCode(str(s.url))}`);
  return [
    `# ${mdCode(x.origin)}`,
    "",
    "Generated by API Archaeologist from browser traffic recorded in a HAR file, for this one origin.",
    "",
    ...howToRead(k),
    "",
    ...overview(x, k, count),
    "",
    "## Base URLs",
    "",
    ...servers,
    "",
    "## Endpoints",
    "",
    ...(count === 0 ? [NOTHING] : sections),
  ];
}

/** Markdown for OpenAPI documents already built with the same input and context (bundle.ts). */
export function markdownFor(
  x: OpenApiExport,
  input: OpenApiInput,
  ctx: ViewContext,
  options: MarkdownOptions = {},
): MarkdownExport {
  const byId = new Map<string, EndpointCandidate>(input.endpoints.map((c) => [c.id, c]));
  const k: Context = { ctx, input, values: options.includeObservedValues === true };
  return { origin: x.origin, text: markdownText(document(x, byId, k)) };
}

export function buildMarkdown(
  input: OpenApiInput,
  ctx: ViewContext,
  options: MarkdownOptions = {},
): MarkdownExport[] {
  return buildOpenApi(input, ctx, options).map((x) => markdownFor(x, input, ctx, options));
}
