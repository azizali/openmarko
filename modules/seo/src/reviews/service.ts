// A Location's Google reviews and the business's replies, through its linked Google Business Profile (`profile.manage`).
// Reviews are read from Google each time (nothing of them is kept here); a reply or its removal goes out under the
// business's name at once, and the Activity log says who did it. Drafted replies are kept (review_drafts) until they are
// sent or discarded: one at a time, or for many reviews at once, then sent together after a person has read them.

import { and, eq, inArray } from "drizzle-orm";
import { conflict, logActivity, notFound, type AppContext } from "@app/kernel";
import { invoke, type Review, type ReviewsPage } from "@app/integrations";
import type { LocationRow } from "../locations/service";
import { readProfile } from "../profile/service";
import { reviewDrafts } from "../schema";
import { suggestReply, type Business, type By } from "./draft";
import { checkReply } from "./reply";

/** A review as the page reads it: its id (the last part of Google's address for it) and nothing of Google's addressing. */
export type ReviewView = Omit<Review, "name"> & {
  id: string;
  /** A drafted reply waiting to be read and sent: only on a review with no reply. */
  draft: { text: string; by: By } | null;
};

export type ReviewsView =
  | { linked: false }
  | {
      linked: true;
      /** The profile's own average and total over all its reviews. */
      average: number | null;
      total: number;
      /** How many of the newest are listed here (a cap applies), how many of those have no reply, and how many of those have a draft. */
      shown: number;
      unanswered: number;
      drafted: number;
      reviews: ReviewView[];
    };

const idOf = (name: string) => name.slice(name.lastIndexOf("/") + 1);

const linked = (l: LocationRow) => {
  if (!l.gbpConnectionId || !l.gbpLocationName)
    throw conflict("Link this location's Google Business Profile first.", { needs: "profile.manage" });
  return { connectionId: l.gbpConnectionId, location: l.gbpLocationName };
};

async function readReviews(ctx: AppContext, l: LocationRow): Promise<ReviewsPage> {
  const g = linked(l);
  const out = await invoke<ReviewsPage>(
    ctx,
    l.organizationId,
    "profile.manage",
    { op: "reviews", location: g.location },
    { connectionId: g.connectionId },
  );
  return out.output;
}

/** The drafts kept for a Location, by review id. */
async function draftsOf(ctx: AppContext, l: LocationRow): Promise<Map<string, { text: string; by: By }>> {
  const rows = await ctx.db.select().from(reviewDrafts).where(eq(reviewDrafts.locationId, l.id));
  return new Map(rows.map((r) => [r.reviewId, { text: r.body, by: r.by as By }]));
}

/** The newest reviews, newest first. Not linked: say so, and the page offers the link. */
export async function listReviews(ctx: AppContext, l: LocationRow, page?: ReviewsPage): Promise<ReviewsView> {
  if (!l.gbpConnectionId || !l.gbpLocationName) return { linked: false };
  const read = page ?? (await readReviews(ctx, l));
  const drafts = await draftsOf(ctx, l);
  const reviews = read.reviews.map(({ name, ...r }) => ({
    ...r,
    id: idOf(name),
    draft: r.reply ? null : (drafts.get(idOf(name)) ?? null),
  }));
  return {
    linked: true,
    average: read.average,
    total: read.total,
    shown: reviews.length,
    unanswered: reviews.filter((r) => !r.reply).length,
    drafted: reviews.filter((r) => r.draft).length,
    reviews,
  };
}

/** One of the Location's reviews by id; the address sent to Google is built here, never taken from the caller. */
async function reviewOf(ctx: AppContext, l: LocationRow, id: string): Promise<Review> {
  const found = (await readReviews(ctx, l)).reviews.find((r) => idOf(r.name) === id);
  if (!found) throw notFound("That review");
  return found;
}

const log = (ctx: AppContext, l: LocationRow, by: string | null, summary: string) =>
  ctx.db.transaction((tx) =>
    logActivity(tx, {
      organizationId: l.organizationId,
      actorType: "member",
      actorId: by,
      action: "seo.publish",
      resourceType: "seo_location",
      resourceId: l.id,
      summary,
    }),
  );

