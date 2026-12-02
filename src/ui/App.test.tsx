import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { group, safeText } from "../../tests/support/viewModels.ts";
import type { SessionView } from "../engine/view/types";
import { browserPlatform } from "../platform/browser";
import type { EngineClient, ImportOutcome } from "../worker/client";
import type { Progress } from "../worker/protocol";
import App from "./App";

afterEach(cleanup);

/** A client whose imports the test settles by hand, reporting progress as it goes. */
function controlledClient() {
  const calls: { resolve: (o: ImportOutcome) => void; progress: (p: Progress) => void }[] = [];
  const client: EngineClient = {
    importFile: (_file, onProgress) =>
      new Promise((resolve) => calls.push({ resolve, progress: (p) => onProgress?.(p) })),
    list: () => Promise.resolve({ type: "no-session" }),
    detail: () => Promise.resolve({ type: "no-session" }),
    schemas: () => Promise.resolve({ type: "no-session" }),
    evidence: () => Promise.resolve({ type: "no-session" }),
    reveal: () => Promise.resolve({ type: "no-session" }),
    exportFiles: () => Promise.resolve({ type: "no-session" }),
    dispose: () => undefined,
  };
  return { client, calls };
}

function setup() {
  const { client, calls } = controlledClient();
  render(<App client={client} platform={browserPlatform} />);
  const drop = (n = 1) =>
    fireEvent.drop(screen.getByRole("region", { name: "Drop area" }), {
      dataTransfer: { files: Array.from({ length: n }, (_, i) => new File(["{}"], `a${i}.har`)) },
    });
  const settle = async (outcome: ImportOutcome) => {
    await act(async () => {
      calls.at(-1)?.resolve(outcome);
      await Promise.resolve();
    });
  };
  /** Progress reaches the screen once per animation frame (ADR-0008), so wait one frame. */
  const report = (p: Progress) =>
    act(async () => {
      calls.at(-1)?.progress(p);
      await new Promise<void>((r) => requestAnimationFrame(() => r()));
    });
  return { drop, settle, report };
}

const ready = (summary: Partial<SessionView> = {}): ImportOutcome => ({
  kind: "ready",
  summary: {
    entries: 1,
    kept: 1,
    skipped: 0,
    diagnostics: [],
    endpoints: 0,
    hidden: 0,
    origins: [],
    ...summary,
  },
});

const status = () => screen.getByRole("status").textContent;

