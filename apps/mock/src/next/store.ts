import { useSyncExternalStore } from "react";
import { gaps, taskKinds, type IntegrationId, type Mode, type TaskKind } from "./data";

export type Msg = { id: number; from: "you" | "ai"; text: string; widget?: WidgetId; pending?: boolean };
export type WidgetId = "gaps" | "week" | "trend" | "post" | "ai" | "connect";

type State = {
  connected: Record<IntegrationId, boolean>;
  modes: Record<TaskKind, Mode>;
  gapState: Record<string, "draft" | "done" | "you" | "approved" | "skipped">;
  messages: Msg[];
  chatOpen: boolean;
  firstCheck: boolean;
};

const KEY = "next-search-mock";

const fresh = (): State => ({
  connected: { gbp: false, gsc: false, ga: false },
  modes: Object.fromEntries(taskKinds.map((t) => [t.id, t.mode])) as Record<TaskKind, Mode>,
  gapState: Object.fromEntries(gaps.map((g) => [g.id, g.state])),
  messages: [],
  chatOpen: false,
  firstCheck: false,
});

function load(): State {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) return { ...fresh(), ...JSON.parse(raw), chatOpen: false };
  } catch {
    /* private window: start fresh */
  }
  return fresh();
}

let state = load();
const listeners = new Set<() => void>();

export function set(patch: Partial<State> | ((s: State) => Partial<State>)) {
  state = { ...state, ...(typeof patch === "function" ? patch(state) : patch) };
  try {
    localStorage.setItem(KEY, JSON.stringify({ ...state, messages: state.messages.filter((m) => !m.pending) }));
  } catch {
    /* ignore */
  }
  listeners.forEach((l) => l());
}

export function reset() {
  state = fresh();
  try {
    localStorage.removeItem(KEY);
  } catch {
    /* ignore */
  }
  listeners.forEach((l) => l());
}

export function useStore() {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => state,
  );
}

export const getState = () => state;