/** What a reply can draw on about the business, read once for however many drafts are written. */
async function businessOf(ctx: AppContext, l: LocationRow, page: ReviewsPage): Promise<Business> {
  const profile = await readProfile(ctx, l);
  return {
    name: l.name,
    phone: profile?.phone ?? null,
    category: profile?.primaryCategory ?? null,
    city: l.city,
    services: [...new Set([...l.services, ...(profile?.services.map((s) => s.label) ?? [])])],
    about: profile?.description ?? null,
    // The replies the business has already posted, newest first: the voice to match.
    voice: page.reviews.flatMap((r) => (r.reply ? [r.reply.comment] : [])).slice(0, 3),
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
  const page = await readReviews(ctx, l);
  const review = page.reviews.find((r) => idOf(r.name) === id);
  if (!review) throw notFound("That review");
  const out = await suggestReply(ctx, l.organizationId, await businessOf(ctx, l, page), review, { note });
  await keep(ctx, l, id, out);
  return out;
}

/** Most drafts written in one call, so a call stays short and a person sees progress. */
const DRAFT_BATCH = 25;
/** Drafts written at the same time. */
const DRAFT_PARALLEL = 4;

/**
 * Drafts replies for reviews with no reply and no draft yet (those named in `ids`, or every one): up to a batch at a time,
 * newest first. `remaining` says how many are left, so the page can ask again. `plain` counts the drafts written with
 * plain wording because no AI model answered (none set up, or the Plan's allowance is used up).
 */
export async function draftMany(
  ctx: AppContext,
  l: LocationRow,
  ids?: string[],
): Promise<{ drafted: number; plain: number; remaining: number }> {
  const page = await readReviews(ctx, l);
  const have = await draftsOf(ctx, l);
  const wanted = ids ? new Set(ids) : null;
  const todo = page.reviews
    .filter((r) => !r.reply && !have.has(idOf(r.name)) && (!wanted || wanted.has(idOf(r.name))))
    .toSorted((a, b) => b.createdAt.localeCompare(a.createdAt));
  const batch = todo.slice(0, DRAFT_BATCH);
  if (!batch.length) return { drafted: 0, plain: 0, remaining: 0 };
  const business = await businessOf(ctx, l, page);
  let plain = 0;
  for (let i = 0; i < batch.length; i += DRAFT_PARALLEL)
    await Promise.all(
      batch.slice(i, i + DRAFT_PARALLEL).map(async (r) => {
        const out = await suggestReply(ctx, l.organizationId, business, r);
        if (out.by === "template") plain++;
        await keep(ctx, l, idOf(r.name), out);
      }),
    );
  return { drafted: batch.length, plain, remaining: todo.length - batch.length };
}

/** Throws a draft away. */
export async function discardDraft(ctx: AppContext, l: LocationRow, id: string): Promise<void> {
  await ctx.db.delete(reviewDrafts).where(and(eq(reviewDrafts.locationId, l.id), eq(reviewDrafts.reviewId, id)));
}

/** Posts the reply, or replaces the one the review has. Its draft, if any, is done with. */
export async function replyToReview(ctx: AppContext, l: LocationRow, by: string | null, id: string, comment: string): Promise<void> {
  const text = checkReply(comment);
  const review = await reviewOf(ctx, l, id);
  const g = linked(l);
  await invoke(
    ctx,
    l.organizationId,
    "profile.manage",
    { op: "reply", review: review.name, comment: text },
    { connectionId: g.connectionId },
  );
  await discardDraft(ctx, l, id);
  await log(
    ctx,
    l,
    by,
    `${review.reply ? "Changed the reply to" : "Replied to"} a ${review.stars}-star review on ${l.name}'s Google Business Profile`,
  );
}

/** Most drafts sent in one call. */
export const SEND_BATCH = 25;

/**
 * Sends the drafts kept for these reviews, exactly as kept (a person has read them: they are on the page). One that can't
 * be sent (the review is gone, or someone replied on Google meanwhile) is reported and left, and the rest still go.
 * Activity records the batch once.
 */
export async function sendDrafts(
  ctx: AppContext,
  l: LocationRow,
  by: string | null,
  ids: string[],
): Promise<{ sent: number; failed: { id: string; message: string }[] }> {
  const page = await readReviews(ctx, l);
  const g = linked(l);
  const rows = await ctx.db
    .select()
    .from(reviewDrafts)
    .where(and(eq(reviewDrafts.locationId, l.id), inArray(reviewDrafts.reviewId, ids.slice(0, SEND_BATCH))));
  const byId = new Map(page.reviews.map((r) => [idOf(r.name), r]));
  const sent: string[] = [];
  const failed: { id: string; message: string }[] = [];
  for (const d of rows) {
    const review = byId.get(d.reviewId);
    if (!review || review.reply) {
      failed.push({ id: d.reviewId, message: review ? "It already has a reply." : "That review isn't on the profile any more." });
      if (review) await discardDraft(ctx, l, d.reviewId);
      continue;
    }
    try {
      await invoke(
        ctx,
        l.organizationId,
        "profile.manage",
        { op: "reply", review: review.name, comment: checkReply(d.body) },
        { connectionId: g.connectionId },
      );
      await discardDraft(ctx, l, d.reviewId);
      sent.push(d.reviewId);
    } catch (err) {
      failed.push({ id: d.reviewId, message: err instanceof Error ? err.message : "It could not be sent." });
    }
  }
  if (sent.length)
    await log(
      ctx,
      l,
      by,
      `Replied to ${sent.length} ${sent.length === 1 ? "review" : "reviews"} on ${l.name}'s Google Business Profile, from drafts`,
    );
  return { sent: sent.length, failed };
}

/** Takes the reply down; the review stays. */
export async function removeReply(ctx: AppContext, l: LocationRow, by: string | null, id: string): Promise<void> {
  const review = await reviewOf(ctx, l, id);
  const g = linked(l);
  await invoke(ctx, l.organizationId, "profile.manage", { op: "deleteReply", review: review.name }, { connectionId: g.connectionId });
  await log(ctx, l, by, `Removed the reply to a ${review.stars}-star review on ${l.name}'s Google Business Profile`);
}
