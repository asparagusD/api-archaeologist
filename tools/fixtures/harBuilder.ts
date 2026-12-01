// Fluent builder for synthetic HAR 1.2 captures (TEST_STRATEGY fixture catalogue). Pure and
// deterministic: timestamps and timings come from a seeded PRNG, so the same calls with the same
// seed always give the same text. Break helpers (`drop`, `set`) make malformed captures on purpose.
// Runs under Node's type stripping and inside Vitest: erasable syntax only, `.ts` imports.

type Json = null | boolean | number | string | Json[] | { [key: string]: Json };
type Pair = { name: string; value: string };
type Edit = { path: string; op: "drop" } | { path: string; op: "set"; value: unknown };

export interface Timings {
  blocked: number;
  dns: number;
  connect: number;
  send: number;
  wait: number;
  receive: number;
  ssl: number;
}

export interface HarOptions {
  /** PRNG seed for timestamps and timings. Default 1. */
  seed?: number;
}

const START = Date.UTC(2026, 0, 1, 9, 0, 0);
const FORBIDDEN = new Set(["__proto__", "prototype", "constructor"]);
const utf8 = new TextEncoder();

/** mulberry32: a small, well-known 32-bit PRNG; fine for fixtures, not for anything secret. */
export function prng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function base64(bytes: Uint8Array): string {
  let binary = "";
  for (const b of bytes) binary += String.fromCharCode(b);
  return btoa(binary);
}

/** Applies `drop` / `set` edits by dotted path (own properties only, no prototype keys). */
function applyEdits(target: Record<string, unknown>, edits: readonly Edit[]): void {
  for (const edit of edits) {
    const keys = edit.path.split(".");
    if (keys.some((k) => k === "" || FORBIDDEN.has(k))) {
      throw new Error(`har builder: unsafe path "${edit.path}"`);
    }
    let node: unknown = target;
    for (const key of keys.slice(0, -1)) {
      if (typeof node !== "object" || node === null || !Object.hasOwn(node, key)) {
        throw new Error(`har builder: no such path "${edit.path}"`);
      }
      node = (node as Record<string, unknown>)[key];
    }
    const last = keys[keys.length - 1] ?? "";
    if (typeof node !== "object" || node === null) {
      throw new Error(`har builder: no such path "${edit.path}"`);
    }
    const parent = node as Record<string, unknown>;
    if (edit.op === "drop") delete parent[last];
    else
      Object.defineProperty(parent, last, {
        value: edit.value,
        enumerable: true,
        writable: true,
        configurable: true,
      });
  }
}

export class EntryBuilder {
  private method = "GET";
  private url = "https://api.example.test/";
  private readonly query_: Pair[] = [];
  private readonly headers: Pair[] = [];
  private postData: { mimeType: string; text: string } | undefined;
  private status_ = 200;
  private statusText = "OK";
  private readonly responseHeaders: Pair[] = [];
  private content: { size: number; mimeType: string; text?: string; encoding?: "base64" } = {
    size: 0,
    mimeType: "x-unknown",
  };
  private timings_: Partial<Timings> = {};
  private readonly edits: Edit[] = [];

  request(method: string, url: string): this {
    this.method = method;
    this.url = url;
    return this;
  }
  get(url: string): this {
    return this.request("GET", url);
  }
  post(url: string): this {
    return this.request("POST", url);
  }
  /** Adds a query parameter to both the URL and `queryString`, as browsers record them. */
  query(name: string, value: string): this {
    this.query_.push({ name, value });
    return this;
  }
  header(name: string, value: string): this {
    this.headers.push({ name, value });
    return this;
  }
  jsonBody(value: Json, mimeType = "application/json"): this {
    return this.textBody(JSON.stringify(value), mimeType);
  }
  textBody(text: string, mimeType: string): this {
    this.postData = { mimeType, text };
    return this;
  }
  status(code: number, text = ""): this {
    this.status_ = code;
    this.statusText = text;
    return this;
  }
  responseHeader(name: string, value: string): this {
    this.responseHeaders.push({ name, value });
    return this;
  }
  responseJson(value: Json, mimeType = "application/json"): this {
    return this.responseText(JSON.stringify(value), mimeType);
  }
  responseText(text: string, mimeType: string): this {
    this.content = { size: utf8.encode(text).length, mimeType, text };
    return this;
  }
  /** Binary bodies are base64 in HAR (`content.encoding`), as browsers export them. */
  responseBinary(bytes: Uint8Array, mimeType: string): this {
    this.content = { size: bytes.length, mimeType, text: base64(bytes), encoding: "base64" };
    return this;
  }
  timings(t: Partial<Timings>): this {
    this.timings_ = { ...this.timings_, ...t };
    return this;
  }
  /** Removes the field at a dotted path inside this entry, e.g. "request.method". */
  drop(path: string): this {
    this.edits.push({ path, op: "drop" });
    return this;
  }
  /** Sets any value (including a wrong type) at a dotted path inside this entry. */
  set(path: string, value: unknown): this {
    this.edits.push({ path, op: "set", value });
    return this;
  }

