// The committed .har fixtures are generated, never hand-edited (TEST_STRATEGY): each must equal
// its builder module's output. `npm run fixtures` rewrites them.
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { FIXTURES } from "./index.ts";
import { SPEC_EXAMPLES, specExamples } from "./spec-examples.ts";

const read = (name: string) =>
  readFileSync(fileURLToPath(new URL(`./${name}.har`, import.meta.url)), "utf8");

type Entry = { request: { method: string; url: string } };
const entriesOf = (text: string) => (JSON.parse(text) as { log: { entries: Entry[] } }).log.entries;

describe("committed fixtures", () => {
  for (const [name, build] of Object.entries(FIXTURES)) {
    it(`${name}.har equals its builder output`, () => {
      expect(read(name)).toBe(build());
    });
  }
});

describe("spec-examples", () => {
  const list = entriesOf(specExamples());

  it("contains every SPEC §4 example request", () => {
    const seen = list.map((e) => `${e.request.method} ${e.request.url}`);
    for (const example of SPEC_EXAMPLES) {
      for (const request of example.requests) expect(seen, example.id).toContain(request);
    }
  });

  it("tags every entry with the example it serves", () => {
    const tagged = SPEC_EXAMPLES.flatMap((x) => x.requests);
    expect(tagged.sort()).toEqual(list.map((e) => `${e.request.method} ${e.request.url}`).sort());
  });
});
