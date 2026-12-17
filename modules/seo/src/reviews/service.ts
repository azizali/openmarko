// A Location's Google reviews and the business's replies, through its linked Google Business Profile (`profile.manage`).
// Reviews are kept in the database (sync.ts) so the page pages, filters and searches there; a reply or its removal goes
// out to Google under the business's name at once, is written to the kept review, and the Activity log says who did it.
// Drafted replies are kept (review_drafts) until they are sent or discarded: one at a time, or for many reviews at once,
// then sent together after a person has read them. With Auto-apply for `seo.reply`, each read of new reviews drafts
// replies to them on its own (checks/jobs.ts), and (when it is On) posts the ones to 4 and 5 star reviews (autoReply, ADR 0043).

import { and, asc, count, desc, eq, inArray, isNotNull, isNull, sql } from "drizzle-orm";
import { logActivity, notFound, type AppContext } from "@app/kernel";
import { autoApplyFor } from "@app/automation";
import { invoke, type Review } from "@app/integrations";
import type { LocationRow } from "../locations/service";
import { readProfile } from "../profile/service";
import { profileLinks, reviewDrafts, reviews } from "../schema";
import { suggestReply, type Business, type By } from "./draft";
import { orderBy, where, type ReviewFilter, type ReviewSort } from "./query";
import { checkReply } from "./reply";
import { linkedProfile, syncReviews } from "./sync";

/** A review as the page reads it: Google's own address for it never leaves the server. */
export type ReviewView = {
  id: string;
  reviewer: string;
  anonymous: boolean;
  stars: number;
  comment: string | null;
  createdAt: Date;
  /** `auto`: the app posted it on its own, not a person. */
  reply: { comment: string; updatedAt: Date; auto: boolean } | null;
  /** A drafted reply waiting to be read and sent: only on a review with no reply. */
  draft: { text: string; by: By } | null;
};

/** What the filters' tabs and chips say, over every kept review (not narrowed by the other filters). */
export type ReviewCounts = { all: number; open: number; replied: number; drafted: number; byStars: Record<1 | 2 | 3 | 4 | 5, number> };

export type ReviewsView =
  | { linked: false }
  | {
      linked: true;
      /** The profile's own average and total over all its reviews, as Google last said. */
      average: number | null;
      total: number;
      syncedAt: Date;
      /** Set when Google couldn't be read just now: what's shown is what was kept. */
      syncError: string | null;
      /** What Auto-apply lets the app do with new reviews (autoReply): `on` posts some replies with nobody pressing Post. */
      autoReply: "off" | "ask" | "on";
      counts: ReviewCounts;
      /** How many reviews match the filters, and the page of them shown. */
      matching: number;
      page: number;
      pages: number;
      pageSize: number;
      reviews: ReviewView[];
    };

export type ReviewQuery = {
  filter: ReviewFilter;
  sort: ReviewSort;
  page: number;
  pageSize: number;
  /** Read every review from Google again, not only what changed. */
  refresh?: boolean;
};

/** A fresh sync is trusted this long, so moving between pages never waits on Google. */
const FRESH_MS = 60_000;

const draftsOf = async (ctx: AppContext, locationId: string, ids: string[]) =>
  new Map(
    ids.length
      ? (
          await ctx.db
            .select()
            .from(reviewDrafts)
            .where(and(eq(reviewDrafts.locationId, locationId), inArray(reviewDrafts.reviewId, ids)))
        ).map((d) => [d.reviewId, { text: d.body, by: d.by as By }])
      : [],
  );

export async function reviewCounts(ctx: AppContext, locationId: string): Promise<ReviewCounts> {
  const rows = await ctx.db
    .select({ stars: reviews.stars, n: count(), open: sql<number>`count(*) filter (where ${reviews.replyComment} is null)::int` })
    .from(reviews)
    .where(eq(reviews.locationId, locationId))
    .groupBy(reviews.stars);
  const [d] = await ctx.db
    .select({ n: count() })
    .from(reviewDrafts)
    .innerJoin(reviews, and(eq(reviews.locationId, reviewDrafts.locationId), eq(reviews.reviewId, reviewDrafts.reviewId)))
    .where(and(eq(reviewDrafts.locationId, locationId), isNull(reviews.replyComment)));
  const byStars = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
  let all = 0;
  let open = 0;
  for (const r of rows) {
    byStars[r.stars as 1] = r.n;
    all += r.n;
    open += r.open;
  }
  return { all, open, replied: all - open, drafted: d?.n ?? 0, byStars };
}

