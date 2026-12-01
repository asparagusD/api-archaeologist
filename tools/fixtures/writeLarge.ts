// `npm run fixtures:large -- <MB> [seed]`: streams a large-synthetic HAR of at least <MB> MB
// (decimal, 1 MB = 1,000,000 bytes) to .cache/fixtures/large-synthetic-<MB>mb-s<seed>.har.
// Generated files are ignored by git (*.har outside tests/fixtures, and .cache/).
import { closeSync, mkdirSync, openSync, writeSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { streamHar } from "./harBuilder.ts";
import { largeSyntheticEntries, untilBytes } from "./largeSynthetic.ts";

const [mbArg, seedArg] = process.argv.slice(2);
const mb = Number(mbArg);
const seed = seedArg === undefined ? 1 : Number(seedArg);
if (!Number.isFinite(mb) || mb <= 0 || !Number.isSafeInteger(seed)) {
  process.stderr.write("usage: npm run fixtures:large -- <MB> [seed]\n");
  process.exit(2);
}

const dir = fileURLToPath(new URL("../../.cache/fixtures/", import.meta.url));
mkdirSync(dir, { recursive: true });
const path = `${dir}large-synthetic-${mb}mb-s${seed}.har`;
const fd = openSync(path, "w");
let bytes = 0;
const count = streamHar(
  { seed },
  untilBytes(largeSyntheticEntries(seed), mb * 1_000_000, () => bytes),
  (chunk) => {
    bytes += writeSync(fd, chunk);
  },
);
closeSync(fd);
process.stdout.write(`${path}\n${count} entries, ${bytes} bytes\n`);
