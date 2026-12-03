// Longest tasks per thread in a Chrome DevTools trace (C11.2): reads a trace saved by the
// chrome-devtools MCP (`.json` or `.json.gz`) and prints, for the page's main thread and each
// dedicated worker, the number of top-level tasks, how many ran 50 ms or more, and the longest.
// Numbers and thread names only. Usage: node tools/bench/traceTasks.ts <trace.json.gz>
import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";

interface TraceEvent {
  name: string;
  ph: string;
  pid: number;
  tid: number;
  dur?: number;
  args?: { name?: string };
}

const file = process.argv[2];
if (file === undefined) {
  process.stderr.write("usage: node tools/bench/traceTasks.ts <trace.json[.gz]>\n");
  process.exit(2);
}
const raw = readFileSync(file);
const text = (file.endsWith(".gz") ? gunzipSync(raw) : raw).toString("utf8");
const parsed = JSON.parse(text) as TraceEvent[] | { traceEvents: TraceEvent[] };
const events = Array.isArray(parsed) ? parsed : parsed.traceEvents;

const names = new Map<string, string>();
for (const e of events) {
  if (e.ph === "M" && e.name === "thread_name" && e.args?.name !== undefined) {
    names.set(`${String(e.pid)}:${String(e.tid)}`, e.args.name);
  }
}
const tasks = new Map<string, number[]>();
for (const e of events) {
  if (e.ph !== "X" || e.name !== "RunTask" || e.dur === undefined) continue;
  const thread = names.get(`${String(e.pid)}:${String(e.tid)}`);
  if (thread !== "CrRendererMain" && thread !== "DedicatedWorker thread") continue;
  const key = `${thread} (pid ${String(e.pid)})`;
  tasks.set(key, [...(tasks.get(key) ?? []), e.dur / 1000]);
}
for (const [thread, durations] of tasks) {
  process.stdout.write(
    `${JSON.stringify({
      thread,
      tasks: durations.length,
      over50ms: durations.filter((d) => d >= 50).length,
      longestMs: Math.round(Math.max(...durations) * 10) / 10,
    })}\n`,
  );
}
