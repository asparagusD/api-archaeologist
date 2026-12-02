import { describe, expect, it, vi } from "vitest";
import { downloadFiles, MAX_DOWNLOADS_PER_CLICK, type DownloadHost } from "./browser";
import { selectPlatform } from "./index";
import { saveThroughDialog, type Invoke, type TauriWindowLike } from "./tauri";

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

  it("maps unknown replies and errors to failed, and keeps going after a failure", async () => {
    const replies: unknown[] = ["C:\\Users\\x\\a.md"];
    const call: Invoke = () =>
      replies.length > 0
        ? Promise.resolve(replies.shift())
        : Promise.reject(new Error("write-error"));
    const result = await saveThroughDialog([...FILES, FILES[0] as (typeof FILES)[number]], call);
    expect(result.files.map((f) => f.outcome)).toEqual(["failed", "failed", "failed"]);
  });

  it("a cancelled dialog stops the export: later files are not started (C9.8, ADR-0032)", async () => {
    const calls: string[] = [];
    const replies = ["saved", "cancelled"];
    const call: Invoke = (_c, args) => {
      calls.push(String(args["name"]));
      return Promise.resolve(replies.shift());
    };
    const result = await saveThroughDialog([...FILES, FILES[0] as (typeof FILES)[number]], call);
    expect(result.files.map((f) => f.outcome)).toEqual(["saved", "cancelled", "not-started"]);
    expect(calls).toHaveLength(2);
  });
});

describe("window (ADR-0030)", () => {
  it("the browser adapter has no window to control", async () => {
    const { browserPlatform } = await import("./browser");
    expect(browserPlatform.window).toBeNull();
  });

  function fakeWin(decorated: boolean) {
    const unlisten = vi.fn();
    let resolveListen: (u: () => void) => void = () => undefined;
    const win = {
      isDecorated: vi.fn(() => Promise.resolve(decorated)),
      minimize: vi.fn(() => Promise.resolve()),
      toggleMaximize: vi.fn(() => Promise.resolve()),
      close: vi.fn(() => Promise.resolve()),
      startDragging: vi.fn(() => Promise.resolve()),
      isMaximized: vi.fn(() => Promise.resolve(true)),
      onResized: vi.fn(() => new Promise<() => void>((r) => (resolveListen = r))),
      onFocusChanged: vi.fn((h: (e: { payload: boolean }) => void) => {
        h({ payload: false });
        return Promise.resolve(unlisten);
      }),
    };
    return { win, unlisten, resolve: (u: () => void) => resolveListen(u) };
  }

  it("maps decorations to the frame and passes each call through", async () => {
    const { hostWindow } = await import("./tauri");
    const { win } = fakeWin(false);
    const host = hostWindow(win);
    expect(await host.frame()).toBe("custom");
    await host.minimize();
    await host.toggleMaximize();
    await host.close();
    await host.startDragging();
    expect(await host.isMaximized()).toBe(true);
    for (const m of ["minimize", "toggleMaximize", "close", "startDragging"] as const) {
      expect(win[m]).toHaveBeenCalledOnce();
    }
    expect(await hostWindow(fakeWin(true).win as unknown as TauriWindowLike).frame()).toBe(
      "native",
    );
  });

  it("delivers focus as a boolean and unlistens, even before listening has started", async () => {
    const { hostWindow } = await import("./tauri");
    const { win, unlisten, resolve } = fakeWin(false);
    const host = hostWindow(win);
    const seen: boolean[] = [];
    const stopFocus = host.onFocusChanged((f) => seen.push(f));
    await Promise.resolve();
    stopFocus();
    expect(seen).toEqual([false]);
    expect(unlisten).toHaveBeenCalledOnce();
    const stopResize = host.onResized(() => undefined);
    stopResize(); // before the listen promise resolves
    const late = vi.fn();
    resolve(late);
    await Promise.resolve();
    expect(late).toHaveBeenCalledOnce();
  });
});
