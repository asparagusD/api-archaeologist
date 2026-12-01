// Fixture "large-synthetic" (TEST_STRATEGY): a seeded, realistic mix of traffic generated at a
// requested size for benchmarks; never committed. Shapes: JSON API reads with ids and query
// parameters, JSON posts, scripts, HTML pages and base64 images, with browser-like headers.
// Deterministic: the same seed gives the same entries in the same order.
import { entryBuilder, prng, type EntryBuilder } from "./harBuilder.ts";

type Json = null | boolean | number | string | Json[] | { [key: string]: Json };

const ORIGINS = [
  "https://api.example.test",
  "https://shop.example.test",
  "https://cdn.example.test",
];
/** ASCII words for URL paths, tags and emails (browsers record URLs percent-encoded). */
const WORDS = ["alpha", "bravo", "charlie", "delta", "echo", "foxtrot", "golf", "hotel", "india"];
/**
 * Free text (names, notes, HTML, search terms) also uses non-ASCII words, as real captures do.
 * One non-ASCII character makes V8 hold the whole file text at two bytes per character, so
 * leaving them out would understate the parse memory.
 */
const TEXT_WORDS = [...WORDS, "zoë", "café", "東京", "Ωmega"];

function picker(random: () => number) {
  const int = (lo: number, hi: number) => lo + Math.floor(random() * (hi - lo + 1));
  const pick = <T>(items: readonly T[]): T => items[int(0, items.length - 1)] as T;
  const words = (n: number) => Array.from({ length: n }, () => pick(TEXT_WORDS)).join(" ");
  return { int, pick, words };
}

function record(p: ReturnType<typeof picker>, id: number): Json {
  return {
    id,
    name: p.words(2),
    active: p.int(0, 1) === 1,
    score: p.int(0, 10_000) / 100,
    tags: Array.from({ length: p.int(0, 4) }, () => p.pick(WORDS)),
    owner: { id: p.int(1, 9999), email: `${p.pick(WORDS)}@example.test` },
    note: p.int(0, 3) === 0 ? null : p.words(p.int(3, 20)),
  };
}

function browserHeaders(e: EntryBuilder, p: ReturnType<typeof picker>): EntryBuilder {
  return e
    .header("Accept", "application/json, text/plain, */*")
    .header("Accept-Language", "en-GB,en;q=0.9")
    .header("User-Agent", "Mozilla/5.0 (Windows NT 10.0; Win64; x64) Synthetic/1.0")
    .header("X-Request-Id", `req-${p.int(100000, 999999)}`);
}

/** Endless stream of entry builders; take as many as the target size needs. */
export function* largeSyntheticEntries(seed: number): Generator<EntryBuilder> {
  const p = picker(prng(seed ^ 0x5eed));
  for (let i = 1; ; i++) {
    const kind = p.int(1, 20);
    const origin = p.pick(ORIGINS);
    if (kind <= 13) {
      const rows = p.int(1, 40);
      yield entryBuilder((e) =>
        browserHeaders(e.get(`${origin}/v1/${p.pick(WORDS)}s/${p.int(1, 99999)}`), p)
          .query("page", String(p.int(1, 50)))
          .query("q", p.words(1))
          .status(200, "OK")
          .responseHeader("Content-Type", "application/json; charset=utf-8")
          .responseHeader("Cache-Control", "no-store")
          .responseJson({
            items: Array.from({ length: rows }, (_, k) => record(p, i * 100 + k)),
            page: 1,
          }),
      );
    } else if (kind <= 15) {
      yield entryBuilder((e) =>
        browserHeaders(e.post(`${origin}/v1/orders`), p)
          .header("Content-Type", "application/json")
          .jsonBody(record(p, i))
          .status(p.pick([201, 400, 409]), "")
          .responseHeader("Content-Type", "application/json")
          .responseJson({ id: i, status: p.pick(["created", "rejected"]) }),
      );
    } else if (kind <= 17) {
      const body = Array.from(
        { length: p.int(50, 600) },
        () => `var ${p.pick(WORDS)}=${p.int(0, 9)};`,
      );
      yield entryBuilder((e) =>
        e
          .get(`${origin}/static/app.${p.int(1000, 9999)}.js`)
          .status(200, "OK")
          .responseHeader("Content-Type", "text/javascript")
          .responseText(body.join("\n"), "text/javascript"),
      );
    } else if (kind <= 19) {
      const html = `<!doctype html><html><body>${Array.from({ length: p.int(10, 200) }, () => `<p>${p.words(8)}</p>`).join("")}</body></html>`;
      yield entryBuilder((e) =>
        e
          .get(`${origin}/${p.pick(WORDS)}`)
          .status(200, "OK")
          .responseText(html, "text/html"),
      );
    } else {
      const bytes = new Uint8Array(p.int(500, 30_000)).map(() => p.int(0, 255));
      yield entryBuilder((e) =>
        e
          .get(`${origin}/img/${p.int(1, 999)}.png`)
          .status(200, "OK")
          .responseBinary(bytes, "image/png"),
      );
    }
  }
}

/** The first entries of the stream whose text reaches at least `targetBytes`. */
export function* untilBytes(
  entries: Iterable<EntryBuilder>,
  targetBytes: number,
  written: () => number,
): Generator<EntryBuilder> {
  for (const e of entries) {
    if (written() >= targetBytes) return;
    yield e;
  }
}
