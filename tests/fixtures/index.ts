// Registry of committed fixtures: name → builder. `npm run fixtures` writes `<name>.har` next to
// this file; tests/fixtures/fixtures.test.ts fails if a committed file drifts from its builder.
import { hostile } from "./hostile.ts";
import { malformedEntries } from "./malformed-entries.ts";
import { messy } from "./messy.ts";
import { minimal } from "./minimal.ts";
import { secretsEverywhere } from "./secrets-everywhere.ts";
import { specExamples } from "./spec-examples.ts";

export const FIXTURES: Readonly<Record<string, () => string>> = {
  minimal,
  messy,
  "malformed-entries": malformedEntries,
  "spec-examples": specExamples,
  hostile,
  "secrets-everywhere": secretsEverywhere,
};
