// The one path from the UI to a revealed value (SPEC §5.3, A13, ADR-0008): ask the worker for one
// field of one entry and hand the value to the caller, which keeps it in component state only.
// The store learns the session's reveal count and nothing else; a reply for another field, a
// refusal or a reply that lands after a new import gives null.
import type { FieldRef, RevealedValue } from "../../engine/view/types";
import type { SessionStore } from "../../state/store";
import type { EngineClient } from "../../worker/client";

export type Reveal = (entryId: number, field: FieldRef) => Promise<RevealedValue | null>;

export function createRevealer(client: EngineClient, store: SessionStore): Reveal {
  return async (entryId, field) => {
    const session = store.getState().session;
    const reply = await client.reveal(entryId, field);
    if (store.getState().session !== session || reply.type !== "revealed") return null;
    if (
      Number(reply.entryId) !== entryId ||
      reply.field.location !== field.location ||
      reply.field.index !== field.index
    )
      return null;
    store.countReveal(session, reply.revealCount);
    return reply.value;
  };
}
