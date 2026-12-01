// Registry of committed fixtures: name → builder. `npm run fixtures` writes `<name>.har` next to
// this file; tests/fixtures/fixtures.test.ts fails if a committed file drifts from its builder.
import { minimal } from "./minimal.ts";
import { specExamples } from "./spec-examples.ts";

export const FIXTURES: Readonly<Record<string, () => string>> = {
  minimal,
  "spec-examples": specExamples,
};