/**
 * One page of the kept reviews, newest first unless asked otherwise. The kept reviews are brought up to date first when
 * the last sync is more than a minute old (a page usually costs one call to Google, or none); with no sync yet, or on
 * `refresh`, all of them are read. If Google can't be read, what was kept is shown with `syncError`.
 */
export async function listReviews(ctx: AppContext, l: LocationRow, q: ReviewQuery): Promise<ReviewsView> {
  if (!l.profile) return { linked: false };
  let syncError: string | null = null;
  await syncReviews(ctx, l, { full: q.refresh, maxAgeMs: FRESH_MS }).catch((err) => {
    syncError = err instanceof Error ? err.message : "Google could not be read.";
  });
  const [sync] = await ctx.db.select().from(profileLinks).where(eq(profileLinks.locationId, l.id));
  // Nothing kept and nothing read: say why instead of showing an empty list as if there were no reviews.
  if (!sync?.reviewsSyncedAt) throw new Error(syncError ?? "Google could not be read.");
  const f = where(l.id, q.filter);
  const [m] = await ctx.db.select({ n: count() }).from(reviews).where(f);
  const matching = m?.n ?? 0;
  const pages = Math.max(1, Math.ceil(matching / q.pageSize));
  const page = Math.min(Math.max(1, q.page), pages);
  const rows = await ctx.db
    .select()
    .from(reviews)
    .where(f)
    .orderBy(...orderBy(q.sort))
    .limit(q.pageSize)
    .offset((page - 1) * q.pageSize);
  const drafts = await draftsOf(
    ctx,
    l.id,
    rows.filter((r) => !r.replyComment).map((r) => r.reviewId),
  );
  return {
    linked: true,
    average: sync.average,
    total: sync.total,
    syncedAt: sync.reviewsSyncedAt,
    syncError,
    autoReply: await autoApplyFor(ctx, l.organizationId, REPLY_ACTION),
    counts: await reviewCounts(ctx, l.id),
    matching,
    page,
    pages,
    pageSize: q.pageSize,
    reviews: rows.map((r) => ({
      id: r.reviewId,
      reviewer: r.reviewer,
      anonymous: r.anonymous,
      stars: r.stars,
      comment: r.comment,
      createdAt: r.createdAt,
      reply: r.replyComment ? { comment: r.replyComment, updatedAt: r.replyUpdatedAt ?? r.createdAt, auto: r.replyAuto } : null,
      draft: r.replyComment ? null : (drafts.get(r.reviewId) ?? null),
    })),
  };
}

/** What the reviews to-do says: how many kept reviews wait for a reply, and which. Null before the first sync. */
export async function reviewFacts(
  ctx: AppContext,
  locationId: string,
): Promise<{ total: number; unanswered: number; low: number; oldest: Date | null; newestId: string | null } | null> {
  const [sync] = await ctx.db
    .select({ at: profileLinks.reviewsSyncedAt })
    .from(profileLinks)
    .where(eq(profileLinks.locationId, locationId));
  if (!sync?.at) return null;
  const [r] = await ctx.db
    .select({
      total: count(),
      unanswered: sql<number>`count(*) filter (where ${reviews.replyComment} is null)::int`,
      low: sql<number>`count(*) filter (where ${reviews.replyComment} is null and ${reviews.stars} <= 2)::int`,
      oldest: sql<Date | null>`min(${reviews.createdAt}) filter (where ${reviews.replyComment} is null)`,
    })
    .from(reviews)
    .where(eq(reviews.locationId, locationId));
  const [newest] = await ctx.db
    .select({ id: reviews.reviewId })
    .from(reviews)
    .where(and(eq(reviews.locationId, locationId), isNull(reviews.replyComment)))
    .orderBy(desc(reviews.createdAt), asc(reviews.reviewId))
    .limit(1);
  return {
    total: r?.total ?? 0,
    unanswered: r?.unanswered ?? 0,
    low: r?.low ?? 0,
    oldest: r?.oldest ? new Date(r.oldest) : null,
    newestId: newest?.id ?? null,
  };
}

