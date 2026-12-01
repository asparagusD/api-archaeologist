import { describe, expect, it } from "vitest";
import {
  entryBuilder,
  har,
  streamHar,
  type EntryBuilder,
} from "../../tools/fixtures/harBuilder.ts";
import { largeSyntheticEntries, untilBytes } from "../../tools/fixtures/largeSynthetic.ts";

function take<T>(items: Iterable<T>, n: number): T[] {
  const out: T[] = [];
  for (const item of items) {
    if (out.length >= n) break;
    out.push(item);
  }
  return out;
}

function streamed(seed: number, builders: Iterable<EntryBuilder>) {
  let text = "";
  const count = streamHar({ seed }, builders, (chunk) => (text += chunk));
  return { text, count };
}

type Entry = {
  request: { method: string };
  response: { content: { mimeType: string; encoding?: string } };
};
const parsedEntries = (text: string) =>
  (JSON.parse(text) as { log: { entries: Entry[] } }).log.entries;

describe("streamHar", () => {
  it("writes exactly the text that build() + text() would", () => {
    const configs = [
      (e: EntryBuilder) => e.get("https://a.test/1").responseJson({ a: [1, { b: null }] }),
      (e: EntryBuilder) => e.post("https://a.test/2").jsonBody({ x: "y" }).status(201),
      (e: EntryBuilder) =>
        e.get("https://a.test/3").responseBinary(new Uint8Array([1, 2]), "image/png"),
    ];
    const expected = configs.reduce((b, c) => b.entry(c), har({ seed: 9 })).text();
    expect(streamed(9, configs.map(entryBuilder))).toEqual({ text: expected, count: 3 });
  });
});

describe("large-synthetic", () => {
  it("is deterministic per seed", () => {
    const a = streamed(1, take(largeSyntheticEntries(1), 40)).text;
    expect(streamed(1, take(largeSyntheticEntries(1), 40)).text).toBe(a);
    expect(streamed(2, take(largeSyntheticEntries(2), 40)).text).not.toBe(a);
  });

  it("mixes JSON reads, posts, scripts, HTML and binary images", () => {
    const list = parsedEntries(streamed(1, take(largeSyntheticEntries(1), 300)).text);
    const kinds = new Set(
      list.map((e) =>
        e.response.content.encoding === "base64"
          ? "binary"
          : `${e.request.method} ${e.response.content.mimeType.split(";")[0] ?? ""}`,
      ),
    );
    for (const k of [
      "GET application/json",
      "POST application/json",
      "GET text/javascript",
      "GET text/html",
      "binary",
    ]) {
      expect(kinds, k).toContain(k);
    }
  });

  it("contains non-ASCII text, as real captures do", () => {
    const text = streamed(1, take(largeSyntheticEntries(1), 40)).text;
    expect([...text].some((c) => c.charCodeAt(0) > 0x7f)).toBe(true);
  });

  it("stops at the first entry that reaches the target size, and stays valid JSON", () => {
    let bytes = 0;
    let text = "";
    const count = streamHar(
      { seed: 3 },
      untilBytes(largeSyntheticEntries(3), 200_000, () => bytes),
      (c) => {
        bytes += c.length;
        text += c;
      },
    );
    expect(bytes).toBeGreaterThanOrEqual(200_000);
    expect(bytes).toBeLessThan(200_000 + 300_000);
    expect(parsedEntries(text)).toHaveLength(count);
  });
});