  /** @internal Used by HarBuilder.build(). */
  toEntry(startedAt: number, random: () => number): Record<string, unknown> {
    const t: Timings = {
      blocked: Math.floor(random() * 5),
      dns: -1,
      connect: -1,
      send: Math.floor(random() * 3),
      wait: 5 + Math.floor(random() * 200),
      receive: Math.floor(random() * 20),
      ssl: -1,
      ...this.timings_,
    };
    const total = [t.blocked, t.dns, t.connect, t.send, t.wait, t.receive].reduce(
      (sum, v) => sum + Math.max(v, 0),
      0,
    );
    const params = new URLSearchParams(this.query_.map((q): [string, string] => [q.name, q.value]));
    const queryText = params.toString();
    const url =
      queryText === "" ? this.url : `${this.url}${this.url.includes("?") ? "&" : "?"}${queryText}`;
    const request: Record<string, unknown> = {
      method: this.method,
      url,
      httpVersion: "HTTP/1.1",
      cookies: [],
      headers: this.headers.map((h) => ({ ...h })),
      queryString: this.query_.map((q) => ({ ...q })),
      headersSize: -1,
      bodySize: this.postData === undefined ? 0 : utf8.encode(this.postData.text).length,
    };
    if (this.postData !== undefined) request["postData"] = { ...this.postData };
    const entry: Record<string, unknown> = {
      startedDateTime: new Date(startedAt).toISOString(),
      time: total,
      request,
      response: {
        status: this.status_,
        statusText: this.statusText,
        httpVersion: "HTTP/1.1",
        cookies: [],
        headers: this.responseHeaders.map((h) => ({ ...h })),
        content: { ...this.content },
        redirectURL: "",
        headersSize: -1,
        bodySize: this.content.size,
      },
      cache: {},
      timings: t,
    };
    applyEdits(entry, this.edits);
    return entry;
  }
}

export class HarBuilder {
  private readonly entries: EntryBuilder[] = [];
  private readonly edits: Edit[] = [];
  private readonly seed: number;

  constructor(options: HarOptions = {}) {
    this.seed = options.seed ?? 1;
  }

  entry(configure: (entry: EntryBuilder) => unknown): this {
    const e = new EntryBuilder();
    configure(e);
    this.entries.push(e);
    return this;
  }
  /** Removes a field at a dotted path from the document root, e.g. "log.entries". */
  drop(path: string): this {
    this.edits.push({ path, op: "drop" });
    return this;
  }
  /** Sets any value at a dotted path from the document root, e.g. "log.version". */
  set(path: string, value: unknown): this {
    this.edits.push({ path, op: "set", value });
    return this;
  }

  build(): Record<string, unknown> {
    const doc: Record<string, unknown> = {
      log: {
        version: "1.2",
        creator: CREATOR,
        entries: [...entryObjects(this.seed, this.entries)],
      },
    };
    applyEdits(doc, this.edits);
    return doc;
  }

  /** Pretty-printed JSON with a final newline: the exact text of a committed fixture. */
  text(): string {
    return `${JSON.stringify(this.build(), null, 2)}\n`;
  }
}

export function har(options: HarOptions = {}): HarBuilder {
  return new HarBuilder(options);
}

const CREATOR = { name: "api-archaeologist-fixture-builder", version: "1" };

/** Entry objects with the seeded clock and timings that build() and streamHar() share. */
function* entryObjects(
  seed: number,
  builders: Iterable<EntryBuilder>,
): Generator<Record<string, unknown>> {
  const random = prng(seed);
  let clock = START;
  for (const e of builders) {
    clock += 100 + Math.floor(random() * 900);
    yield e.toEntry(clock, random);
  }
}

/**
 * Writes a HAR without holding the whole document: the same text as `har().entry(...).text()`
 * for the same seed and entries (at least one), one entry at a time. Used for `large-synthetic`.
 * Document-level `drop`/`set` are not available here.
 */
export function streamHar(
  options: HarOptions,
  builders: Iterable<EntryBuilder>,
  write: (chunk: string) => void,
): number {
  const marker = "\u0000entries\u0000";
  const shell = JSON.stringify(
    { log: { version: "1.2", creator: CREATOR, entries: [marker] } },
    null,
    2,
  );
  const [head, tail] = shell.split(JSON.stringify(marker));
  let count = 0;
  write(head ?? "");
  for (const entry of entryObjects(options.seed ?? 1, builders)) {
    const text = JSON.stringify(entry, null, 2).replace(/\n/g, "\n      ");
    write(count === 0 ? text : `,\n      ${text}`);
    count++;
  }
  write(`${tail ?? ""}\n`);
  return count;
}

/** One entry builder, configured; for callers that stream entries instead of collecting them. */
export function entryBuilder(configure: (entry: EntryBuilder) => unknown): EntryBuilder {
  const e = new EntryBuilder();
  configure(e);
  return e;
}

/** `n` default GET entries numbered from 1, for tests that only need a count. */
export function entries(n: number, host = "https://api.example.test"): HarBuilder {
  const b = har();
  for (let i = 1; i <= n; i++) b.entry((e) => e.get(`${host}/items/${i}`));
  return b;
}
