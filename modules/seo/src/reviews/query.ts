// Which kept reviews a request means: the filters and order the Reviews page offers, as SQL. The same filter chooses
// what is listed, what "Draft N replies" drafts and what "Post N drafted replies" posts.

import { and, asc, desc, eq, exists, gte, ilike, inArray, isNotNull, isNull, or, sql, type SQL } from "drizzle-orm";
import { reviewDrafts, reviews } from "../schema";

export type ReviewFilter = {
  /** No reply, no reply but a draft kept, replied, or all. */
  reply: "open" | "drafted" | "replied" | "all";
  /** Any of these star ratings; none means every rating. */
  stars: number[];
  /** Left in the last this many days; null for any time. */
  sinceDays: number | null;
  /** Words in the reviewer's name, the review or the reply. */
  q: string;
};

/** `attention`: reviews with no reply first, the unhappy ones (1 or 2 stars) before the rest, and those that have waited longest first. */
export type ReviewSort = "attention" | "newest" | "oldest" | "lowest" | "highest";

export const noFilter: ReviewFilter = { reply: "all", stars: [], sinceDays: null, q: "" };

/** `%` and `_` in what a person typed mean themselves. */
const like = (q: string) => `%${q.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;

export function where(locationId: string, f: ReviewFilter): SQL {
  const q = f.q.trim().slice(0, 100);
  return and(
    eq(reviews.locationId, locationId),
    f.reply === "open" || f.reply === "drafted"
      ? isNull(reviews.replyComment)
      : f.reply === "replied"
        ? isNotNull(reviews.replyComment)
        : undefined,
    f.reply === "drafted"
      ? exists(
          sql`(select 1 from ${reviewDrafts} where ${reviewDrafts.locationId} = ${reviews.locationId} and ${reviewDrafts.reviewId} = ${reviews.reviewId})`,
        )
      : undefined,
    f.stars.length ? inArray(reviews.stars, f.stars) : undefined,
    f.sinceDays ? gte(reviews.createdAt, new Date(Date.now() - f.sinceDays * 86_400_000)) : undefined,
    q ? or(ilike(reviews.reviewer, like(q)), ilike(reviews.comment, like(q)), ilike(reviews.replyComment, like(q))) : undefined,
  )!;
}

/** The order asked for; a tie falls to the newest, then to the id so a page never shows a review twice. */
export function orderBy(sort: ReviewSort): SQL[] {
  const newest = [desc(reviews.createdAt), asc(reviews.reviewId)];
  if (sort === "attention")
    return [
      sql`case when ${reviews.replyComment} is null then 0 else 1 end`,
      sql`case when ${reviews.replyComment} is null and ${reviews.stars} <= 2 then 0 else 1 end`,
      // Of those waiting, the longest first; the ones with a reply follow, newest first.
      sql`case when ${reviews.replyComment} is null then ${reviews.createdAt} end asc nulls last`,
      ...newest,
    ];
  return sort === "oldest"
    ? [asc(reviews.createdAt), asc(reviews.reviewId)]
    : sort === "lowest"
      ? [asc(reviews.stars), ...newest]
      : sort === "highest"
        ? [desc(reviews.stars), ...newest]
        : newest;
}
