// Synthetic captures for `npm run bench` (C11.2), written to .cache/fixtures/ (git-ignored),
// seeded and deterministic. Paths use letters only, so no two of them can be merged into one
// template (N1–N4 need digits, hex or ids): N paths give exactly N endpoints.
import { closeSync, existsSync, mkdirSync, openSync, writeSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { entryBuilder, streamHar, type EntryBuilder } from "../fixtures/harBuilder.ts";
import { largeSyntheticEntries } from "../fixtures/largeSynthetic.ts";

const DIR = fileURLToPath(new URL("../../.cache/fixtures/", import.meta.url));
const ORIGINS = ["a", "b", "c", "d", "e"].map((o) => `https://${o}.bench.example.test`);
const METHODS = ["GET", "POST", "PUT", "DELETE"] as const;

/** A letters-only word for a number: 0 -> "aa", 1 -> "ab", … (base 26, at least two letters). */
export function word(n: number): string {
  let s = "";
  let v = n;
  do {
    s = String.fromCharCode(97 + (v % 26)) + s;
    v = Math.floor(v / 26);
  } while (v > 0);
  return s.padStart(2, "a");
}

function body(i: number) {
  return { id: i, name: `item ${word(i)}`, active: i % 2 === 0, tags: [word(i % 7)] };
}

/** `n` endpoints over five origins and four methods, `per` requests each, JSON 200 bodies. */
function* endpoints(n: number, per: number): Generator<EntryBuilder> {
  for (let i = 0; i < n; i++) {
    const origin = ORIGINS[i % ORIGINS.length] as string;
    const method = METHODS[Math.floor(i / ORIGINS.length) % METHODS.length] as string;
    const url = `${origin}/api/${word(i)}/list`;
    for (let k = 0; k < per; k++) {
      yield entryBuilder((e) => {
        if (method === "POST") e.post(url);
        else e.get(url).set("request.method", method);
        e.status(200, "OK").responseJson(body(i * per + k));
      });
    }
  }
}

/** One endpoint, GET /api/items/{id}, observed `n` times with distinct ids and bodies. */
function* oneEndpoint(n: number): Generator<EntryBuilder> {
  for (let i = 1; i <= n; i++) {
    yield entryBuilder((e) =>
      e
        .get(`https://items.bench.example.test/api/items/${String(i)}`)
        .status(200, "OK")
        .responseJson(body(i)),
    );
  }
}

/** `n` large-synthetic entries with entry number `broken` (1-based) missing its URL. */
function* oneMalformed(n: number, broken: number): Generator<EntryBuilder> {
  let i = 0;
  for (const e of largeSyntheticEntries(7)) {
    if (++i > n) return;
    yield i === broken ? e.drop("request.url") : e;
  }
}

function write(name: string, builders: Iterable<EntryBuilder>): string {
  mkdirSync(DIR, { recursive: true });
  const path = `${DIR}${name}.har`;
  if (existsSync(path)) return path;
  const fd = openSync(path, "w");
  try {
    streamHar({ seed: 11 }, builders, (chunk) => {
      writeSync(fd, chunk);
    });
  } finally {
    closeSync(fd);
  }
  return path;
}

/** The bench captures, generated on first use. */
export function benchFixtures() {
  return {
    endpoints2000: write("bench-2000-endpoints", endpoints(2_000, 2)),
    endpoints5000: write("bench-5000-endpoints", endpoints(5_000, 2)),
    export500: write("bench-500-endpoints", endpoints(500, 2)),
    samples500: write("bench-500-samples", oneEndpoint(500)),
    malformed: write("bench-3000-one-malformed", oneMalformed(3_000, 1_500)),
  };
}
