// React's read of the session store (ADR-0008): useSyncExternalStore with the store's own
// subscribe and its cached, immutable snapshot (react.dev, useSyncExternalStore caveats).
import { useSyncExternalStore } from "react";
import type { SessionStore, StoreState } from "./store";

export function useSessionState(store: SessionStore): StoreState {
  return useSyncExternalStore(store.subscribe, store.getState);
}
