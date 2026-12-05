import { useSyncExternalStore } from "react";
import { playbooks, type ConnectionId, type Mode } from "./data";

export type ApprovalState = "waiting" | "done" | "skipped";

type State = {
  modes: Record<string, Mode>;
  approvals: Record<string, ApprovalState>;
  connected: Record<ConnectionId, boolean>;
  services: string[];
  monthlyEmail: boolean;
  /** Email the owner when something waits for a yes. */
  notify: boolean;
  /** Tracking: what the owner added, removed, and the suggestions turned down. */
  tracked: Record<"maps" | "search" | "ai", string[]>;
  untracked: string[];
  dismissed: string[];
  /** Reviews: replies the owner posted or changed, by review. */
  replies: Record<string, string>;
  /** Competitors the owner added to the watch list. */
  watched: string[];
  /** Team: invites sent and roles changed. */
  invited: { email: string; role: string }[];
  roles: Record<string, string>;
  /** Clients the partner added. */
  clients: string[];
  /** Content: pieces the owner asked for, and pages made key pages. */
  asked: { type: string; title: string }[];
  keyPages: string[];
  /** Content: posts the owner wrote, to go out on a day on the platforms ticked. */
  posts: { id: string; text: string; on: string[]; date: string }[];
};

const KEY = "mock-owner-app";

const fresh = (): State => ({
  modes: Object.fromEntries(playbooks.map((p) => [p.id, p.mode])),
  approvals: {},
  connected: { gbp: true, site: true, gsc: false, fb: false },
  services: [],
  monthlyEmail: true,
  notify: true,
  tracked: { maps: [], search: [], ai: [] },
  untracked: [],
  dismissed: [],
  replies: {},
  watched: [],
  invited: [],
  roles: {},
  clients: [],
  asked: [],
  keyPages: [],
  posts: [],
});

function load(): State {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) return { ...fresh(), ...JSON.parse(raw) };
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
    localStorage.setItem(KEY, JSON.stringify(state));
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

export const stateOf = (s: State, id: string): ApprovalState =>
  s.approvals[id] ?? "waiting";
