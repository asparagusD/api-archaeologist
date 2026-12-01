// Parse-memory spike harness (ADR-0003, G0 P3): opens each HAR in the real desktop app and
// records time to the final status and peak WebView2 memory. For every file it starts the release
// exe with a WebView2 debugging port (environment variable, this run only), sets the file input
// over the Chrome DevTools Protocol, waits for the status line, and samples the private bytes of
// the app's WebView2 renderer processes from the OS every 100 ms. The OS view is used because a
// worker busy in JSON.parse does not answer DevTools heap queries until it finishes.
// Prints one JSON line per file: numbers and the app's own status text, never capture content.
// Usage: node tools/bench/parseMemory.ts --exe <app.exe> [--port 9340] <file.har>...
import { spawn, execFileSync, type ChildProcess } from "node:child_process";
import { statSync } from "node:fs";
import path from "node:path";

type Msg = { id?: number; method?: string; result?: unknown; error?: unknown; params?: unknown };

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const MB = 1_000_000;

function args() {
  const a = process.argv.slice(2);
  const take = (flag: string) => {
    const i = a.indexOf(flag);
    if (i < 0) return undefined;
    const v = a[i + 1];
    a.splice(i, 2);
    return v;
  };
  const exe = take("--exe");
  const port = Number(take("--port") ?? "9340");
  if (exe === undefined || a.length === 0) {
    process.stderr.write(
      "usage: node tools/bench/parseMemory.ts --exe <app.exe> [--port N] <file.har>...\n",
    );
    process.exit(2);
  }
  return { exe: path.resolve(exe), port, files: a.map((f) => path.resolve(f)) };
}

async function pageSocketUrl(port: number): Promise<string> {
  for (let i = 0; i < 300; i++) {
    try {
      const list = (await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()) as {
        type: string;
        webSocketDebuggerUrl: string;
      }[];
      const page = list.find((t) => t.type === "page");
      if (page) return page.webSocketDebuggerUrl;
    } catch {
      // not listening yet
    }
    await sleep(100);
  }
  throw new Error("no DevTools page target within 30 s");
}

