// Normalize stage for one HAR entry (ADR-0004, SPEC Feature 1 "Tolerance", A4, A9): an unknown
// value in, `{ entry?, diagnostics }` out. An entry without a usable request is skipped with its
// find number and the reason; everything else is kept with what it has. A field of the wrong
// type counts as absent and is named in a `field-wrong-type` warning; nothing is coerced. Never
// throws, and diagnostics carry codes, field names and counts only.
import { info, skipped, warning, type Diagnostic, type HarField } from "../model/diagnostic.ts";
import type {
  Content,
  EntryMeta,
  Header,
  NameValue,
  NormalizedEntry,
  NormalizedRequest,
  NormalizedResponse,
  PostData,
  PostParam,
} from "../model/entry.ts";
import { entryIdFromPosition, type EntryId } from "../model/ids.ts";
import {
  asObject,
  asciiLower,
  readArray,
  readField,
  readNumber,
  readObject,
  readString,
  type Read,
} from "./readers.ts";

export interface NormalizeResult {
  readonly entry?: NormalizedEntry;
  readonly diagnostics: readonly Diagnostic[];
}

/** Collects the warnings of one entry and turns reads into values. */
class Reader {
  readonly diagnostics: Diagnostic[] = [];
  readonly id: EntryId;
  constructor(id: EntryId) {
    this.id = id;
  }

  wrong(field: HarField, ignored?: number): void {
    const detail = ignored === undefined ? {} : { detail: { actual: ignored } };
    this.diagnostics.push(warning("field-wrong-type", { entryId: this.id, field, ...detail }));
  }
  take<T>(read: Read<T>, field: HarField): T | undefined {
    if (read.state === "wrong") this.wrong(field);
    return read.state === "ok" ? read.value : undefined;
  }
  string(value: unknown, key: string, field: HarField): string | undefined {
    return this.take(readString(value, key), field);
  }
  /** A HAR size: a non-negative integer; -1 means unknown and is not reported. */
  size(value: unknown, key: string, field: HarField): number | undefined {
    const n = this.take(readNumber(value, key), field);
    if (n === undefined || n === -1) return undefined;
    if (Number.isSafeInteger(n) && n >= 0) return n;
    this.wrong(field);
    return undefined;
  }
  /** Items of a list, keeping those `item` accepts and counting the rest in one warning. */
  list<T>(
    value: unknown,
    key: string,
    field: HarField,
    item: (v: unknown) => T | undefined,
  ): T[] | undefined {
    const items = this.take(readArray(value, key), field);
    if (items === undefined) return undefined;
    const kept: T[] = [];
    for (const v of items) {
      const t = item(v);
      if (t !== undefined) kept.push(t);
    }
    if (kept.length < items.length) this.wrong(field, items.length - kept.length);
    return kept;
  }
}

function pair(v: unknown): NameValue | undefined {
  const name = readString(v, "name");
  const value = readString(v, "value");
  return name.state === "ok" && value.state === "ok"
    ? { name: name.value, value: value.value }
    : undefined;
}

function header(v: unknown): Header | undefined {
  const p = pair(v);
  return p && { name: p.name, lname: asciiLower(p.name), value: p.value };
}

function param(v: unknown): PostParam | undefined {
  const name = readString(v, "name");
  if (name.state !== "ok") return undefined;
  const out: { -readonly [K in keyof PostParam]: PostParam[K] } = { name: name.value };
  for (const key of ["value", "fileName", "contentType"] as const) {
    const r = readString(v, key);
    if (r.state === "wrong") return undefined;
    if (r.state === "ok") out[key] = r.value;
  }
  return out;
}

/** Drops absent members so optional fields stay absent (exactOptionalPropertyTypes). */
function defined<T extends object>(o: T): { [K in keyof T]: Exclude<T[K], undefined> } {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(o)) if (v !== undefined) out[k] = v;
  return out as { [K in keyof T]: Exclude<T[K], undefined> };
}

const samePairs = (a: readonly NameValue[], b: readonly NameValue[]) =>
  a.length === b.length && a.every((p, i) => p.name === b[i]?.name && p.value === b[i]?.value);

/** The query split on & and = without decoding: how some browsers record queryString. */
function rawPairs(search: string): NameValue[] {
  return search
    .slice(1)
    .split("&")
    .filter((s) => s !== "")
    .map((s) => {
      const eq = s.indexOf("=");
      return eq < 0 ? { name: s, value: "" } : { name: s.slice(0, eq), value: s.slice(eq + 1) };
    });
}

/** Fields are read in HAR order, so warnings come out in a stable, readable order. */
function meta(raw: object, r: Reader): EntryMeta {
  const startedDateTime = r.string(raw, "startedDateTime", "entry.startedDateTime");
  const time = r.take(readNumber(raw, "time"), "entry.time");
  return {
    ...defined({
      startedDateTime,
      time: time !== undefined && time >= 0 ? time : undefined,
      serverIPAddress: r.string(raw, "serverIPAddress", "entry.serverIPAddress"),
      pageref: r.string(raw, "pageref", "entry.pageref"),
      resourceType: r.string(raw, "_resourceType", "entry._resourceType"),
    }),
    webSocketMessages: readArray(raw, "_webSocketMessages").state === "ok",
  };
}

