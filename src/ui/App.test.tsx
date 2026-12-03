import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { group, safeText } from "../../tests/support/viewModels.ts";
import { installWaapi } from "../motion/waapi.fake";
import type { EndpointRow, SessionView } from "../engine/view/types";
import { browserPlatform } from "../platform/browser";
import type { EngineClient, ImportOutcome } from "../worker/client";
import type { Progress } from "../worker/protocol";
import App from "./App";
import { FINISH_MS } from "./import/excavation";

afterEach(() => {
  cleanup();
  listRows = [];
});

/** A client whose imports the test settles by hand, reporting progress as it goes. */
/** Rows the fake worker answers `list` with (empty by default). */
let listRows: readonly EndpointRow[] = [];

function controlledClient() {
  const dispose = vi.fn();
  const calls: { resolve: (o: ImportOutcome) => void; progress: (p: Progress) => void }[] = [];
  const client: EngineClient = {
    importFile: (_file, onProgress) =>
      new Promise((resolve) => calls.push({ resolve, progress: (p) => onProgress?.(p) })),
    list: () => Promise.resolve({ type: "rows", sessionId: 1, requestId: 1, rows: listRows }),
    search: () => Promise.resolve({ type: "no-session" }),
    detail: () => Promise.resolve({ type: "no-session" }),
    schemas: () => Promise.resolve({ type: "no-session" }),
    evidence: () => Promise.resolve({ type: "no-session" }),
    strata: () => Promise.resolve({ type: "no-session" }),
    reveal: () => Promise.resolve({ type: "no-session" }),
    exportFiles: () => Promise.resolve({ type: "no-session" }),
    dispose,
  };
  return { client, calls, dispose };
}

const REVEAL = { holdMs: 600, autoHideSeconds: 10 };
const LIMITS = { fileRefuseBytes: 500_000_000, supportedFileBytes: 100_000_000 };

