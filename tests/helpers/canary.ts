// Canary leak harness (TEST_STRATEGY "Canary leak", T6, gate G3). Drives a real worker session
// through every request it answers (import, list, detail, schemas and every strata page for every
// endpoint, evidence for every entry, a reveal for every redacted field), captures every console call made meanwhile, and
// scans every serialized reply plus any extra text outputs (C7 passes exports) for each canary,
// case-insensitively. Results name canaries by id and outputs by label, so a failure message
// never needs to print a captured value. Reveal replies are checked separately: each must return
// only canaries of one field, and every canary with a field must be revealed.
import { vi } from "vitest";
import type { FieldRef } from "../../src/engine/view/types";
import { createWorkerSession, type WorkerSession } from "../../src/worker/handler";
import type { WorkerRequest, WorkerResponse } from "../../src/worker/protocol";
import type { CanaryFixture } from "../fixtures/secrets-everywhere.ts";

export interface Output {
  readonly label: string;
  readonly text: string;
}

export interface CanaryResult {
  /** Canary ids found in an output, with the output's label. */
  readonly leaks: readonly { readonly canary: string; readonly output: string }[];
  /** Control values found in no output (over-redaction). */
  readonly missingControls: readonly string[];
  /** Canaries with a field that no reveal returned. */
  readonly unrevealed: readonly string[];
  /** Reveals that returned canaries of more than one field, or of none expected there. */
  readonly wrongReveals: readonly string[];
  readonly messages: number;
  readonly reveals: number;
}

export interface HarnessOptions {
  readonly session?: () => WorkerSession;
  readonly extraOutputs?: readonly string[];
}

export function scanOutputs(outputs: readonly Output[], fixture: CanaryFixture) {
  const lower = outputs.map((o) => ({ label: o.label, text: o.text.toLowerCase() }));
  const leaks = fixture.canaries.flatMap((c) =>
    lower
      .filter((o) => o.text.includes(c.value.toLowerCase()))
      .map((o) => ({ canary: c.id, output: o.label })),
  );
  const missingControls = fixture.controls.filter((k) => !outputs.some((o) => o.text.includes(k)));
  return { leaks, missingControls };
}

const CONSOLE = ["log", "info", "warn", "error", "debug", "trace"] as const;

export async function runCanaryHarness(
  fixture: CanaryFixture,
  options: HarnessOptions = {},
): Promise<CanaryResult> {
  const session = (options.session ?? createWorkerSession)();
  const outputs: Output[] = [];
  const revealed: { label: string; value: string }[] = [];
  const spies = CONSOLE.map((m) => vi.spyOn(console, m).mockImplementation(() => undefined));
  let requestId = 0;

  const ask = async (body: Record<string, unknown>): Promise<WorkerResponse[]> => {
    const posted: WorkerResponse[] = [];
    const request = { sessionId: 1, requestId: ++requestId, ...body } as WorkerRequest;
    await session.handle(request, (m) => posted.push(m));
    for (const m of posted) {
      const label = `${m.type}#${requestId}`;
      if (m.type === "revealed") revealed.push({ label, value: m.value });
      else outputs.push({ label, text: JSON.stringify(m) });
    }
    return posted;
  };

  try {
    const file = new File([fixture.text], "secrets-everywhere.har", { type: "application/json" });
    const ready = (await ask({ type: "import", file })).at(-1);
    if (ready?.type !== "ready") throw new Error("the fixture must open");
    const rows = (await ask({ type: "list" })).at(-1);
    if (rows?.type === "rows")
      for (const row of rows.rows) {
        await ask({ type: "detail", endpointId: row.id });
        await ask({ type: "schemas", endpointId: row.id });
        // Evidence strata (C9.7a): every page by offset, and a jump to the endpoint's first entry.
        let first: number | undefined;
        for (let offset = 0; ;) {
          const page = (await ask({ type: "strata", endpointId: row.id, offset })).at(-1);
          if (page?.type !== "strata" || page.page.rows.length === 0) break;
          first ??= page.page.rows[0]?.entryId;
          offset += page.page.rows.length;
          if (offset >= page.page.total) break;
        }
        if (first !== undefined) await ask({ type: "strata", endpointId: row.id, find: first });
      }
    const fields: { entryId: number; field: FieldRef }[] = [];
    for (let entryId = 1; entryId <= ready.summary.entries; entryId++) {
      const reply = (await ask({ type: "evidence", entryId })).at(-1);
      if (reply?.type !== "evidence") continue;
      const { request, response } = reply.evidence;
      const all = [
        ...request.headers,
        ...request.query,
        ...request.cookies,
        ...(response?.headers ?? []),
        ...(response?.cookies ?? []),
      ];
      for (const f of all)
        if (f.redacted && f.field !== undefined) fields.push({ entryId, field: f.field });
    }
    for (const r of fields) await ask({ type: "reveal", entryId: r.entryId, field: r.field });
  } finally {
    spies.forEach((spy, i) => {
      for (const call of spy.mock.calls)
        outputs.push({ label: `console.${CONSOLE[i]}`, text: JSON.stringify(call) });
      spy.mockRestore();
    });
  }
  (options.extraOutputs ?? []).forEach((text, i) => outputs.push({ label: `extra[${i}]`, text }));

  const { leaks, missingControls } = scanOutputs(outputs, fixture);
  const revealedIds = new Set<string>();
  const wrongReveals: string[] = [];
  for (const r of revealed) {
    const found = fixture.canaries.filter((c) =>
      r.value.toLowerCase().includes(c.value.toLowerCase()),
    );
    const fieldsSeen = new Set(found.map((c) => c.field));
    if (found.length > 0 && (fieldsSeen.size !== 1 || fieldsSeen.has(undefined)))
      wrongReveals.push(r.label);
    for (const c of found) revealedIds.add(c.id);
  }
  const unrevealed = fixture.canaries
    .filter((c) => c.field !== undefined && !revealedIds.has(c.id))
    .map((c) => c.id);
  return {
    leaks,
    missingControls,
    unrevealed,
    wrongReveals,
    messages: outputs.length,
    reveals: revealed.length,
  };
}
