import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { useRef, useState } from "react";
import { afterEach, describe, expect, it } from "vitest";
import { safeText } from "../../../tests/support/viewModels.ts";
import type { EndpointRow, SafeText } from "../../engine/view/types";
import type { FileOutcome, PlatformPort, TextFile } from "../../platform/port";
import type { EngineClient, ViewReply } from "../../worker/client";
import type { WorkerRequest } from "../../worker/protocol";
import { ExportDialog } from "./ExportDialog";

afterEach(cleanup);

type Options = Extract<WorkerRequest, { type: "export" }>["options"];
const A = safeText("https://a.test:443");
const B = safeText("http://b.test:8080");

const row = (id: string, template: string): EndpointRow => ({
  id,
  method: safeText("GET"),
  template: safeText(template),
  origin: A,
  requestCount: 140,
  statuses: [200],
  normalized: true,
  templateLevel: "Inferred from multiple samples",
  trafficClass: "api",
  hidden: false,
  searchText: [],
  searchTruncated: false,
  dynamicSegments: [],
});

const EXT: Readonly<Record<Options["formats"][number], string>> = {
  "openapi-json": "openapi.json",
  "openapi-yaml": "openapi.yaml",
  markdown: "md",
};

function bundleFor(options: Options): ViewReply {
  const origins = options.origins ?? [A, B];
  const files = origins.flatMap((o) =>
    options.formats.map((f) => ({
      name: `${o.includes("a.test") ? "a.test" : "http-b.test-8080"}.${EXT[f]}`,
      mediaType: f === "markdown" ? "text/markdown" : `application/${f.slice(8)}`,
      format: f,
      origin: o,
      text: `${o} ${f} values=${String(options.includeObservedValues ?? false)}`,
    })),
  );
  return {
    type: "exported",
    sessionId: 1,
    requestId: 1,
    bundle: {
      files,
      report: {
        endpoints: options.includeHidden ? 5 : 3,
        origins: origins.map((origin) => ({ origin, endpoints: 3, omitted: [] })),
        redacted: [
          { location: "request.header", rule: "name:authorization", count: 4 },
          { location: "query", rule: "name:api_key", count: 2 },
        ],
        omitted: [
          ...(options.includeHidden ? [] : [{ what: "hidden-class", count: 2 }]),
          ...(options.includeObservedValues ? [] : [{ what: "observed-values", count: 5 }]),
        ],
        sampled: [{ endpointId: "ep-2", used: 100, observed: 140 }],
        options: {
          formats: [...options.formats],
          includeObservedValues: options.includeObservedValues ?? false,
          includeHidden: options.includeHidden ?? false,
        },
      },
    },
  } as unknown as ViewReply;
}

function setup(origins: SafeText[], outcomes: FileOutcome[][] = [], isDesktop = true) {
  const requests: Options[] = [];
  const saved: TextFile[][] = [];
  const client = {
    exportFiles: (options: Options) => {
      requests.push(options);
      return Promise.resolve(bundleFor(options));
    },
  } as unknown as EngineClient;
  const platform: PlatformPort = {
    isDesktop,
    window: null,
    saveTextFiles: (files) => {
      const plan = outcomes[saved.length] ?? [];
      saved.push([...files]);
      return Promise.resolve({
        files: files.map((f, i) => ({
          name: f.name,
          outcome: plan[i] ?? (isDesktop ? "saved" : "downloaded"),
        })),
      });
    },
  };
  function Harness() {
    const [open, setOpen] = useState(false);
    const button = useRef<HTMLButtonElement>(null);
    return (
      <>
        <button ref={button} type="button" onClick={() => setOpen(true)}>
          Export
        </button>
        <ExportDialog
          open={open}
          onOpenChange={setOpen}
          client={client}
          platform={platform}
          origins={origins}
          rows={[row("ep-2", "/users/{id}")]}
          finalFocus={button}
        />
      </>
    );
  }
  render(<Harness />);
  const settle = () =>
    act(async () => {
      for (let i = 0; i < 5; i++) await Promise.resolve();
    });
  const openDialog = async () => {
    fireEvent.click(screen.getByRole("button", { name: "Export" }));
    await settle();
    return screen.getByRole("dialog", { name: "Export" });
  };
  return { requests, saved, settle, openDialog };
}