function setup() {
  const { client, calls, dispose } = controlledClient();
  render(<App client={client} platform={browserPlatform} limits={LIMITS} reveal={REVEAL} />);
  /** A drop anywhere in the window imports (SPEC §6.2), not only on the drop area. */
  const drop = (n = 1) =>
    fireEvent.drop(screen.getByRole("main"), {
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
  return { drop, settle, report, calls, dispose };
}

/** A plain row for list tests: GET /<id> on one origin. */
const rowFor = (id: string): EndpointRow => ({
  id,
  method: safeText("GET"),
  template: safeText(`/${id}/{id}`),
  origin: safeText("https://api.example.test"),
  requestCount: 2,
  statuses: [200],
  normalized: true,
  templateLevel: "Inferred from multiple samples",
  trafficClass: "api",
  hidden: false,
  searchText: [],
  searchTruncated: false,
  dynamicSegments: [],
});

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

/** The status line in the Key strip (banners are status regions too). */
const status = () => document.querySelector(".shell-status")?.textContent;

describe("import screen", () => {
  it("shows the empty screen: what a HAR is, the drop area with its limits, privacy, how to save one", () => {
    setup();
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("API Archaeologist");
    expect(
      screen.getByRole("heading", { name: "Reconstruct an API from captured traffic" }),
    ).toBeDefined();
    const zone = screen.getByRole("region", { name: "Drop area" });
    expect(within(zone).getByRole("heading", { name: "Drop a .har file here" })).toBeDefined();
    expect(zone.textContent).toMatch(/up to 500 MB/);
    expect(zone.textContent).toMatch(/above 100 MB/);
    expect(within(zone).getByRole("button", { name: /Choose file/ })).toBeDefined();
    expect(screen.getByText("The app sends nothing anywhere.")).toBeDefined();
    const howTo = screen.getByRole("region", { name: "Save a HAR from your browser" });
    expect(within(howTo).getAllByRole("listitem")).toHaveLength(3);
    expect(howTo.querySelector("[data-slot='demo']")).not.toBeNull();
    expect(screen.getByLabelText("Open a HAR file")).toBeDefined();
    expect(status()).toBe("No file opened yet.");
  });

  it("marks the drop area while a file is dragged over it, and clears it on leave", () => {
    setup();
    const zone = screen.getByRole("region", { name: "Drop area" });
    fireEvent.dragEnter(zone, { dataTransfer: { types: ["Files"] } });
    expect(zone.hasAttribute("data-over")).toBe(true);
    expect(zone.textContent).toMatch(/Release to open/);
    fireEvent.dragLeave(zone, { dataTransfer: { types: ["Files"] } });
    expect(zone.hasAttribute("data-over")).toBe(false);
  });

  it("opens the file picker from the button and from Ctrl+O, and imports the chosen file", () => {
    const { calls } = setup();
    const input = screen.getByLabelText<HTMLInputElement>("Open a HAR file");
    const click = vi.spyOn(input, "click").mockImplementation(() => undefined);
    const button = screen.getByRole("button", { name: /Choose file/ });
    button.focus();
    expect(document.activeElement).toBe(button);
    fireEvent.click(button);
    fireEvent.keyDown(window, { key: "o", ctrlKey: true });
    expect(click).toHaveBeenCalledTimes(2);
    fireEvent.change(input, { target: { files: [new File(["{}"], "picked.har")] } });
    expect(calls).toHaveLength(1);
    expect(
      within(screen.getByRole("main")).getByRole("heading", { name: "picked.har" }),
    ).toBeDefined();
  });

  it("shows real phases: bytes read, parsing without a total, entries k of n, diagnostics so far", async () => {
    const { drop, report } = setup();
    drop();
    const rows = () =>
      within(screen.getByRole("list", { name: "Import phases" }))
        .getAllByRole("listitem")
        .map((li) => li.textContent);
    await report({ phase: "read", done: 0, total: 2_500_000 });
    expect(status()).toBe("Reading the file…");
    expect(rows()[0]).toMatch(/Reading0 bytes of 2.5 MB0 %/);
    expect(rows()[3]).toMatch(/Grouping.*waiting/);
    const bar = screen.getByRole("progressbar", { name: "Reading" });
    expect(bar.getAttribute("aria-valuemax")).toBe("2500000");
    await report({ phase: "parse", done: 0, total: null });
    expect(status()).toBe("Parsing the JSON…");
    expect(rows()[0]).toMatch(/2.5 MB read.*in \d/);
    expect(rows()[1]).toMatch(/Parsing.*running/);
    expect(screen.queryByRole("progressbar", { name: "Parsing" })).toBeNull();
    await report({ phase: "normalize", done: 1_000, total: 4_000, diagnostics: 9 });
    expect(status()).toBe("Reading entries…");
    expect(rows()[2]).toMatch(/1,000 of 4,000 entries25 %/);
    const so = screen.getByRole("region", { name: "Diagnostics so far" });
    expect(within(so).getByText("9")).toBeDefined();
    await report({ phase: "group", done: 0, total: null });
    expect(status()).toBe("Grouping endpoints…");
    expect(rows()[2]).toMatch(/1,000 of 4,000 entries/);
    expect(rows()[3]).toMatch(/Grouping.*running/);
  });

  it("cancels an import: the worker session ends and the empty screen returns", async () => {
    const { drop, report, dispose } = setup();
    drop();
    await report({ phase: "read", done: 0, total: 10 });
    fireEvent.click(screen.getByRole("button", { name: "Cancel import" }));
    expect(dispose).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole("list", { name: "Import phases" })).toBeNull();
    expect(screen.getByRole("region", { name: "Drop area" })).toBeDefined();
    expect(status()).toBe("Import cancelled; nothing was kept.");
  });

  it("opens the diagnostics from the skipped count in the title bar; Escape closes it (S06i)", async () => {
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
          group({ code: "no-response", severity: "info", field: "response", entryIds: [12] }),
        ],
      }),
    );
    expect(status()).toBe("Opened: 12 entries, 2 kept, 10 skipped.");
    const button = screen.getByRole("button", { name: "10 skipped" });
    button.focus();
    fireEvent.click(button);
    const panel = screen.getByRole("region", { name: "Diagnostics" });
    const rows = within(within(panel).getByRole("table")).getAllByRole("row").slice(1);
    expect(rows.map((r) => r.textContent)).toEqual([
      "SkippedNot an entry object (entry)7№ 0002, № 0003, № 0004, № 0005, № 0006 and 2 more",
      "SkippedRequest URL cannot be parsed (request.url)3№ 0009, № 0010, № 0011",
      "NoteNo response observed (response)1№ 0012",
    ]);
    fireEvent.keyDown(panel, { key: "Escape" });
    expect(screen.queryByRole("region", { name: "Diagnostics" })).toBeNull();
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "10 skipped" }));
  });

  it("shows no diagnostics button when every entry was read cleanly", async () => {
    const { drop, settle } = setup();
    drop();
    await settle(ready({ endpoints: 1 }));
    expect(screen.queryByRole("button", { name: /skipped|diagnostic/ })).toBeNull();
  });

  it("shows the no-endpoints state for a capture with no entries (SPEC §6.6, §9.1)", async () => {
    const { drop, settle } = setup();
    drop();
    await settle(ready({ entries: 0, kept: 0 }));
    expect(screen.getByRole("heading", { name: "No endpoints discovered" })).toBeDefined();
    expect(screen.getByText(/has no entries/)).toBeDefined();
    expect(screen.getByRole("button", { name: "Import another file" })).toBeDefined();
  });

  it("warns above the soft limit with the file's size and the limit", async () => {
    const { drop, settle } = setup();
    drop();
    const detail = { limit: 100_000_000, actual: 123_400_000 };
    await settle(
      ready({
        endpoints: 1,
        diagnostics: [group({ code: "file-above-supported", severity: "warning", detail })],
      }),
    );
    const warning = screen.getByText(
      "This file is 123.4 MB, above the 100 MB this app has been measured to open; it may run out of memory.",
    );
    expect(warning.closest(".banner")?.getAttribute("data-kind")).toBe("warn");
  });

  it("opens the Key popover with Ctrl+L and the full reference from it (S05a, S05b)", async () => {
    setup();
    await act(async () => {
      fireEvent.keyDown(window, { key: "l", ctrlKey: true });
      await Promise.resolve();
    });
    const popover = screen.getByRole("dialog", { name: "Key" });
    fireEvent.click(within(popover).getByRole("button", { name: "Full reference" }));
    await act(async () => {
      await Promise.resolve();
    });
    expect(screen.getByRole("table", { name: "Evidence levels" })).toBeDefined();
    fireEvent.click(screen.getByRole("button", { name: "Back" }));
    expect(screen.queryByRole("table", { name: "Evidence levels" })).toBeNull();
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
    expect(error.textContent).toMatch(/a0\.har was not opened\./);
    expect(screen.getByRole("region", { name: "Drop area" })).toBeDefined();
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
    expect(screen.queryByRole("button", { name: "2 skipped" })).not.toBeNull();

    drop();
    expect(screen.queryByRole("button", { name: "2 skipped" })).toBeNull();
    await settle({
      kind: "invalid",
      error: "probably-truncated",
      diagnostic: { code: "probably-truncated", severity: "fatal" },
    });
    expect(screen.queryByRole("button", { name: "2 skipped" })).toBeNull();

    drop();
    await settle(ready());
    expect(screen.queryByRole("region", { name: "This file could not be opened" })).toBeNull();
    expect(screen.queryByRole("button", { name: /skipped/ })).toBeNull();
    expect(status()).toBe("Opened: 1 entry, 1 kept, 0 skipped.");
  });

  it("asks for one file when several are dropped", () => {
    const { drop } = setup();
    drop(2);
    expect(status()).toBe("Drop one file at a time.");
  });
});

