// Which kept reviews a request means: the filters and order the Reviews page offers, as SQL. The same filter chooses
// what is listed, what "Draft N replies" drafts and what "Post N drafted replies" posts.

import { and, asc, desc, eq, gte, ilike, inArray, isNotNull, isNull, or, type SQL } from "drizzle-orm";
import { reviews } from "../schema";

export type ReviewFilter = {
  /** No reply, replied, or both. */
  reply: "open" | "replied" | "all";
  /** Any of these star ratings; none means every rating. */
  stars: number[];
  /** Left in the last this many days; null for any time. */
  sinceDays: number | null;
  /** Words in the reviewer's name, the review or the reply. */
  q: string;
};

export type ReviewSort = "newest" | "oldest" | "lowest" | "highest";

export const noFilter: ReviewFilter = { reply: "all", stars: [], sinceDays: null, q: "" };

/** `%` and `_` in what a person typed mean themselves. */
const like = (q: string) => `%${q.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;

export function where(locationId: string, f: ReviewFilter): SQL {
  const q = f.q.trim().slice(0, 100);
  return and(
    eq(reviews.locationId, locationId),
    f.reply === "open" ? isNull(reviews.replyComment) : f.reply === "replied" ? isNotNull(reviews.replyComment) : undefined,
    f.stars.length ? inArray(reviews.stars, f.stars) : undefined,
    f.sinceDays ? gte(reviews.createdAt, new Date(Date.now() - f.sinceDays * 86_400_000)) : undefined,
    q ? or(ilike(reviews.reviewer, like(q)), ilike(reviews.comment, like(q)), ilike(reviews.replyComment, like(q))) : undefined,
  )!;
}

/** The order asked for; a tie falls to the newest, then to the id so a page never shows a review twice. */
export function orderBy(sort: ReviewSort): SQL[] {
  const newest = [desc(reviews.createdAt), asc(reviews.reviewId)];
  return sort === "oldest"
    ? [asc(reviews.createdAt), asc(reviews.reviewId)]
    : sort === "lowest"
      ? [asc(reviews.stars), ...newest]
      : sort === "highest"
        ? [desc(reviews.stars), ...newest]
        : newest;
}
