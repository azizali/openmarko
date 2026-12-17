import { TODAY, pieces, type PieceState, type PieceType } from "./pieces";
import { stateOf, useStore } from "./store";

// Everything written for the business as one list of items, read by both views of Content (the list by day and the
// calendar): the pieces the playbooks wrote and the ones the owner wrote.

export type Item = {
  id: string;
  type: PieceType;
  title: string;
  /** The day it went out, or is due (year-month-day). */
  date: string;
  state: PieceState;
  /** Where it goes: the platforms of a social post. */
  on?: string[];
  /** The key page it links to, by path. */
  key?: string;
  seen?: number;
  /** Its picture. */
  image?: string;
  /** The approval page, while a draft waits for a yes. */
  approve?: string;
  /** The owner wrote it: it opens to change. */
  mine?: boolean;
};

export function useItems(): Item[] {
  const s = useStore();
  const social = (on?: string) => (on ? [on, ...(s.connected.fb ? ["Facebook", "Instagram"] : [])] : undefined);
  return [
    // A draft that got its yes went out today; one that was skipped is gone.
    ...pieces
      .filter((p) => !p.approval || stateOf(s, p.approval) !== "skipped")
      .map((p): Item => {
        const done = !!p.approval && stateOf(s, p.approval) === "done";
        return {
          id: p.id,
          type: p.type,
          title: p.title,
          date: done ? TODAY : p.date,
          state: done ? "published" : p.state,
          on: social(p.on),
          key: p.key,
          seen: p.seen,
          approve: p.state === "waiting" && !done ? `/approve/${p.approval}` : undefined,
        };
      }),
    ...s.posts.map((p): Item => ({
      id: p.id,
      type: p.type ?? "social",
      title: p.title || p.text,
      date: p.date,
      state: p.date <= TODAY ? "published" : "planned",
      on: p.type === "social" || !p.type ? p.on : undefined,
      image: p.image,
      mine: true,
    })),
  ].sort((a, b) => b.date.localeCompare(a.date));
}

/** "Today", "Tomorrow", "Yesterday", or the weekday and date. */
export function dayLabel(date: string) {
  const day = (iso: string) => Date.parse(`${iso}T12:00:00Z`) / 864e5;
  const diff = Math.round(day(date) - day(TODAY));
  if (diff === 0) return "Today";
  if (diff === 1) return "Tomorrow";
  if (diff === -1) return "Yesterday";
  return new Date(`${date}T12:00:00Z`).toLocaleDateString("en-US", {
    weekday: "long",
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  });
}