describe("endpoint list (C9.3)", () => {
  // jsdom has no layout: give the list a viewport so the virtualizer draws rows.
  beforeAll(() => {
    Object.defineProperty(HTMLElement.prototype, "clientHeight", {
      configurable: true,
      get(this: HTMLElement) {
        return this.classList.contains("endpoint-list") ? 600 : 0;
      },
    });
  });

  const row = (id: string, requestCount: number): EndpointRow => ({
    id,
    method: safeText("GET"),
    template: safeText(`/${id}`),
    origin: safeText("https://api.example.test"),
    requestCount,
    statuses: [200],
    normalized: false,
    templateLevel: "Observed multiple times",
    trafficClass: "api",
    hidden: false,
    searchText: [],
    searchTruncated: false,
    dynamicSegments: [],
  });

  it("lists the rows after an import, busiest first, and a click selects one", async () => {
    listRows = [row("few", 2), row("many", 9)];
    const { drop, settle } = setup();
    expect(screen.queryByRole("listbox", { name: "Endpoints" })).toBeNull();
    drop();
    await settle(ready({ endpoints: 2 }));
    await act(async () => {
      await Promise.resolve();
    });
    const list = screen.getByRole("listbox", { name: "Endpoints" });
    const options = within(list).getAllByRole("option");
    expect(options.map((o) => o.getAttribute("data-id"))).toEqual(["many", "few"]);
    expect(screen.getByText("2 endpoints")).toBeDefined();
    fireEvent.click(options[1] as HTMLElement);
    expect(within(list).getAllByRole("option")[1]?.getAttribute("aria-selected")).toBe("true");
  });
});