describe("import screen", () => {
  it("offers a labelled file input and a drop area", () => {
    setup();
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("API Archaeologist");
    expect(screen.getByLabelText("Open a HAR file")).toBeDefined();
    expect(status()).toBe("No file opened yet.");
  });

  it("shows real phases: bytes read, parsing without a total, entries normalized k of n", async () => {
    const { drop, report } = setup();
    drop();
    await report({ phase: "read", done: 0, total: 2_500_000 });
    expect(status()).toBe("Reading the file…");
    const bar = () => screen.getByRole("progressbar");
    expect([bar().getAttribute("value"), bar().getAttribute("max")]).toEqual(["0", "2500000"]);
    await report({ phase: "parse", done: 0, total: null });
    expect(status()).toBe("Parsing the JSON…");
    expect(bar().hasAttribute("value")).toBe(false);
    await report({ phase: "normalize", done: 1_000, total: 4_000 });
    expect(status()).toBe("Reading entries…");
    expect(screen.getByText("1,000 of 4,000 entries")).toBeDefined();
  });

  it("shows the summary: counts, then diagnostics by severity with find numbers", async () => {
    const { drop, settle } = setup();
    drop();
    await settle(
      ready({
        entries: 12,
        kept: 2,
        skipped: 10,
        diagnostics: [
          group({
            code: "entry-not-object",
            severity: "skipped",
            field: "entry",
            count: 7,
            entryIds: [2, 3, 4, 5, 6],
          }),
          group({
            code: "unparseable-url",
            severity: "skipped",
            field: "request.url",
            count: 3,
            entryIds: [9, 10, 11],
          }),
          group({
            code: "field-wrong-type",
            severity: "warning",
            field: "request.headers",
            entryIds: [1],
          }),
          group({ code: "no-response", severity: "info", field: "response", entryIds: [12] }),
        ],
      }),
    );
    expect(status()).toBe("Opened: 12 entries, 2 kept, 10 skipped.");
    const summary = screen.getByRole("region", { name: "Summary" });
    expect(within(summary).getByText("Entries in the file").nextSibling?.textContent).toBe("12");
    const skipped = within(summary).getByRole("list", { name: "Skipped entries" });
    expect(
      within(skipped)
        .getAllByRole("listitem")
        .map((li) => li.textContent),
    ).toEqual([
      "Not an entry object (entry): 7 entries, find numbers 2, 3, 4, 5, 6 and 2 more",
      "Request URL cannot be parsed (request.url): 3 entries, find numbers 9, 10, 11",
    ]);
    expect(within(summary).getByRole("list", { name: "Warnings" }).textContent).toBe(
      "Field of the wrong type, ignored (request.headers): 1 entry, find number 1",
    );
    expect(within(summary).getByRole("list", { name: "Notes" }).textContent).toBe(
      "No response observed (response): 1 entry, find number 12",
    );
  });

  it("says when every entry was read without a diagnostic", async () => {
    const { drop, settle } = setup();
    drop();
    await settle(ready());
    expect(screen.getByText("Every entry was read without a diagnostic.")).toBeDefined();
  });

  it("shows the no-endpoints state for a capture with no entries", async () => {
    const { drop, settle } = setup();
    drop();
    await settle(ready({ entries: 0, kept: 0 }));
    expect(screen.getByText(/No endpoints discovered: this HAR file has no entries/)).toBeDefined();
  });

  it("warns above the soft limit with the file's size and the limit", async () => {
    const { drop, settle } = setup();
    drop();
    const detail = { limit: 100_000_000, actual: 123_400_000 };
    await settle(
      ready({
        diagnostics: [group({ code: "file-above-supported", severity: "warning", detail })],
      }),
    );
    expect(screen.getByRole("note").textContent).toBe(
      "This file is 123.4 MB, above the 100 MB this app has been measured to open; it may run out of memory.",
    );
  });

  it.each<[string, ImportOutcome, RegExp]>([
    [
      "not-json",
      {
        kind: "invalid",
        error: "not-json",
        diagnostic: { code: "not-json", severity: "fatal", detail: { line: 3, column: 19 } },
      },
      /not valid JSON: the first error is at line 3, column 19/,
    ],
    [
      "probably-truncated",
      {
        kind: "invalid",
        error: "probably-truncated",
        diagnostic: { code: "probably-truncated", severity: "fatal" },
      },
      /ends before its JSON is complete/,
    ],
    [
      "not-a-har, no log",
      {
        kind: "invalid",
        error: "not-a-har",
        diagnostic: { code: "missing-log", severity: "fatal", field: "log" },
      },
      /not a HAR file: it has no log object/,
    ],
    [
      "not-a-har, no entries",
      {
        kind: "invalid",
        error: "not-a-har",
        diagnostic: { code: "missing-entries", severity: "fatal", field: "log.entries" },
      },
      /not a HAR file: its log has no entries list/,
    ],
    [
      "too-large",
      {
        kind: "invalid",
        error: "too-large",
        diagnostic: {
          code: "file-too-large",
          severity: "fatal",
          detail: { limit: 500_000_000, actual: 612_300_000 },
        },
      },
      /This file is 612.3 MB, larger than the 500 MB limit/,
    ],
    [
      "too-large in memory",
      {
        kind: "invalid",
        error: "too-large",
        diagnostic: { code: "out-of-memory", severity: "fatal" },
      },
      /too large to parse in the memory available/,
    ],
    [
      "too-deep",
      {
        kind: "invalid",
        error: "too-deep",
        diagnostic: { code: "har-too-deep", severity: "fatal", detail: { limit: 64 } },
      },
      /nests more than 64 levels deep/,
    ],
    ["read failure", { kind: "failed", code: "file-read-failed" }, /could not be read/],
    ["worker failure", { kind: "failed", code: "worker-error" }, /stopped unexpectedly/],
  ])("renders the %s message with what to do", async (_name, outcome, message) => {
    const { drop, settle } = setup();
    drop();
    await settle(outcome);
    expect(status()).toBe("This file could not be opened.");
    const error = screen.getByRole("region", { name: "This file could not be opened" });
    expect(error.textContent).toMatch(message);
    expect(error.textContent).toMatch(/Re-export|Export a smaller|Try opening|Check that the file/);
  });

  it("replaces everything on a second import", async () => {
    const { drop, settle } = setup();
    drop();
    await settle(
      ready({
        entries: 3,
        kept: 1,
        skipped: 2,
        diagnostics: [
          group({
            code: "missing-url",
            severity: "skipped",
            field: "request.url",
            count: 2,
            entryIds: [2, 3],
          }),
        ],
      }),
    );
    expect(screen.queryByRole("list", { name: "Skipped entries" })).not.toBeNull();

    drop();
    expect(screen.queryByRole("region", { name: "Summary" })).toBeNull();
    await settle({
      kind: "invalid",
      error: "probably-truncated",
      diagnostic: { code: "probably-truncated", severity: "fatal" },
    });
    expect(screen.queryByRole("region", { name: "Summary" })).toBeNull();

    drop();
    await settle(ready());
    expect(screen.queryByRole("region", { name: "This file could not be opened" })).toBeNull();
    expect(screen.queryByRole("list", { name: "Skipped entries" })).toBeNull();
    expect(status()).toBe("Opened: 1 entry, 1 kept, 0 skipped.");
  });

  it("asks for one file when several are dropped", () => {
    const { drop } = setup();
    drop(2);
    expect(status()).toBe("Drop one file at a time.");
  });
});

describe("export (C7.4)", () => {
  it("offers the export screen after an import with endpoints, and not before", async () => {
    const { drop, settle } = setup();
    expect(screen.queryByRole("heading", { name: "Export" })).toBeNull();
    drop();
    await settle(ready({ endpoints: 0 }));
    expect(screen.queryByRole("heading", { name: "Export" })).toBeNull();
    drop();
    await settle(ready({ endpoints: 2, origins: [safeText("https://a.test:443")] }));
    expect(screen.getByRole("heading", { name: "Export" })).toBeTruthy();
    expect(screen.getByRole("checkbox", { name: "https://a.test:443" })).toBeTruthy();
  });
});
