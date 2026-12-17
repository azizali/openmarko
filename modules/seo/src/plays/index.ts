// The plays: the known ways to get a business ranking better on Google. Each is one file here, with what the docs and
// the app say about it, which To-dos are its own, and how it decides what to suggest (types.ts). Adding a play is one
// file and one line below; `status` says how far it is. Plays not built yet are a roadmap in
// docs/features/seo/plays.md. run.ts runs them for a Location and stores what they suggest.

import type { Play, PlayMeta } from "./types";
import { play as backlinkGap } from "./backlink-gap";
import { play as brokenBacklinks } from "./broken-backlinks";
import { play as emergencyKeywords } from "./emergency-keywords";
import { play as fixWebsite } from "./fix-website";
import { play as getListed } from "./get-listed";
import { play as googlePosts } from "./google-posts";
import { play as internalLinks } from "./internal-links";
import { play as profileDescription } from "./profile-description";
import { play as reviewReplies } from "./review-replies";
import { play as serviceList } from "./service-list";
import { play as stealCategories } from "./steal-categories";
import { play as trackQuestions } from "./track-questions";
import { play as trackSearches } from "./track-searches";

export type { Play, PlayMeta, PlayStatus } from "./types";

/**
 * In the order they run and are shown. The emergency play runs before "track searches": both can suggest the same
 * search (same fingerprint), and the emergency one, which says why it matters now, is the one kept.
 */
export const allPlays: Play[] = [
  emergencyKeywords,
  trackSearches,
  trackQuestions,
  getListed,
  fixWebsite,
  stealCategories,
  serviceList,
  profileDescription,
  googlePosts,
  reviewReplies,
  internalLinks,
  backlinkGap,
  brokenBacklinks,
];

/** What the docs and the app read about each play. */
export const plays: PlayMeta[] = allPlays.map((p) => p.meta);

/** Which play made a To-do. Every kind has one, so the To-do list can group by play. To-dos don't store their play. */
export function playOf(kind: string, payload: unknown): string | null {
  return allPlays.find((p) => p.owns(kind, payload))?.meta.id ?? null;
}