describe("reconstruction trigger (C10.3)", () => {
  it("arrow keys only move the list cursor: nothing is opened, nothing animates", async () => {
    const waapi = installWaapi();
    try {
      listRows = [rowFor("a"), rowFor("b")];
      const { drop, settle } = setup();
      drop();
      await settle(ready({ endpoints: 2 }));
      await act(async () => {
        await Promise.resolve();
      });
      const list = screen.getByRole("listbox", { name: "Endpoints" });
      list.focus();
      fireEvent.keyDown(list, { key: "ArrowDown" });
      fireEvent.keyDown(list, { key: "ArrowDown" });
      fireEvent.keyDown(list, { key: "ArrowUp" });
      expect(within(list).queryAllByRole("option", { selected: true })).toHaveLength(0);
      expect(screen.queryByRole("heading", { name: "Choose an endpoint" })).not.toBeNull();
      expect(waapi.all).toHaveLength(0);
    } finally {
      waapi.restore();
    }
  });
});

describe("export (C9.8)", () => {
  it("opens the export dialog from Ctrl+E only after an import with endpoints; Escape closes it", async () => {
    const { drop, settle } = setup();
    fireEvent.keyDown(window, { key: "e", ctrlKey: true });
    expect(screen.queryByRole("dialog", { name: "Export" })).toBeNull();
    drop();
    await settle(ready({ endpoints: 0 }));
    fireEvent.keyDown(window, { key: "e", ctrlKey: true });
    expect(screen.queryByRole("dialog", { name: "Export" })).toBeNull();
    drop();
    await settle(ready({ endpoints: 2, origins: [safeText("https://a.test:443")] }));
    await act(async () => {
      fireEvent.keyDown(window, { key: "e", ctrlKey: true });
      await Promise.resolve();
    });
    const dialog = screen.getByRole("dialog", { name: "Export" });
    expect(within(dialog).getByRole("checkbox", { name: "https://a.test:443" })).toBeTruthy();
    await act(async () => {
      fireEvent.keyDown(dialog, { key: "Escape" });
      await Promise.resolve();
    });
    expect(screen.queryByRole("dialog", { name: "Export" })).toBeNull();
    expect(document.activeElement?.textContent).toMatch(/^Export/);
  });
});

