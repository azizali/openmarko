import { useSyncExternalStore } from "react";
import { playbooks, type ConnectionId, type Mode } from "./data";
import type { PieceType } from "./pieces";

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
  /** Content: pages made key pages. */
  keyPages: string[];
  /** Content: what the owner wrote, to go out on a day; a social post on the platforms ticked. */
  posts: OwnPiece[];
  knowledge: Knowledge;
  content: ContentDefaults;
};

export type OwnPiece = {
  id: string;
  type: PieceType;
  /** Empty for a social post: its text is all there is. */
  title: string;
  text: string;
  on: string[];
  date: string;
  /** When it goes out that day, as 24-hour "09:00". */
  time: string;
  /** Its picture, as a data address. */
  image?: string;
  /** Wording changed for one platform only, by platform. */
  per?: Record<string, string>;
};

/** What the company told the app about itself: content is written from it. */
export type Knowledge = {
  voice: "friendly" | "plain" | "expert";
  /** Words and phrases that never go out. */
  avoid: string[];
  /** Facts typed in by the owner. */
  notes: string[];
  /** Files added: price lists, brochures. */
  files: string[];
  /** The company's own photos, as data addresses. */
  photos: string[];
};

/** How content goes out unless the author says otherwise. */
export type ContentDefaults = {
  platforms: string[];
  time: string;
  /** The button under a post on the Google profile. */
  button: "Call now" | "Book" | "Learn more" | "None";
  hashtags: boolean;
  /** Where a picture comes from when the author adds none. */
  picture: "mine" | "make" | "none";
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
  keyPages: [],
  posts: [],
  knowledge: {
    voice: "friendly",
    avoid: ["elevate", "unlock", "seamless", "top-notch", "look no further"],
    notes: [
      "A diagnosis is $89, taken off the bill if we do the repair.",
      "Family owned, in Tacoma since 2009.",
      "Same-day repair when you call before noon.",
    ],
    files: ["Price list 2026.pdf"],
    photos: [],
  },
  content: {
    platforms: ["Google profile"],
    time: "09:00",
    button: "Call now",
    hashtags: true,
    picture: "mine",
  },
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

export const stateOf = (s: State, id: string): ApprovalState => s.approvals[id] ?? "waiting";
