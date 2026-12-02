// The numbers beside To-do and Reviews in the sidebar, for the Location being looked at (`?location=`, else the one
// last opened, else the first, as the SEO pages choose it). The sidebar sits outside the SEO pages, so it reads the
// Location itself. The numbers are read again on every move between pages and whenever something announces a change
// here (a to-do applied, dismissed or undone; a reply posted or taken down), so they follow what was just done.
import { useEffect, useRef } from "react";
import { useLocation, useSearchParams } from "react-router";
import { useLoad } from "../../lib/useLoad";
import { useTasksChanged } from "../../lib/tasksChanged";
import { locationApi, seoApi } from "./api";
import { remembered } from "./remember";

const COUNTS_CHANGED = "seo:counts-changed";

/** Something the sidebar counts changed: its numbers are read again. */
export const announceCountsChanged = () => window.dispatchEvent(new Event(COUNTS_CHANGED));

const nothing = () => Promise.resolve({ data: null, error: null });

/** `{ todos, reviews }` for the sidebar's badges; empty until known, or when `on` is false. */
export function useSeoNavCounts(orgId: string | undefined, on: boolean): Record<string, number> {
  const [params] = useSearchParams();
  const { pathname, search } = useLocation();
  const locations = useLoad(() => (on && orgId ? seoApi(orgId).locations.get() : nothing()), [orgId, on]);
  const launched = (locations.data ?? []).filter((l) => l.status !== "draft");
  const asked = params.get("location") ?? (orgId ? remembered(orgId) : null);
  const id = (launched.find((l) => l.id === asked) ?? launched[0])?.id;
  const counts = useLoad(() => (orgId && id ? locationApi(orgId, id).counts.get() : nothing()), [orgId, id]);

  // The newest reload, so moving between pages reads again without a change of Location reading twice.
  const reload = useRef(counts.reload);
  useEffect(() => {
    reload.current = counts.reload;
  });
  const first = useRef(true);
  useEffect(() => {
    // The first page's numbers are already on their way.
    if (first.current) return void (first.current = false);
    void reload.current();
  }, [pathname, search]);
  useEffect(() => {
    const again = () => void reload.current();
    window.addEventListener(COUNTS_CHANGED, again);
    return () => window.removeEventListener(COUNTS_CHANGED, again);
  }, []);
  // The assistant applies to-dos too.
  useTasksChanged(() => void reload.current());

  return counts.data ? { todos: counts.data.todos, reviews: counts.data.reviews } : {};
}