const box = (name: string | RegExp) => screen.getByRole<HTMLElement>("checkbox", { name });
const examples = () =>
  screen.getByRole<HTMLElement>("checkbox", { name: "Include observed values" });
const write = () => screen.getByRole<HTMLButtonElement>("button", { name: /^write \d+ files?$/i });

describe("export dialog (C9.8)", () => {
  it("opens with safe defaults: the only origin, every format, example values and hidden traffic off", async () => {
    const s = setup([A]);
    await s.openDialog();
    expect(box(A).getAttribute("aria-checked")).toBe("true");
    for (const f of ["OpenAPI 3.1 · JSON", "OpenAPI 3.1 · YAML", "Markdown"])
      expect(box(f).getAttribute("aria-checked")).toBe("true");
    expect(examples().getAttribute("aria-checked")).toBe("false");
    expect(s.requests.at(-1)).toEqual({
      origins: [A],
      formats: ["openapi-json", "openapi-yaml", "markdown"],
      includeObservedValues: false,
      includeHidden: false,
    });
    expect(write().textContent).toMatch(/Write 3 files/);
    expect(screen.queryByText(/names, emails or IDs/)).toBeNull();
  });

  it("with several origins chooses none until the user does (SPEC F8)", async () => {
    const s = setup([A, B]);
    await s.openDialog();
    expect(s.requests).toEqual([]);
    expect(write().disabled).toBe(true);
    expect(screen.getByText("Choose at least one origin to export.")).toBeTruthy();
    fireEvent.click(box(B));
    await s.settle();
    expect(s.requests.at(-1)?.origins).toEqual([B]);
  });

  it("gives each origin its endpoint and request counts beside the box (S04a, C10.7h)", async () => {
    const s = setup([A, B]);
    await s.openDialog();
    const rowA = box(A).closest(".export-origin");
    expect(rowA?.querySelector(".export-origin-count")?.textContent).toBe(
      "1 endpoint · 140 requests",
    );
    const rowB = box(B).closest(".export-origin");
    expect(rowB?.querySelector(".export-origin-count")?.textContent).toBe(
      "0 endpoints · 0 requests",
    );
  });

  it("switching example values on shows the plain warning and asks for a new report", async () => {
    const s = setup([A]);
    await s.openDialog();
    expect(
      screen.getByText(
        '5 parameters whose observed values are left out: "Include observed values" is off',
      ),
    ).toBeTruthy();
    fireEvent.click(examples());
    await s.settle();
    const warning = screen.getByText(/names, emails or IDs/).closest(".banner") as HTMLElement;
    expect(warning.textContent).toMatch(/names, emails or IDs/);
    expect(warning.textContent).toMatch(/\[REDACTED\]/);
    expect(warning.textContent).toMatch(/turns itself off after this export/i);
    expect(s.requests.at(-1)?.includeObservedValues).toBe(true);
    expect(screen.queryByText(/observed values are left out/)).toBeNull();
  });

  it("previews the engine's report and follows every option", async () => {
    const s = setup([A]);
    const dialog = await s.openDialog();
    const report = within(dialog).getByRole("region", { name: "What the export contains" });
    for (const text of [
      "3 endpoints",
      "Request header values: 4",
      "Query values: 2",
      "2 entries of hidden traffic classes",
      "GET /users/{id}: 100 of 140 bodies",
    ])
      expect(within(report).getByText(text, { exact: false })).toBeTruthy();
    fireEvent.click(box(/static assets and preflights/));
    fireEvent.click(box("OpenAPI 3.1 · YAML"));
    await s.settle();
    const updated = within(dialog).getByRole("region", { name: "What the export contains" });
    expect(within(updated).getByText("5 endpoints", { exact: false })).toBeTruthy();
    expect(within(updated).queryByText(/hidden traffic classes/)).toBeNull();
    expect(write().textContent).toMatch(/Write 2 files/);
  });

  it("says where files go: a Save dialog per file that asks before replacing", async () => {
    const s = setup([A]);
    const dialog = await s.openDialog();
    const dest = within(dialog).getByRole("region", { name: "Destination" });
    expect(dest.textContent).toMatch(/Save dialog/);
    expect(dest.textContent).toMatch(/asks before replacing/);
  });

  it("writes the files, lists them, and turns example values off again (A7)", async () => {
    const s = setup([A]);
    await s.openDialog();
    fireEvent.click(examples());
    await s.settle();
    act(() => {
      fireEvent.click(write());
    });
    await s.settle();
    expect(s.saved[0]?.map((f) => f.name)).toEqual([
      "a.test.openapi.json",
      "a.test.openapi.yaml",
      "a.test.md",
    ]);
    expect(s.saved[0]?.[2]?.text).toContain("values=true");
    const dialog = screen.getByRole("dialog", { name: "3 files written" });
    expect(within(dialog).getAllByText("saved where you chose")).toHaveLength(3);
    expect(dialog.textContent).toMatch(/off again/);
    fireEvent.click(within(dialog).getByRole("button", { name: "Done" }));
    await s.settle();
    await s.openDialog();
    expect(examples().getAttribute("aria-checked")).toBe("false");
  });

  it("a failure says what happened and what to do, and Try again writes only the rest", async () => {
    const s = setup(
      [A],
      [
        ["saved", "failed", "not-started"],
        ["saved", "saved"],
      ],
    );
    await s.openDialog();
    act(() => {
      fireEvent.click(write());
    });
    await s.settle();
    const dialog = screen.getByRole("dialog", { name: /export stopped/i });
    expect(dialog.textContent).toMatch(/1 of 3 files written/);
    expect(within(dialog).getByText("could not be written")).toBeTruthy();
    expect(dialog.textContent).toMatch(/another folder/);
    expect(dialog.textContent).not.toMatch(/nothing was overwritten/i);
    act(() => {
      fireEvent.click(within(dialog).getByRole("button", { name: "Try again with 2 files" }));
    });
    await s.settle();
    expect(s.saved[1]?.map((f) => f.name)).toEqual(["a.test.openapi.yaml", "a.test.md"]);
    expect(screen.getByRole("dialog", { name: "3 files written" })).toBeTruthy();
  });

  it("declining to replace a file at the Save dialog stops the export with nothing claimed", async () => {
    const s = setup([A], [["saved", "cancelled", "not-started"]]);
    await s.openDialog();
    act(() => {
      fireEvent.click(write());
    });
    await s.settle();
    const dialog = screen.getByRole("dialog", { name: /export stopped/i });
    expect(within(dialog).getByText("cancelled at the Save dialog")).toBeTruthy();
    expect(within(dialog).getByText("not started")).toBeTruthy();
    expect(within(dialog).getByRole("button", { name: "Try again with 2 files" })).toBeTruthy();
  });

  it("in the browser build hands files to the browser and says so", async () => {
    const s = setup([A], [], false);
    const dialog = await s.openDialog();
    expect(within(dialog).getByRole("region", { name: "Destination" }).textContent).toMatch(
      /browser/,
    );
    act(() => {
      fireEvent.click(screen.getByRole("button", { name: "Download 3 files" }));
    });
    await s.settle();
    expect(screen.getAllByText("handed to the browser")).toHaveLength(3);
  });

  it("Escape closes it and focus returns to the Export button", async () => {
    const s = setup([A]);
    const dialog = await s.openDialog();
    fireEvent.keyDown(dialog, { key: "Escape" });
    await s.settle();
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "Export" }));
  });
});
