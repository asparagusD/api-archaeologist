// The walking-skeleton screen: pick or drop one HAR file; the engine worker counts its entries
// and the screen shows the count or a clear, value-free error. Plain and unstyled until C8/C9.
import { useEffect, useId, useState, type ChangeEvent, type DragEvent } from "react";
import type { PlatformPort } from "../platform/port";
import type { EngineClient, ImportOutcome } from "../worker/client";

type Status =
  | { kind: "idle" }
  | { kind: "reading"; name: string }
  | { kind: "done"; outcome: Exclude<ImportOutcome, { kind: "superseded" }> }
  | { kind: "drop-one" };

function message(status: Status): string {
  switch (status.kind) {
    case "idle":
      return "No file opened yet.";
    case "reading":
      return "Reading the file…";
    case "drop-one":
      return "Drop one file at a time.";
    case "done": {
      // Minimal copy until the C3.5 import screen: counts and codes only, never capture text.
      const o = status.outcome;
      if (o.kind === "ready") {
        const { entries, skipped } = o.summary;
        const kept = `${entries} ${entries === 1 ? "entry" : "entries"}`;
        return skipped === 0 ? kept : `${kept}, ${skipped} skipped`;
      }
      if (o.kind === "invalid") {
        const d = o.diagnostic;
        switch (o.error) {
          case "too-large":
            return d.code === "file-too-large"
              ? `This file is larger than ${(d.detail?.limit ?? 0) / 1_000_000} MB, the most the app can open.`
              : "This file is too large to open in the memory available.";
          case "too-deep":
            return "This file nests too deeply to open safely.";
          case "not-json":
            return "This file is not valid JSON, so it is not a HAR file.";
          case "probably-truncated":
            return "This file ends too early; it was probably cut off while saving.";
          case "not-a-har":
            return d.code === "missing-log"
              ? "This JSON is not a HAR file: it has no log object."
              : "This JSON is not a HAR file: its log has no entries list.";
          case "internal":
            return "The analysis stopped unexpectedly. Try opening the file again.";
        }
      }
      return o.code === "file-read-failed"
        ? "The file could not be read. Try opening it again."
        : "The analysis stopped unexpectedly. Try opening the file again.";
    }
  }
}

export interface AppProps {
  client: EngineClient;
  platform: PlatformPort;
}

function App({ client, platform }: AppProps) {
  const inputId = useId();
  const [status, setStatus] = useState<Status>({ kind: "idle" });

  // ADR-0002: a drop outside the drop area must not navigate the page away.
  useEffect(() => {
    const block = (e: Event) => e.preventDefault();
    window.addEventListener("dragover", block);
    window.addEventListener("drop", block);
    return () => {
      window.removeEventListener("dragover", block);
      window.removeEventListener("drop", block);
    };
  }, []);

  const open = async (file: File) => {
    setStatus({ kind: "reading", name: file.name });
    const outcome = await client.importFile(file);
    if (outcome.kind !== "superseded") setStatus({ kind: "done", outcome });
  };

  const onPick = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.currentTarget.files?.[0];
    e.currentTarget.value = "";
    if (file !== undefined) void open(file);
  };

  const onDrop = (e: DragEvent<HTMLElement>) => {
    e.preventDefault();
    const files = e.dataTransfer.files;
    const file = files[0];
    if (files.length !== 1 || file === undefined) setStatus({ kind: "drop-one" });
    else void open(file);
  };

  return (
    <main>
      <h1>API Archaeologist</h1>
      <p>Running in the {platform.isDesktop ? "desktop app" : "browser"}.</p>
      <p>
        <label htmlFor={inputId}>Open a HAR file</label>{" "}
        <input id={inputId} type="file" accept=".har,application/json" onChange={onPick} />
      </p>
      <section
        aria-label="Drop area"
        onDragOver={(e) => e.preventDefault()}
        onDrop={onDrop}
        style={{ border: "1px dashed", padding: "2rem" }}
      >
        <p>Or drop one HAR file here.</p>
      </section>
      <p role="status" aria-live="polite">
        {message(status)}
      </p>
    </main>
  );
}

export default App;
