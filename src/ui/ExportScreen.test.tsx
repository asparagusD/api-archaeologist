import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { safeText } from "../../tests/support/viewModels.ts";
import type { SafeText } from "../engine/view/types";
import type { PlatformPort, SaveResult, TextFile } from "../platform/port";
import type { EngineClient, ViewReply } from "../worker/client";
import type { WorkerRequest } from "../worker/protocol";
import { ExportScreen } from "./ExportScreen";

afterEach(cleanup);

type Options = Extract<WorkerRequest, { type: "export" }>["options"];
const A = safeText("https://a.test:443");
const B = safeText("http://b.test:8080");

function bundleFor(options: Options): ViewReply {
  const origins = options.origins ?? [A, B];
  const files = origins.flatMap((o) =>
    options.formats.map((f) => ({
      name: `${o.includes("a.test") ? "a.test" : "http-b.test-8080"}.${f === "markdown" ? "md" : f === "openapi-json" ? "openapi.json" : "openapi.yaml"}`,
      mediaType:
        f === "markdown"
          ? "text/markdown"
          : f === "openapi-json"
            ? "application/json"
            : "application/yaml",
      format: f,
      origin: o,
      text: `text for ${o} ${f} values=${String(options.includeObservedValues ?? false)}`,
    })),
  );
  return {
    type: "exported",
    sessionId: 1,
    requestId: 1,
    bundle: {
      files,
      report: {
        endpoints: 3,
        origins: origins.map((origin) => ({
          origin,
          endpoints: 3,
          omitted: [{ what: "hidden-class" as const, count: 2 }],
        })),
        redacted: [{ location: "url", rule: "opaque-segment", count: 4 }],
        omitted: [
          { what: "hidden-class" as const, count: 2 },
          ...(options.includeObservedValues
            ? []
            : [{ what: "observed-values" as const, count: 5 }]),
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

function setup(origins: SafeText[], outcomes: SaveResult["files"][number]["outcome"][] = []) {
  const requests: Options[] = [];
  const pending: (() => void)[] = [];
  const saved: TextFile[][] = [];
  const client = {
    exportFiles: (options: Options) => {
      requests.push(options);
      return new Promise<ViewReply>((resolve) => pending.push(() => resolve(bundleFor(options))));
    },
  } as unknown as EngineClient;
  const platform: PlatformPort = {
    isDesktop: true,
    window: null,
    saveTextFiles: (files) => {
      saved.push([...files]);
      return Promise.resolve({
        files: files.map((f, i) => ({ name: f.name, outcome: outcomes[i] ?? "saved" })),
      });
    },
  };
  render(<ExportScreen client={client} platform={platform} origins={origins} />);
  const settleAll = async () => {
    await act(async () => {
      while (pending.length > 0) pending.shift()?.();
      await Promise.resolve();
    });
  };
  return { requests, pending, saved, settleAll };
}

const box = (name: string | RegExp) => screen.getByRole<HTMLInputElement>("checkbox", { name });
const exportButton = () => screen.getByRole<HTMLButtonElement>("button", { name: "Export" });

describe("ExportScreen (C7.4)", () => {
  it("asks for an origin choice when the capture has several (SPEC F8)", async () => {
    const s = setup([A, B]);
    await s.settleAll();
    expect(box(A).checked).toBe(false);
    expect(box(B).checked).toBe(false);
    expect(exportButton().disabled).toBe(true);
    expect(s.requests).toEqual([]);
    expect(screen.getByText("Choose at least one origin to export.")).toBeTruthy();
    fireEvent.click(box(A));
    await s.settleAll();
    expect(s.requests.at(-1)).toEqual({
      origins: [A],
      formats: ["openapi-json", "openapi-yaml", "markdown"],
      includeObservedValues: false,
      includeHidden: false,
    });
    expect(exportButton().disabled).toBe(false);
  });

  it("chooses the only origin and previews the report: files, endpoints, left out, redactions, sampling", async () => {
    const s = setup([A]);
    await s.settleAll();
    expect(box(A).checked).toBe(true);
    const preview = screen.getByRole("region", { name: "Export preview" });
    for (const text of [
      "a.test.openapi.json",
      "a.test.openapi.yaml",
      "a.test.md",
      "3 endpoints written.",
      "2 entries of hidden traffic classes (static assets, CORS preflights)",
      "5 parameters whose observed values are left out",
      "url: opaque-segment (4)",
      "ep-2: 100 of 140 bodies used for the schema",
    ])
      expect(within(preview).getByText(text, { exact: false })).toBeTruthy();
  });

  it("changes the request when formats and options change, and ignores a stale reply", async () => {
    const s = setup([A]);
    fireEvent.click(box("OpenAPI YAML"));
    fireEvent.click(box(/Include observed values/));
    fireEvent.click(box(/Include static assets and preflights/));
    expect(s.requests.at(-1)).toEqual({
      origins: [A],
      formats: ["openapi-json", "markdown"],
      includeObservedValues: true,
      includeHidden: true,
    });
    await s.settleAll();
    expect(screen.queryByText("a.test.openapi.yaml")).toBeNull();
    expect(screen.getByText(/real values from the capture/)).toBeTruthy();
  });

  it("writes the bundle's files through the platform, shows each outcome, then resets observed values (A7)", async () => {
    const s = setup([A], ["saved", "cancelled", "failed"]);
    await s.settleAll();
    fireEvent.click(box(/Include observed values/));
    await s.settleAll();
    await act(async () => {
      fireEvent.click(exportButton());
      await Promise.resolve();
    });
    expect(s.saved).toHaveLength(1);
    expect(s.saved[0]?.map((f) => [f.name, f.mediaType])).toEqual([
      ["a.test.openapi.json", "application/json"],
      ["a.test.openapi.yaml", "application/yaml"],
      ["a.test.md", "text/markdown"],
    ]);
    expect(s.saved[0]?.[2]?.text).toContain("values=true");
    const result = screen.getByRole("region", { name: "Export result" });
    expect(within(result).getByText("a.test.openapi.json: saved")).toBeTruthy();
    expect(within(result).getByText("a.test.openapi.yaml: cancelled, not written")).toBeTruthy();
    expect(within(result).getByText("a.test.md: not written")).toBeTruthy();
    expect(box(/Include observed values/).checked).toBe(false);
  });

  it("is reachable by keyboard: every control is a labelled native input or button", () => {
    setup([A, B]);
    for (const name of [A, B, "OpenAPI JSON", "OpenAPI YAML", "Markdown"])
      expect(box(name).disabled).toBe(false);
    expect(screen.getByRole("group", { name: "Origins" })).toBeTruthy();
    expect(screen.getByRole("group", { name: "Formats" })).toBeTruthy();
    expect(screen.getByRole("group", { name: "Options" })).toBeTruthy();
  });
});
