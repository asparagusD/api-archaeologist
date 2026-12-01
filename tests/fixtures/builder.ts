// Typed builder for synthetic HAR 1.2 captures (TEST_STRATEGY fixture catalogue). Deterministic:
// the same specs always give the same JSON text. C2.5 extends it with bodies, headers and seeds.

export interface EntrySpec {
  method?: string;
  url?: string;
  status?: number;
}

export interface HarDocument {
  log: {
    version: "1.2";
    creator: { name: string; version: string };
    entries: object[];
  };
}

const START = Date.UTC(2026, 0, 1);

function entry(spec: EntrySpec, index: number): object {
  return {
    startedDateTime: new Date(START + index * 1000).toISOString(),
    time: 1,
    request: {
      method: spec.method ?? "GET",
      url: spec.url ?? `https://api.example.test/items/${index + 1}`,
      httpVersion: "HTTP/1.1",
      cookies: [],
      headers: [],
      queryString: [],
      headersSize: -1,
      bodySize: 0,
    },
    response: {
      status: spec.status ?? 200,
      statusText: "",
      httpVersion: "HTTP/1.1",
      cookies: [],
      headers: [],
      content: { size: 0, mimeType: "application/json" },
      redirectURL: "",
      headersSize: -1,
      bodySize: 0,
    },
    cache: {},
    timings: { send: 0, wait: 1, receive: 0 },
  };
}

export function buildHar(specs: readonly EntrySpec[]): HarDocument {
  return {
    log: {
      version: "1.2",
      creator: { name: "api-archaeologist-fixture-builder", version: "1" },
      entries: specs.map(entry),
    },
  };
}

export function harText(specs: readonly EntrySpec[]): string {
  return JSON.stringify(buildHar(specs), null, 2);
}

/** `n` default entries, numbered from 1. */
export function entries(n: number): EntrySpec[] {
  return Array.from({ length: n }, () => ({}));
}
