// Google's word that a review came in or changed, so new reviews are read (and answered, as far as Auto-apply allows)
// within a minute instead of waiting for a check. Google publishes to the app's Cloud Pub/Sub topic (GOOGLE_PUBSUB_TOPIC),
// whose push subscription calls `POST /api/v1/seo/google/notices?token=<GOOGLE_PUBSUB_TOKEN>`:
//   watch    asks Google to publish there for the profile's whole account: on linking a profile, and again with each
//            daily review sync (Google keeps one setting per account; setting it again changes nothing)
//   receive  turns a notice into `seo.reviews-new` for each Location linked to that profile
// Without the topic, `seo.reviews-poll` reads new reviews every hour instead (checks/jobs.ts).

import { eq, or, sql } from "drizzle-orm";
import { AppError, safeEqual, type AppContext } from "@app/kernel";
import { invoke } from "@app/integrations";
import { locations, profileLinks } from "../schema";

export const REVIEWS_NEW_JOB = "seo.reviews-new";

/** Asks Google to publish the profile's account's review notices to the app's topic. Nothing without one. */
export async function watchReviews(ctx: AppContext, orgId: string, connectionId: string, location: string): Promise<void> {
  const topic = ctx.cfg.googleNotices?.topic;
  if (!topic) return;
  await invoke(ctx, orgId, "profile.manage", { op: "notifications", location, topic }, { connectionId });
}

/** A Pub/Sub push: the message's `data` is the notice, base64-encoded JSON. */
export type PushBody = { message?: { data?: string; messageId?: string } };

/**
 * The profile a notice is about, as `locations/<id>`. Google documents the notice's fields only by their proto names
 * (`location_name`, `review_name`), so each spelling is accepted, and a name with or without its `accounts/<id>/`.
 * A notice with a type that isn't about reviews is ignored.
 */
export function noticeLocation(body: PushBody): string | null {
  if (!body.message?.data) return null;
  let n: Record<string, unknown>;
  try {
    n = JSON.parse(Buffer.from(body.message.data, "base64").toString("utf8"));
  } catch {
    return null;
  }
  if (!n || typeof n !== "object") return null;
  const type = n.type ?? n.notificationType ?? n.notification_type;
  if (typeof type === "string" && !type.includes("REVIEW")) return null;
  const pick = (...keys: string[]) => keys.map((k) => n[k]).find((v): v is string => typeof v === "string" && v !== "");
  const name = pick("locationName", "location_name", "location") ?? pick("reviewName", "review_name", "review");
  return name?.match(/(?:^|\/)(locations\/[^/]+)/)?.[1] ?? null;
}

/**
 * Takes a push from Google's Pub/Sub. Refused without the right token; anything else is acknowledged, even a notice for
 * a profile no Location links any more, so Pub/Sub doesn't send it again. Returns how many Locations were queued.
 */
export async function receiveNotice(ctx: AppContext, token: string | undefined, body: PushBody): Promise<number> {
  const want = ctx.cfg.googleNotices?.token;
  if (!want || !token || !safeEqual(token, want)) throw new AppError(401, "unauthorized", "Wrong or missing token.");
  const at = noticeLocation(body);
  if (!at) return 0;
  const linked = await ctx.db
    .select({ id: locations.id, organizationId: locations.organizationId, status: locations.status })
    .from(profileLinks)
    .innerJoin(locations, eq(locations.id, profileLinks.locationId))
    // Kept as `accounts/<id>/locations/<id>`; a location's id is Google's alone, so its end is enough.
    .where(or(eq(profileLinks.name, at), sql`right(${profileLinks.name}, ${at.length + 1}) = ${`/${at}`}`));
  let queued = 0;
  for (const l of linked) {
    if (l.status !== "active") continue;
    await ctx.enqueue?.(REVIEWS_NEW_JOB, { locationId: l.id }, { organizationId: l.organizationId });
    queued++;
  }
  return queued;
}
