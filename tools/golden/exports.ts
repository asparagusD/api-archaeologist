// The golden export bundles (TEST_STRATEGY "Golden", C7.5): for each golden fixture, the export
// bundle with default options (every origin, all three formats, no observed values, no hidden
// classes), as the app and `npm run analyze -- --out` produce it. The golden test compares these
// with tests/golden/out/<fixture>/ byte for byte; `npm run golden:update` rewrites that folder.
import { fileURLToPath } from "node:url";
import { analyze } from "../../src/engine/analyze.ts";
import { exportBundle } from "../../src/engine/export/bundle.ts";
import { FIXTURES } from "../../tests/fixtures/index.ts";

export const GOLDEN_FIXTURES = ["minimal", "spec-examples", "two-origins", "mixed-types"] as const;

export const GOLDEN_DIR = fileURLToPath(new URL("../../tests/golden/out/", import.meta.url));

export const DEFAULT_FORMATS = ["openapi-json", "openapi-yaml", "markdown"] as const;

export interface GoldenFile {
  readonly name: string;
  readonly text: string;
}

/** The default bundle's files for one fixture's text, named as the export names them. */
export function bundleFiles(text: string, sourceName: string): GoldenFile[] {
  const r = analyze(text, Buffer.byteLength(text));
  if (!r.ok) throw new Error(`${sourceName} did not open as a HAR`);
  return exportBundle({ ...r, sourceName }, { formats: DEFAULT_FORMATS }).files.map((f) => ({
    name: f.name,
    text: f.text,
  }));
}

export function goldenBundle(fixture: (typeof GOLDEN_FIXTURES)[number]): GoldenFile[] {
  const build = FIXTURES[fixture];
  if (build === undefined) throw new Error(`unknown fixture ${fixture}`);
  return bundleFiles(build(), `${fixture}.har`);
}
