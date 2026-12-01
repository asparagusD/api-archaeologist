import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { browserPlatform } from "../platform/browser";
import type { EngineClient, ImportOutcome } from "../worker/client";
import App from "./App";

afterEach(cleanup);

const clientReturning = (outcome: ImportOutcome): EngineClient => ({
  importFile: () => Promise.resolve(outcome),
  dispose: () => undefined,
});

function openFile(n = 1) {
  const files = Array.from({ length: n }, (_, i) => new File(["{}"], `a${i}.har`));
  fireEvent.drop(screen.getByRole("region", { name: "Drop area" }), {
    dataTransfer: { files },
  });
}

describe("App", () => {
  it("renders the product name as a heading", () => {
    render(<App client={clientReturning({ kind: "superseded" })} platform={browserPlatform} />);
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("API Archaeologist");
    expect(screen.getByLabelText("Open a HAR file")).toBeDefined();
  });

  it("shows the entry count after a drop, and the skipped count when there is one", async () => {
    const summary = { entries: 3, kept: 3, skipped: 0, diagnostics: [] };
    render(<App client={clientReturning({ kind: "ready", summary })} platform={browserPlatform} />);
    openFile();
    expect((await screen.findByText("3 entries")).getAttribute("role")).toBe("status");
    cleanup();
    const skipped = { ...summary, kept: 1, skipped: 2 };
    render(
      <App
        client={clientReturning({ kind: "ready", summary: skipped })}
        platform={browserPlatform}
      />,
    );
    openFile();
    expect(await screen.findByText("3 entries, 2 skipped")).toBeDefined();
  });

  it("shows a clear error for a file that is not a HAR", async () => {
    render(
      <App
        client={clientReturning({
          kind: "invalid",
          error: "not-a-har",
          diagnostic: { code: "missing-log", severity: "fatal", field: "log" },
        })}
        platform={browserPlatform}
      />,
    );
    openFile();
    expect(await screen.findByText(/not a HAR file: it has no log object/)).toBeDefined();
  });

  it("names the size limit from the diagnostic, not from a constant in the UI", async () => {
    const diagnostic = {
      code: "file-too-large",
      severity: "fatal",
      detail: { limit: 500_000_000, actual: 600_000_000 },
    } as const;
    render(
      <App
        client={clientReturning({ kind: "invalid", error: "too-large", diagnostic })}
        platform={browserPlatform}
      />,
    );
    openFile();
    expect(await screen.findByText(/larger than 500 MB/)).toBeDefined();
  });

  it("asks for one file when several are dropped", () => {
    render(
      <App
        client={clientReturning({
          kind: "ready",
          summary: { entries: 1, kept: 1, skipped: 0, diagnostics: [] },
        })}
        platform={browserPlatform}
      />,
    );
    openFile(2);
    expect(screen.getByRole("status").textContent).toBe("Drop one file at a time.");
  });
});
