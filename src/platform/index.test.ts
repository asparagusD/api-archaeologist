import { describe, expect, it, vi } from "vitest";
import { downloadFiles, MAX_DOWNLOADS_PER_CLICK, type DownloadHost } from "./browser";
import { selectPlatform } from "./index";
import { saveThroughDialog, type Invoke } from "./tauri";

const FILES = [
  { name: "a.test.openapi.json", mediaType: "application/json", text: "{}\n" },
  { name: "a.test.md", mediaType: "text/markdown", text: "# a\n" },
];

describe("selectPlatform", () => {
  it("uses the browser adapter outside Tauri", () => {
    expect(selectPlatform().isDesktop).toBe(false);
  });

  it("uses the Tauri adapter inside Tauri", () => {
    expect(selectPlatform(() => true).isDesktop).toBe(true);
  });
});

describe("browser adapter: downloads (A10)", () => {
  function fakeHost() {
    const links: { href: string; download: string; clicked: boolean; removed: boolean }[] = [];
    const blobs: Blob[] = [];
    const revoked: string[] = [];
    const later: (() => void)[] = [];
    const host: DownloadHost = {
      document: {
        body: { append: vi.fn() } as unknown as HTMLElement,
        createElement: (() => {
          const link = {
            href: "",
            download: "",
            clicked: false,
            removed: false,
            rel: "",
            style: {},
          };
          links.push(link);
          return Object.assign(link, {
            click: () => (link.clicked = true),
            remove: () => (link.removed = true),
          });
        }) as unknown as Document["createElement"],
      },
      url: {
        createObjectURL: (b: Blob) => (blobs.push(b), `blob:local/${blobs.length}`),
        revokeObjectURL: (u: string) => void revoked.push(u),
      },
      later: (run) => void later.push(run),
    };
    return { host, links, blobs, revoked, later };
  }

  it("clicks one link per file with the app-chosen name, then revokes the Blob URL later", async () => {
    const f = fakeHost();
    const result = downloadFiles(FILES, f.host);
    expect(result.files).toEqual([
      { name: "a.test.openapi.json", outcome: "downloaded" },
      { name: "a.test.md", outcome: "downloaded" },
    ]);
    expect(f.links.map((l) => [l.download, l.href, l.clicked, l.removed])).toEqual([
      ["a.test.openapi.json", "blob:local/1", true, true],
      ["a.test.md", "blob:local/2", true, true],
    ]);
    expect(await f.blobs[1]?.text()).toBe("# a\n");
    expect(f.blobs[0]?.type).toBe("application/json;charset=utf-8");
    expect(f.revoked).toEqual([]);
    for (const run of f.later) run();
    expect(f.revoked).toEqual(["blob:local/1", "blob:local/2"]);
  });

  it("reports a file it could not hand over as failed", () => {
    const f = fakeHost();
    const host = {
      ...f.host,
      url: {
        ...f.host.url,
        createObjectURL: () => {
          throw new Error("x");
        },
      },
    };
    expect(downloadFiles(FILES.slice(0, 1), host).files).toEqual([
      { name: "a.test.openapi.json", outcome: "failed" },
    ]);
  });
});

describe("browser adapter: download limit per click", () => {
  it("hands over the first MAX_DOWNLOADS_PER_CLICK files and reports the rest as not started", () => {
    const clicked: string[] = [];
    const host: DownloadHost = {
      document: {
        body: { append: () => undefined } as unknown as HTMLElement,
        createElement: (() => {
          const link = { href: "", download: "", rel: "", style: {}, remove: () => undefined };
          return Object.assign(link, { click: () => void clicked.push(link.download) });
        }) as unknown as Document["createElement"],
      },
      url: {
        createObjectURL: () => "blob:local/x",
        revokeObjectURL: () => undefined,
      },
      later: () => undefined,
    };
    const many = Array.from({ length: MAX_DOWNLOADS_PER_CLICK + 2 }, (_, i) => ({
      name: `f${i}.md`,
      mediaType: "text/markdown",
      text: "x",
    }));
    const outcomes = downloadFiles(many, host).files.map((f) => f.outcome);
    expect(clicked).toHaveLength(MAX_DOWNLOADS_PER_CLICK);
    expect(outcomes.filter((o) => o === "downloaded")).toHaveLength(MAX_DOWNLOADS_PER_CLICK);
    expect(outcomes.slice(-2)).toEqual(["not-started", "not-started"]);
  });
});

describe("Tauri adapter: save_export per file (ADR-0002)", () => {
  it("calls save_export once per file, in order, with only the name and the text", async () => {
    const calls: [string, Record<string, unknown>][] = [];
    const call: Invoke = (command, args) => (calls.push([command, args]), Promise.resolve("saved"));
    const result = await saveThroughDialog(FILES, call);
    expect(calls).toEqual([
      ["save_export", { name: "a.test.openapi.json", contents: "{}\n" }],
      ["save_export", { name: "a.test.md", contents: "# a\n" }],
    ]);
    expect(result.files.map((f) => f.outcome)).toEqual(["saved", "saved"]);
  });

  it("keeps going after a cancelled dialog and maps unknown replies and errors to failed", async () => {
    const replies: unknown[] = ["cancelled", "C:\\Users\\x\\a.md"];
    const call: Invoke = () =>
      replies.length > 0
        ? Promise.resolve(replies.shift())
        : Promise.reject(new Error("write-error"));
    const result = await saveThroughDialog([...FILES, FILES[0] as (typeof FILES)[number]], call);
    expect(result.files.map((f) => f.outcome)).toEqual(["cancelled", "failed", "failed"]);
  });
});