describe("excavation (C10.2, storyboard 1)", () => {
  beforeAll(() => {
    Object.defineProperty(HTMLElement.prototype, "clientHeight", {
      configurable: true,
      get(this: HTMLElement) {
        return this.classList.contains("endpoint-list") ? 600 : 0;
      },
    });
  });
  afterEach(() => {
    vi.useRealTimers();
    delete document.documentElement.dataset.motion;
  });

  const endpoint = (id: string): EndpointRow => ({
    id,
    method: safeText("GET"),
    template: safeText(`/${id}`),
    origin: safeText("https://api.example.test"),
    requestCount: 1,
    statuses: [200],
    normalized: false,
    templateLevel: "Observed once",
    trafficClass: "api",
    hidden: false,
    searchText: [],
    searchTruncated: false,
    dynamicSegments: [],
  });
  const phase = (i: number) =>
    within(screen.getByRole("list", { name: "Import phases" })).getAllByRole("listitem")[i];
  const cover = () => document.querySelector(".excavation-cover");
  const settling = () =>
    screen.queryByRole("listbox", { name: "Endpoints" })?.hasAttribute("data-settle") ?? false;
  /** The finish runs on timers (MOTION.md: timers, not animations, drive state). */
  const after = (ms: number) =>
    act(async () => {
      vi.advanceTimersByTime(ms);
      await Promise.resolve();
    });
  /** Imports with one phase on screen, then lets the worker answer `ready` and `list`. */
  async function finished() {
    listRows = [endpoint("a"), endpoint("b")];
    const ui = setup();
    ui.drop();
    await ui.report({ phase: "read", done: 0, total: 10 });
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    await ui.settle(ready({ endpoints: 2 }));
    await act(async () => {
      await Promise.resolve();
    });
    return ui;
  }

  it("lifts a layer only when the worker reports its phase done; a stalled worker leaves it covered", async () => {
    const { drop, report } = setup();
    drop();
    await report({ phase: "read", done: 4, total: 10 });
    expect(phase(0)?.getAttribute("data-state")).toBe("running");
    expect(phase(0)?.querySelector(".phase-record")).toBeNull();
    // Nothing arrives for a while: nothing moves on its own.
    await act(() => new Promise<void>((r) => setTimeout(r, 300)));
    expect(phase(0)?.getAttribute("data-state")).toBe("running");
    expect(phase(1)?.getAttribute("data-state")).toBe("waiting");
    await report({ phase: "parse", done: 0, total: null });
    expect(phase(0)?.getAttribute("data-state")).toBe("done");
    // The lifted layer uncovers what the phase found, from the worker's own counts.
    expect(phase(0)?.querySelector(".phase-record")?.textContent).toMatch(/10 bytes read.*in \d/);
    expect(phase(0)?.querySelector(".phase-cover")?.getAttribute("aria-hidden")).toBe("true");
  });

  it("finishes: the last frame lifts off the Explorer while the first rows settle, in under 1.2 s", async () => {
    await finished();
    expect(screen.getByRole("listbox", { name: "Endpoints" })).toBeDefined();
    expect(cover()?.getAttribute("aria-hidden")).toBe("true");
    expect(cover()?.hasAttribute("inert")).toBe(true);
    expect(settling()).toBe(true);
    expect(FINISH_MS).toBeLessThanOrEqual(1200);
    await after(FINISH_MS - 1);
    expect(cover()).not.toBeNull();
    await after(1);
    expect(cover()).toBeNull();
    expect(settling()).toBe(false);
  });

  it.each([
    ["Escape", () => fireEvent.keyDown(window, { key: "Escape" })],
    ["any key", () => fireEvent.keyDown(window, { key: "x" })],
    ["a click", () => fireEvent.pointerDown(window)],
  ])("%s skips to the end state", async (_name, skip) => {
    await finished();
    expect(cover()).not.toBeNull();
    act(() => {
      skip();
    });
    expect(cover()).toBeNull();
    expect(settling()).toBe(false);
  });

  it("a fast import that never drew a phase settles the rows without a cover", async () => {
    listRows = [endpoint("a")];
    const { drop, settle } = setup();
    drop();
    await settle(ready({ endpoints: 1 }));
    await act(async () => {
      await Promise.resolve();
    });
    expect(cover()).toBeNull();
    expect(settling()).toBe(true);
  });

  it("cancelling mid-import leaves no cover and nothing settling", async () => {
    const { drop, report } = setup();
    drop();
    await report({ phase: "normalize", done: 1, total: 4 });
    fireEvent.click(screen.getByRole("button", { name: "Cancel import" }));
    expect(cover()).toBeNull();
    expect(screen.getByRole("region", { name: "Drop area" })).toBeDefined();
  });

  it("a second import interrupts the finish and starts from covered layers", async () => {
    const { drop, report } = await finished();
    expect(cover()).not.toBeNull();
    vi.useRealTimers();
    drop();
    expect(cover()).toBeNull();
    for (let i = 0; i < 4; i++) expect(phase(i)?.getAttribute("data-state")).toBe("waiting");
    await report({ phase: "read", done: 1, total: 10 });
    expect(phase(0)?.getAttribute("data-state")).toBe("running");
  });

  it("reduced motion: rows appear at once and the cover goes in one 120 ms crossfade", async () => {
    document.documentElement.dataset.motion = "reduce";
    await finished();
    expect(settling()).toBe(false);
    expect(cover()).not.toBeNull();
    await after(119);
    expect(cover()).not.toBeNull();
    await after(1);
    expect(cover()).toBeNull();
  });
});
