// Canary leak suite for exports (TEST_STRATEGY "Canary leak", T6, SPEC §9.4, gate G5): every file
// of every export bundle of the secrets-everywhere fixture, and its report, carries no canary,
// for every combination of options, real example values switched on included. A positive
// control proves the scan catches a leak in an export-sized text.
import { describe, expect, it } from "vitest";
import { analyze } from "../../src/engine/analyze.ts";
import { exportBundle } from "../../src/engine/export/bundle.ts";
import { secretsEverywhereFixture } from "../fixtures/secrets-everywhere.ts";
import { scanOutputs } from "../helpers/canary.ts";

const fixture = secretsEverywhereFixture();
const opened = analyze(fixture.text, fixture.text.length);
if (!opened.ok) throw new Error("secrets-everywhere must open");
const input = { ...opened, sourceName: "secrets-everywhere.har" };

const COMBINATIONS = [false, true].flatMap((includeObservedValues) =>
  [false, true].map((includeHidden) => ({ includeObservedValues, includeHidden })),
);

describe("canary harness on export bundles", () => {
  it.each(COMBINATIONS)("no file or report carries a canary (%o)", (flags) => {
    const bundle = exportBundle(input, {
      formats: ["openapi-json", "openapi-yaml", "markdown"],
      ...flags,
    });
    expect(bundle.files.length).toBeGreaterThanOrEqual(3);
    const outputs = [
      ...bundle.files.map((f) => ({ label: f.name, text: f.text })),
      { label: "report", text: JSON.stringify(bundle.report) },
    ];
    expect(scanOutputs(outputs, fixture).leaks).toEqual([]);
  });

  it("shows the observed controls when real example values are on (over-redaction check)", () => {
    const bundle = exportBundle(input, {
      formats: ["markdown"],
      includeObservedValues: true,
      includeHidden: true,
    });
    const outputs = bundle.files.map((f) => ({ label: f.name, text: f.text }));
    const { missingControls } = scanOutputs(outputs, fixture);
    // Exactly the controls in places no export shows: a URL fragment, request cookie names,
    // and the Location and Set-Cookie response headers (exports describe requests, statuses
    // and bodies). Every other control value is shown, so redaction did not over-reach.
    expect(missingControls).toEqual([
      "CTRL-state",
      "ctrlcookielist",
      "CTRL-location",
      "CTRL-setcookie-path",
    ]);
  });

  it("catches a leak in an export-sized text (positive control)", () => {
    const canary = fixture.canaries[0];
    if (canary === undefined) throw new Error("fixture has canaries");
    const leaky = [{ label: "leaky.md", text: `# x\n\n${"y".repeat(10_000)}${canary.value}` }];
    expect(scanOutputs(leaky, fixture).leaks).toEqual([{ canary: canary.id, output: "leaky.md" }]);
  });
});
