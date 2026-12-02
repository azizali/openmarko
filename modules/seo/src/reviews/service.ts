// A Location's Google reviews and the business's replies, through its linked Google Business Profile (`profile.manage`).
// Read from Google each time (nothing is kept here); a reply or its removal goes out under the business's name at once,
// and the Activity log says who did it.

import { conflict, logActivity, notFound, type AppContext } from "@app/kernel";
import { invoke, type Review, type ReviewsPage } from "@app/integrations";
import type { LocationRow } from "../locations/service";
import { readProfile } from "../profile/service";
import { suggestReply } from "./draft";
import { checkReply } from "./reply";

/** A review as the page reads it: its id (the last part of Google's address for it) and nothing of Google's addressing. */
export type ReviewView = Omit<Review, "name"> & { id: string };

export type ReviewsView =
  | { linked: false }
  | {
      linked: true;
      /** The profile's own average and total over all its reviews. */
      average: number | null;
      total: number;
      /** How many of the newest are listed here (a cap applies), and how many of those have no reply. */
      shown: number;
      unanswered: number;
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

/** The newest reviews, newest first. Not linked: say so, and the page offers the link. */
export async function listReviews(ctx: AppContext, l: LocationRow): Promise<ReviewsView> {
  if (!l.gbpConnectionId || !l.gbpLocationName) return { linked: false };
  const page = await readReviews(ctx, l);
  const reviews = page.reviews.map(({ name, ...r }) => ({ ...r, id: idOf(name) }));
  return {
    linked: true,
    average: page.average,
    total: page.total,
    shown: reviews.length,
    unanswered: reviews.filter((r) => !r.reply).length,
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

/**
 * A draft reply to one review (nothing is sent), and who wrote it. It draws on the business (what it is, where, what it
 * offers), on how it has replied to other reviews, and on a note from the person replying.
 */
export async function draftReply(ctx: AppContext, l: LocationRow, id: string, note?: string) {
  const page = await readReviews(ctx, l);
  const review = page.reviews.find((r) => idOf(r.name) === id);
  if (!review) throw notFound("That review");
  const profile = await readProfile(ctx, l);
  const voice = page.reviews.flatMap((r) => (r.reply && r !== review ? [r.reply.comment] : [])).slice(0, 3);
  return suggestReply(
    ctx,
    l.organizationId,
    {
      name: l.name,
      phone: profile?.phone ?? null,
      category: profile?.primaryCategory ?? null,
      city: l.city,
      services: [...new Set([...l.services, ...(profile?.services.map((s) => s.label) ?? [])])],
      about: profile?.description ?? null,
      voice,
    },
    review,
    { note },
  );
}

/** Posts the reply, or replaces the one the review has. */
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
  await log(
    ctx,
    l,
    by,
    `${review.reply ? "Changed the reply to" : "Replied to"} a ${review.stars}-star review on ${l.name}'s Google Business Profile`,
  );
}

/** Takes the reply down; the review stays. */
export async function removeReply(ctx: AppContext, l: LocationRow, by: string | null, id: string): Promise<void> {
  const review = await reviewOf(ctx, l, id);
  const g = linked(l);
  await invoke(ctx, l.organizationId, "profile.manage", { op: "deleteReply", review: review.name }, { connectionId: g.connectionId });
  await log(ctx, l, by, `Removed the reply to a ${review.stars}-star review on ${l.name}'s Google Business Profile`);
}
