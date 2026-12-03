import { describe, expect, it } from "vitest";
import { safeText } from "../../../tests/support/viewModels.ts";
import type { FieldRef } from "../../engine/view/types";
import { createSessionStore } from "../../state/store";
import type { EngineClient, ImportOutcome, ViewReply } from "../../worker/client";
import { createRevealer } from "./revealer";

const CANARY = "CANARY-revealed-value";
const AUTH: FieldRef = { location: "request.header", index: 1 };

function setup() {
  const reveals: { entryId: number; field: FieldRef; resolve: (r: ViewReply) => void }[] = [];
  let imports = 0;
  const client: EngineClient = {
    importFile: () => {
      imports++;
      const ready: ImportOutcome = {
        kind: "ready",
        summary: {
          entries: 1,
          kept: 1,
          skipped: 0,
          diagnostics: [],
          endpoints: 0,
          hidden: 0,
          origins: [safeText("https://a.test:443")],
        },
      };
      return Promise.resolve(ready);
    },
    list: () => Promise.resolve({ type: "rows", sessionId: imports, requestId: 1, rows: [] }),
    search: () => Promise.resolve({ type: "no-session" }),
    detail: () => Promise.resolve({ type: "no-session" }),
    schemas: () => Promise.resolve({ type: "no-session" }),
    evidence: () => Promise.resolve({ type: "no-session" }),
    strata: () => Promise.resolve({ type: "no-session" }),
    reveal: (entryId, field) => new Promise((resolve) => reveals.push({ entryId, field, resolve })),
    exportFiles: () => Promise.resolve({ type: "no-session" }),
    dispose: () => undefined,
  };
  const store = createSessionStore(client, { frame: (cb) => cb(), now: () => 0 });
  return { store, reveals, reveal: createRevealer(client, store) };
}

const revealed = (entryId: number, field: FieldRef, revealCount: number): ViewReply => ({
  type: "revealed",
  sessionId: 1,
  requestId: 1,
  entryId,
  field,
  value: CANARY as never,
  revealCount,
});

/** The whole store snapshot as text, Maps included. */
const serialized = (state: object) =>
  JSON.stringify(state, (_k, v: unknown) => (v instanceof Map ? [...v] : v));

describe("revealer (C9.7b, A13)", () => {
  it("hands the value to the caller only; the store keeps the count, never the value", async () => {
    const s = setup();
    await s.store.importFile(new File(["{}"], "a.har"));
    const pending = s.reveal(3, AUTH);
    s.reveals[0]?.resolve(revealed(3, AUTH, 1));
    expect(await pending).toBe(CANARY);
    expect(s.store.getState().revealCount).toBe(1);
    expect(serialized(s.store.getState())).not.toContain(CANARY);
    expect("reveal" in s.store).toBe(false);
  });

  it("drops a reply for another field or an older session, and a refusal", async () => {
    const s = setup();
    await s.store.importFile(new File(["{}"], "a.har"));
    const other = s.reveal(3, AUTH);
    s.reveals[0]?.resolve(revealed(3, { location: "request.header", index: 2 }, 1));
    expect(await other).toBeNull();
    const old = s.reveal(3, AUTH);
    await s.store.importFile(new File(["{}"], "b.har"));
    s.reveals[1]?.resolve(revealed(3, AUTH, 2));
    expect(await old).toBeNull();
    expect(s.store.getState().revealCount).toBe(0);
    const refused = s.reveal(3, AUTH);
    s.reveals[2]?.resolve({ type: "refused", sessionId: 2, requestId: 3, reason: "unknown-field" });
    expect(await refused).toBeNull();
  });

  it("a new import starts the count again", async () => {
    const s = setup();
    await s.store.importFile(new File(["{}"], "a.har"));
    const one = s.reveal(1, AUTH);
    s.reveals[0]?.resolve(revealed(1, AUTH, 1));
    await one;
    expect(s.store.getState().revealCount).toBe(1);
    await s.store.importFile(new File(["{}"], "b.har"));
    expect(s.store.getState().revealCount).toBe(0);
  });
});