/** The ids of the reviews a filter means that have no reply and either have a draft or don't: what a batch acts on. */
export async function reviewIds(ctx: AppContext, l: LocationRow, filter: ReviewFilter, want: "drafted" | "undrafted"): Promise<string[]> {
  const rows = await ctx.db
    .select({ id: reviews.reviewId })
    .from(reviews)
    .where(where(l.id, { ...filter, reply: filter.reply === "drafted" ? "drafted" : "open" }))
    .orderBy(...orderBy("newest"))
    .limit(1000);
  const have = await draftsOf(
    ctx,
    l.id,
    rows.map((r) => r.id),
  );
  return rows.map((r) => r.id).filter((id) => have.has(id) === (want === "drafted"));
}

type Kept = typeof reviews.$inferSelect;

/** One of the Location's kept reviews by id. */
export async function reviewOf(ctx: AppContext, l: LocationRow, id: string): Promise<Kept> {
  const [row] = await ctx.db
    .select()
    .from(reviews)
    .where(and(eq(reviews.locationId, l.id), eq(reviews.reviewId, id)));
  if (!row) throw notFound("That review");
  return row;
}

const asReview = (r: Kept): Review => ({
  name: r.name,
  reviewer: r.reviewer,
  anonymous: r.anonymous,
  stars: r.stars as Review["stars"],
  comment: r.comment,
  createdAt: r.createdAt.toISOString(),
  updatedAt: r.updatedAt.toISOString(),
  reply: r.replyComment ? { comment: r.replyComment, updatedAt: (r.replyUpdatedAt ?? r.createdAt).toISOString() } : null,
});

/** `by` null with `system`: the app did it on its own. */
const log = (ctx: AppContext, l: LocationRow, by: string | null, summary: string, actorType: "member" | "system" = "member") =>
  ctx.db.transaction((tx) =>
    logActivity(tx, {
      organizationId: l.organizationId,
      actorType,
      actorId: by,
      action: "seo.publish",
      resourceType: "seo_location",
      resourceId: l.id,
      summary,
    }),
  );

/** What a reply can draw on about the business, read once for however many drafts are written. */
async function businessOf(ctx: AppContext, l: LocationRow): Promise<Business> {
  const profile = await readProfile(ctx, l);
  // The replies the business has already posted, newest first: the voice to match.
  const voice = await ctx.db
    .select({ comment: reviews.replyComment })
    .from(reviews)
    .where(and(eq(reviews.locationId, l.id), isNotNull(reviews.replyComment)))
    .orderBy(desc(reviews.replyUpdatedAt))
    .limit(3);
  return {
    name: l.name,
    phone: profile?.phone ?? null,
    category: profile?.primaryCategory ?? null,
    city: l.city,
    services: [...new Set([...l.services, ...(profile?.services.map((s) => s.label) ?? [])])],
    about: profile?.description ?? null,
    voice: voice.flatMap((v) => (v.comment ? [v.comment] : [])),
  };
}

const keep = (ctx: AppContext, l: LocationRow, reviewId: string, d: { text: string; by: By }) =>
  ctx.db
    .insert(reviewDrafts)
    .values({ locationId: l.id, organizationId: l.organizationId, reviewId, body: d.text, by: d.by })
    .onConflictDoUpdate({
      target: [reviewDrafts.locationId, reviewDrafts.reviewId],
      set: { body: d.text, by: d.by, createdAt: new Date() },
    });

/**
 * A draft reply to one review, and who wrote it. It draws on the business (what it is, where, what it offers), on how it
 * has replied to other reviews, and on a note from the person replying. It is kept until sent or discarded.
 */
export async function draftReply(ctx: AppContext, l: LocationRow, id: string, note?: string) {
  const review = await reviewOf(ctx, l, id);
  const out = await suggestReply(ctx, l.organizationId, await businessOf(ctx, l), asReview(review), { note });
  await keep(ctx, l, id, out);
  return out;
}

/** Most drafts written in one call, so a call stays short and a person sees progress. */
export const DRAFT_BATCH = 25;
/** Drafts written at the same time. */
const DRAFT_PARALLEL = 4;

