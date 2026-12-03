// Keeps a Location's Google reviews in the database (`seo.reviews`) so the Reviews page pages, filters and searches there
// instead of asking Google each time. Google lists reviews 50 at a time, most recently changed first, and says nothing
// about what changed, so a sync reads pages from the top:
//   incremental  stops at the first page where nothing differs from what's kept: the usual case, one call
//   full         reads to the end of Google's list (up to MAX_PAGES), then drops what it didn't see, so a review the
//                customer deleted disappears. The daily sync and "Refresh from Google" do this.
// A reply made on Google to an old review doesn't show in an incremental sync (Google orders by when the review changed,
// not the reply), which is what the full sync is for.

import { and, eq, inArray, lt, sql } from "drizzle-orm";
import { conflict, type AppContext } from "@app/kernel";
import { invoke, type ReviewsPage } from "@app/integrations";
import type { LocationRow } from "../locations/service";
import { reviewSync, reviews } from "../schema";

/** 50 reviews a page: this reads at most 1,000. */
const MAX_PAGES = 20;

/** The review's id: the last part of Google's address for it. */
export const idOf = (name: string) => name.slice(name.lastIndexOf("/") + 1);

/** The linked profile's connection and name, or a conflict that says to link it. */
export function linkedProfile(l: LocationRow) {
  if (!l.gbpConnectionId || !l.gbpLocationName)
    throw conflict("Link this location's Google Business Profile first.", { needs: "profile.manage" });
  return { connectionId: l.gbpConnectionId, location: l.gbpLocationName };
}

/** The value a row would have been given by the insert, for the update that follows a conflict. */
const sqlExcluded = (column: string) => sql.raw(`excluded."${column}"`);

const same = (a: Date | null, b: string | null | undefined) => (a ? a.getTime() === new Date(b ?? "").getTime() : !b);

/** Syncs that are running, so two people opening the page together make one set of calls. */
const running = new Map<string, Promise<void>>();

/**
 * Brings the kept reviews up to date. `maxAgeMs` skips the sync when one finished that recently; `full` reads to the end.
 * The first sync for a Location is always full.
 */
export function syncReviews(ctx: AppContext, l: LocationRow, opts: { full?: boolean; maxAgeMs?: number } = {}): Promise<void> {
  const key = `${l.id}:${opts.full ? "full" : "inc"}`;
  const now = running.get(key);
  if (now) return now;
  const job = run(ctx, l, opts).finally(() => running.delete(key));
  running.set(key, job);
  return job;
}

async function run(ctx: AppContext, l: LocationRow, opts: { full?: boolean; maxAgeMs?: number }): Promise<void> {
  const g = linkedProfile(l);
  const [state] = await ctx.db.select().from(reviewSync).where(eq(reviewSync.locationId, l.id));
  if (!opts.full && state && opts.maxAgeMs && Date.now() - state.syncedAt.getTime() < opts.maxAgeMs) return;
  const full = !!opts.full || !state?.fullAt;
  const started = new Date();
  let token: string | undefined;
  let average: number | null = state?.average ?? null;
  let total = state?.total ?? 0;
  let end = false;
  for (let page = 0; page < MAX_PAGES; page++) {
    const out = (
      await invoke<ReviewsPage>(
        ctx,
        l.organizationId,
        "profile.manage",
        { op: "reviews", location: g.location, pageToken: token },
        { connectionId: g.connectionId },
      )
    ).output;
    if (page === 0) {
      average = out.average;
      total = out.total;
    }
    const kept = new Map(
      (
        await ctx.db
          .select({ id: reviews.reviewId, updatedAt: reviews.updatedAt, replyUpdatedAt: reviews.replyUpdatedAt })
          .from(reviews)
          .where(and(eq(reviews.locationId, l.id), inArray(reviews.reviewId, out.reviews.map((r) => idOf(r.name)).concat("-"))))
      ).map((r) => [r.id, r]),
    );
    const unchanged =
      out.reviews.length > 0 &&
      out.reviews.every((r) => {
        const k = kept.get(idOf(r.name));
        return !!k && same(k.updatedAt, r.updatedAt) && same(k.replyUpdatedAt, r.reply?.updatedAt);
      });
    if (unchanged && !full) break;
    if (out.reviews.length)
      await ctx.db
        .insert(reviews)
        .values(
          out.reviews.map((r) => ({
            locationId: l.id,
            organizationId: l.organizationId,
            reviewId: idOf(r.name),
            name: r.name,
            reviewer: r.reviewer,
            anonymous: r.anonymous,
            stars: r.stars,
            comment: r.comment,
            createdAt: new Date(r.createdAt),
            updatedAt: new Date(r.updatedAt),
            replyComment: r.reply?.comment ?? null,
            replyUpdatedAt: r.reply ? new Date(r.reply.updatedAt) : null,
            seenAt: started,
          })),
        )
        .onConflictDoUpdate({
          target: [reviews.locationId, reviews.reviewId],
          set: {
            reviewer: sqlExcluded("reviewer"),
            anonymous: sqlExcluded("anonymous"),
            stars: sqlExcluded("stars"),
            comment: sqlExcluded("comment"),
            updatedAt: sqlExcluded("updated_at"),
            replyComment: sqlExcluded("reply_comment"),
            replyUpdatedAt: sqlExcluded("reply_updated_at"),
            // Never back: a sync that started earlier and writes later mustn't make a full sync running now drop it.
            seenAt: sql`greatest(${reviews.seenAt}, excluded.seen_at)`,
          },
        });
    if (!out.next) {
      end = true;
      break;
    }
    token = out.next;
  }
  // Read to the end: whatever wasn't seen is gone from Google.
  if (end) await ctx.db.delete(reviews).where(and(eq(reviews.locationId, l.id), lt(reviews.seenAt, started)));
  const values = { organizationId: l.organizationId, syncedAt: started, fullAt: end ? started : (state?.fullAt ?? null), average, total };
  await ctx.db
    .insert(reviewSync)
    .values({ locationId: l.id, ...values })
    .onConflictDoUpdate({ target: reviewSync.locationId, set: values });
}