function postData(request: object, r: Reader): PostData | undefined {
  const pd = r.take(readObject(request, "postData"), "request.postData");
  if (pd === undefined) return undefined;
  return defined({
    mimeType: r.string(pd, "mimeType", "request.postData.mimeType"),
    text: r.string(pd, "text", "request.postData.text"),
    params: r.list(pd, "params", "request.postData.params", param),
  });
}

function request(
  req: object,
  method: string,
  url: string,
  parsed: URL,
  r: Reader,
): NormalizedRequest {
  const query = [...parsed.searchParams].map(([name, value]) => ({ name, value }));
  const queryString = r.list(req, "queryString", "request.queryString", pair);
  if (
    queryString &&
    !samePairs(queryString, query) &&
    !samePairs(queryString, rawPairs(parsed.search))
  ) {
    r.diagnostics.push(
      warning("query-string-mismatch", { entryId: r.id, field: "request.queryString" }),
    );
  }
  return {
    method,
    url,
    ...defined({ httpVersion: r.string(req, "httpVersion", "request.httpVersion") }),
    headers: r.list(req, "headers", "request.headers", header) ?? [],
    query,
    ...defined({ queryString }),
    cookies: r.list(req, "cookies", "request.cookies", pair) ?? [],
    ...defined({
      postData: postData(req, r),
      headersSize: r.size(req, "headersSize", "request.headersSize"),
      bodySize: r.size(req, "bodySize", "request.bodySize"),
    }),
  };
}

function content(res: object, r: Reader): Content | undefined {
  const c = r.take(readObject(res, "content"), "response.content");
  if (c === undefined) return undefined;
  const size = r.size(c, "size", "response.content.size");
  const mimeType = r.string(c, "mimeType", "response.content.mimeType");
  const text = r.string(c, "text", "response.content.text");
  const encoding = r.string(c, "encoding", "response.content.encoding");
  return {
    ...defined({ size, mimeType, text, encoding }),
    base64: encoding !== undefined && asciiLower(encoding) === "base64",
  };
}

/**
 * Status 0, or no response object, means no response was observed (F1): the entry is kept and
 * labelled. A status that is not an integer from 100 to 599 keeps the response without a status
 * (ADR-0004), so it is never grouped on.
 */
function response(entry: object, r: Reader): NormalizedResponse | undefined {
  const res = r.take(readObject(entry, "response"), "response");
  if (res === undefined) {
    r.diagnostics.push(info("no-response", { entryId: r.id, field: "response" }));
    return undefined;
  }
  const read = readNumber(res, "status");
  if (read.state === "ok" && read.value === 0) {
    r.diagnostics.push(info("no-response", { entryId: r.id, field: "response.status" }));
    return undefined;
  }
  let status: number | undefined;
  if (read.state === "wrong") r.wrong("response.status");
  else if (
    read.state === "ok" &&
    Number.isInteger(read.value) &&
    read.value >= 100 &&
    read.value <= 599
  ) {
    status = read.value;
  } else {
    r.diagnostics.push(warning("status-out-of-range", { entryId: r.id, field: "response.status" }));
  }
  return {
    ...defined({
      status,
      statusText: r.string(res, "statusText", "response.statusText"),
      httpVersion: r.string(res, "httpVersion", "response.httpVersion"),
    }),
    headers: r.list(res, "headers", "response.headers", header) ?? [],
    cookies: r.list(res, "cookies", "response.cookies", pair) ?? [],
    ...defined({
      content: content(res, r),
      redirectURL: r.string(res, "redirectURL", "response.redirectURL"),
      headersSize: r.size(res, "headersSize", "response.headersSize"),
      bodySize: r.size(res, "bodySize", "response.bodySize"),
    }),
  };
}

function parseUrl(url: string): URL | undefined {
  try {
    return new URL(url);
  } catch {
    return undefined; // the message may quote the URL; only the fact is kept
  }
}

/** `position` is the 0-based index in `log.entries`; the entry's id is its find number. */
export function normalizeEntry(raw: unknown, position: number): NormalizeResult {
  const id = entryIdFromPosition(position);
  const skip = (code: Parameters<typeof skipped>[0], field: HarField): NormalizeResult => ({
    diagnostics: [skipped(code, id, field)],
  });
  try {
    const entry = asObject(raw);
    if (entry === undefined) return skip("entry-not-object", "entry");
    const req = asObject(readField(entry, "request"));
    if (req === undefined) return skip("missing-request", "request");
    const method = readString(req, "method");
    if (method.state !== "ok" || method.value === "")
      return skip("missing-method", "request.method");
    const url = readString(req, "url");
    if (url.state !== "ok" || url.value === "") return skip("missing-url", "request.url");
    const parsed = parseUrl(url.value);
    if (parsed === undefined) return skip("unparseable-url", "request.url");

    const r = new Reader(id);
    const normalized: NormalizedEntry = {
      id,
      meta: meta(entry, r),
      request: request(req, method.value, url.value, parsed, r),
      ...defined({ response: response(entry, r) }),
    };
    return { entry: normalized, diagnostics: r.diagnostics };
  } catch {
    // A throw here is a bug, not bad input: this entry is skipped, the others are kept.
    return skip("entry-internal-error", "entry");
  }
}