/**
 * Drafts replies for these reviews (up to a batch; ones with a reply or a draft already are left). `plain` counts the
 * drafts written with plain wording because no AI model answered (none set up, or the Plan's allowance is used up).
 */
export async function draftMany(ctx: AppContext, l: LocationRow, ids: string[]): Promise<{ drafted: number; plain: number }> {
  const rows = await ctx.db
    .select()
    .from(reviews)
    .where(and(eq(reviews.locationId, l.id), isNull(reviews.replyComment), inArray(reviews.reviewId, ids.slice(0, DRAFT_BATCH))));
  const have = await draftsOf(
    ctx,
    l.id,
    rows.map((r) => r.reviewId),
  );
  const batch = rows.filter((r) => !have.has(r.reviewId));
  if (!batch.length) return { drafted: 0, plain: 0 };
  const business = await businessOf(ctx, l);
  let plain = 0;
  for (let i = 0; i < batch.length; i += DRAFT_PARALLEL)
    await Promise.all(
      batch.slice(i, i + DRAFT_PARALLEL).map(async (r) => {
        const out = await suggestReply(ctx, l.organizationId, business, asReview(r));
        if (out.by === "template") plain++;
        await keep(ctx, l, r.reviewId, out);
      }),
    );
  return { drafted: batch.length, plain };
}

/** Throws a draft away. */
export async function discardDraft(ctx: AppContext, l: LocationRow, id: string): Promise<void> {
  await ctx.db.delete(reviewDrafts).where(and(eq(reviewDrafts.locationId, l.id), eq(reviewDrafts.reviewId, id)));
}

/** Sends the reply to Google, then keeps it on the review and drops its draft. `auto`: no person read it first. */
async function post(ctx: AppContext, l: LocationRow, review: Kept, comment: string, auto = false): Promise<void> {
  const g = linkedProfile(l);
  await invoke(ctx, l.organizationId, "profile.manage", { op: "reply", review: review.name, comment }, { connectionId: g.connectionId });
  await ctx.db
    .update(reviews)
    .set({ replyComment: comment, replyUpdatedAt: new Date(), replyAuto: auto })
    .where(and(eq(reviews.locationId, l.id), eq(reviews.reviewId, review.reviewId)));
  await discardDraft(ctx, l, review.reviewId);
}

/** Posts the reply, or replaces the one the review has. `auto` only for putting back a reply the app had posted itself. */
export async function replyToReview(
  ctx: AppContext,
  l: LocationRow,
  by: string | null,
  id: string,
  comment: string,
  auto = false,
): Promise<void> {
  const text = checkReply(comment);
  const review = await reviewOf(ctx, l, id);
  await post(ctx, l, review, text, auto);
  await log(
    ctx,
    l,
    by,
    `${review.replyComment ? "Changed the reply to" : "Replied to"} a ${review.stars}-star review on ${l.name}'s Google Business Profile`,
  );
}

/** Most drafts sent in one call. */
export const SEND_BATCH = 25;

/**
 * Sends the drafts kept for these reviews (up to a batch), exactly as kept: a person has read them on the page. One that
 * can't be sent (someone replied on Google meanwhile, or Google refuses) is reported and left, and the rest still go.
 * Activity records the batch once.
 */
export async function sendDrafts(
  ctx: AppContext,
  l: LocationRow,
  by: string | null,
  ids: string[],
): Promise<{ sent: number; failed: { id: string; message: string }[] }> {
  const rows = await ctx.db
    .select({ review: reviews, body: reviewDrafts.body })
    .from(reviewDrafts)
    .innerJoin(reviews, and(eq(reviews.locationId, reviewDrafts.locationId), eq(reviews.reviewId, reviewDrafts.reviewId)))
    .where(and(eq(reviewDrafts.locationId, l.id), inArray(reviewDrafts.reviewId, ids.slice(0, SEND_BATCH))));
  const failed: { id: string; message: string }[] = [];
  let sent = 0;
  for (const { review, body } of rows) {
    if (review.replyComment) {
      failed.push({ id: review.reviewId, message: "It already has a reply." });
      await discardDraft(ctx, l, review.reviewId);
      continue;
    }
    try {
      await post(ctx, l, review, checkReply(body));
      sent++;
    } catch (err) {
      failed.push({ id: review.reviewId, message: err instanceof Error ? err.message : "It could not be sent." });
    }
  }
  if (sent)
    await log(ctx, l, by, `Replied to ${sent} ${sent === 1 ? "review" : "reviews"} on ${l.name}'s Google Business Profile, from drafts`);
  return { sent, failed };
}