class Cdp {
  private next = 0;
  private readonly waiting = new Map<number, (m: Msg) => void>();
  crashed = false;
  private readonly ws: WebSocket;
  private constructor(ws: WebSocket) {
    this.ws = ws;
    ws.onmessage = (ev) => {
      const m = JSON.parse(String(ev.data)) as Msg;
      if (m.id !== undefined) this.waiting.get(m.id)?.(m);
      if (m.method === "Inspector.targetCrashed") this.crashed = true;
    };
  }
  static async open(url: string): Promise<Cdp> {
    const ws = new WebSocket(url);
    await new Promise((resolve, reject) => {
      ws.onopen = resolve;
      ws.onerror = reject;
    });
    return new Cdp(ws);
  }
  send<T>(method: string, params: object = {}): Promise<T> {
    const id = ++this.next;
    return new Promise((resolve, reject) => {
      this.waiting.set(id, (m) => {
        this.waiting.delete(id);
        if (m.error !== undefined) reject(new Error(`${method} failed`));
        else resolve(m.result as T);
      });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }
  async status(): Promise<string | null> {
    const r = await this.send<{ result: { value?: string } }>("Runtime.evaluate", {
      expression: `document.querySelector('[role="status"]')?.textContent ?? null`,
      returnByValue: true,
    });
    return r.result.value ?? null;
  }
  close() {
    this.ws.close();
  }
}

/** All descendant process ids of `root`, and which of them are WebView2 renderers. */
function processTree(root: number): { all: number[]; renderers: number[] } {
  const out = execFileSync(
    "powershell",
    [
      "-NoProfile",
      "-Command",
      "Get-CimInstance Win32_Process | ForEach-Object { \"$($_.ProcessId)`t$($_.ParentProcessId)`t$($_.CommandLine -match '--type=renderer')\" }",
    ],
    { encoding: "utf8", maxBuffer: 16 * 1024 * 1024 },
  );
  const rows = out
    .trim()
    .split(/\r?\n/)
    .map((l) => l.split("\t"));
  const children = new Map<number, number[]>();
  const renderer = new Set<number>();
  for (const [pid, ppid, isRenderer] of rows) {
    const p = Number(pid);
    const pp = Number(ppid);
    children.set(pp, [...(children.get(pp) ?? []), p]);
    if (isRenderer === "True") renderer.add(p);
  }
  const all: number[] = [];
  const stack = [root];
  while (stack.length > 0) {
    const p = stack.pop() as number;
    all.push(p);
    stack.push(...(children.get(p) ?? []));
  }
  return { all, renderers: all.filter((p) => renderer.has(p)) };
}

/** Samples private bytes (renderers, whole tree) every 100 ms until stopped. */
function sampler(all: number[], renderers: number[]) {
  const script = `$all=@(${all.join(",")}); $ren=@(${renderers.join(",")}); while ($true) { $r=0; $s=0; foreach ($id in $all) { try { $p=[System.Diagnostics.Process]::GetProcessById($id); $m=$p.PrivateMemorySize64; $s+=$m; if ($ren -contains $id) { $r+=$m } } catch {} }; [Console]::Out.WriteLine("$r $s"); [Console]::Out.Flush(); Start-Sleep -Milliseconds 100 }`;
  const child = spawn("powershell", ["-NoProfile", "-Command", script], {
    stdio: ["ignore", "pipe", "ignore"],
  });
  const samples: { t: number; renderer: number; total: number }[] = [];
  let buffer = "";
  child.stdout.on("data", (d: Buffer) => {
    buffer += d.toString();
    const lines = buffer.split(/\r?\n/);
    buffer = lines.pop() ?? "";
    for (const l of lines) {
      const [r, s] = l.trim().split(" ").map(Number);
      if (r !== undefined && s !== undefined && Number.isFinite(r)) {
        samples.push({ t: performance.now(), renderer: r, total: s });
      }
    }
  });
  return { samples, stop: () => child.kill() };
}

function kill(app: ChildProcess) {
  if (app.pid !== undefined) {
    try {
      execFileSync("taskkill", ["/T", "/F", "/PID", String(app.pid)], { stdio: "ignore" });
    } catch {
      // already gone
    }
  }
}

async function measure(exe: string, port: number, file: string) {
  const app = spawn(exe, [], {
    env: {
      ...process.env,
      WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS: `--remote-debugging-port=${port}`,
    },
    stdio: "ignore",
  });
  try {
    const cdp = await Cdp.open(await pageSocketUrl(port));
    await cdp.send("Runtime.enable");
    await cdp.send("Inspector.enable");
    for (let i = 0; (await cdp.status()) !== "No file opened yet." && i < 100; i++)
      await sleep(100);
    await sleep(1500);
    const tree = processTree(app.pid as number);
    const s = sampler(tree.all, tree.renderers);
    await sleep(1200);
    const base = s.samples.slice(-5);
    const baseRenderer = Math.min(...base.map((x) => x.renderer));
    const doc = await cdp.send<{ root: { nodeId: number } }>("DOM.getDocument");
    const input = await cdp.send<{ nodeId: number }>("DOM.querySelector", {
      nodeId: doc.root.nodeId,
      selector: 'input[type="file"]',
    });
    const t0 = performance.now();
    await cdp.send("DOM.setFileInputFiles", { nodeId: input.nodeId, files: [file] });
    let status: string | null = null;
    /** When each status line was first seen, ms after the file was set (C3.5 phase lines). */
    const firstSeen: Record<string, number> = {};
    while (performance.now() - t0 < 180_000) {
      if (cdp.crashed) {
        status = "renderer crashed";
        break;
      }
      status = await cdp.status().catch(() => "page not answering");
      if (status !== null && !(status in firstSeen)) {
        firstSeen[status] = Math.round(performance.now() - t0);
      }
      if (status === null || status.startsWith("Opened") || status.startsWith("This file")) break;
      if (status === "page not answering") break;
      await sleep(50);
    }
    const ms = Math.round(performance.now() - t0);
    const at = (line: string) => firstSeen[line] ?? null;
    const parseAt = at("Parsing the JSON…");
    const normalizeAt = at("Reading entries…");
    const phasesMs = {
      read: parseAt,
      parse: parseAt !== null && normalizeAt !== null ? normalizeAt - parseAt : null,
      normalize: normalizeAt !== null ? ms - normalizeAt : null,
    };
    await sleep(800);
    s.stop();
    cdp.close();
    const during = s.samples.filter((x) => x.t >= t0);
    const peakRenderer = Math.max(...during.map((x) => x.renderer));
    const peakTotal = Math.max(...during.map((x) => x.total));
    return {
      file: path.basename(file),
      fileMB: Math.round(statSync(file).size / MB),
      status,
      ms,
      phasesMs,
      rendererBaselineMB: Math.round(baseRenderer / MB),
      rendererPeakMB: Math.round(peakRenderer / MB),
      rendererDeltaMB: Math.round((peakRenderer - baseRenderer) / MB),
      appTreePeakMB: Math.round(peakTotal / MB),
      samples: during.length,
    };
  } finally {
    kill(app);
    await sleep(1500);
  }
}

const { exe, port, files } = args();
for (const file of files) {
  const result = await measure(exe, port, file);
  process.stdout.write(`${JSON.stringify(result)}\n`);
}
