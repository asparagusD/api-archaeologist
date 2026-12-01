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

  it("shows the entry count after a drop", async () => {
    render(
      <App client={clientReturning({ kind: "ready", entryCount: 3 })} platform={browserPlatform} />,
    );
    openFile();
    expect((await screen.findByText("3 entries")).getAttribute("role")).toBe("status");
  });

  it("shows a clear error for a file that is not a HAR", async () => {
    render(
      <App
        client={clientReturning({ kind: "invalid", reason: "no-log" })}
        platform={browserPlatform}
      />,
    );
    openFile();
    expect(await screen.findByText(/not a HAR file: it has no log object/)).toBeDefined();
  });

  it("asks for one file when several are dropped", () => {
    render(
      <App client={clientReturning({ kind: "ready", entryCount: 1 })} platform={browserPlatform} />,
    );
    openFile(2);
    expect(screen.getByRole("status").textContent).toBe("Drop one file at a time.");
  });
});