/** Takes the reply down; the review stays. */
export async function removeReply(ctx: AppContext, l: LocationRow, by: string | null, id: string): Promise<void> {
  const review = await reviewOf(ctx, l, id);
  const g = linkedProfile(l);
  await invoke(ctx, l.organizationId, "profile.manage", { op: "deleteReply", review: review.name }, { connectionId: g.connectionId });
  await ctx.db
    .update(reviews)
    .set({ replyComment: null, replyUpdatedAt: null, replyAuto: false })
    .where(and(eq(reviews.locationId, l.id), eq(reviews.reviewId, id)));
  await log(ctx, l, by, `Removed the reply to a ${review.stars}-star review on ${l.name}'s Google Business Profile`);
}

// ---------- On its own (ADR 0043) ----------

/** The Auto-apply action for replies: Off does nothing, Ask me first drafts, Auto-apply also posts to happy reviews. */
export const REPLY_ACTION = "seo.reply";
/** Most reviews answered in one run: a business switching it on doesn't answer a year of reviews at once. */
export const AUTO_BATCH = 10;
/** Only reviews this new are answered alone: an old one answered out of nowhere reads as a machine. */
export const AUTO_DAYS = 30;
/** A reply goes out alone only to a review with at least this many stars: an unhappy customer is answered by a person. */
export const AUTO_STARS = 4;

/** A reply fit to go out unread: nothing that points anywhere else. A draft that fails waits for a person. */
const safeUnread = (text: string) => !/https?:|www\.|@\S+\.\S/i.test(text);

/**
 * Answers new reviews without being asked, as far as Auto-apply for `seo.reply` allows. For each of the newest reviews
 * of the last month with no reply and no draft (a draft is someone's to read), a reply is drafted. With Auto-apply On,
 * one a model wrote for a 4 or 5 star review is posted at once; every other draft (a lower rating, plain wording, a
 * reply with a link in it, or Ask me first) is kept under Drafts ready. Activity records what was posted, once.
 */
export async function autoReply(ctx: AppContext, l: LocationRow): Promise<{ posted: number; drafted: number }> {
  const none = { posted: 0, drafted: 0 };
  if (!l.profile) return none;
  const level = await autoApplyFor(ctx, l.organizationId, REPLY_ACTION);
  if (level === "off") return none;
  const rows = await ctx.db
    .select({ review: reviews })
    .from(reviews)
    .leftJoin(reviewDrafts, and(eq(reviewDrafts.locationId, reviews.locationId), eq(reviewDrafts.reviewId, reviews.reviewId)))
    .where(
      and(
        eq(reviews.locationId, l.id),
        isNull(reviews.replyComment),
        isNull(reviewDrafts.reviewId),
        sql`${reviews.createdAt} >= now() - interval '${sql.raw(String(AUTO_DAYS))} days'`,
      ),
    )
    .orderBy(desc(reviews.createdAt))
    .limit(AUTO_BATCH);
  if (!rows.length) return none;
  const business = await businessOf(ctx, l);
  let posted = 0;
  let drafted = 0;
  for (const { review } of rows) {
    const out = await suggestReply(ctx, l.organizationId, business, asReview(review));
    const alone = level === "on" && review.stars >= AUTO_STARS && out.by === "model" && safeUnread(out.text);
    if (alone) {
      try {
        await post(ctx, l, review, out.text, true);
        posted++;
        continue;
      } catch (err) {
        // Google refused, or someone replied meanwhile: the draft is kept for a person.
        console.error(`seo.reply ${l.id}:`, err);
      }
    }
    await keep(ctx, l, review.reviewId, out);
    drafted++;
  }
  if (posted)
    await log(
      ctx,
      l,
      null,
      `Replied to ${posted} ${posted === 1 ? "review" : "reviews"} on ${l.name}'s Google Business Profile, on its own (Auto-apply)`,
      "system",
    );
  return { posted, drafted };
}
