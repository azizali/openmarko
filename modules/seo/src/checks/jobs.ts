// The worker's SEO jobs:
//   seo.check          a check cycle for one Location: from its schedule (automation.tick starts the Run), or queued
//                      when keywords or questions are added (scoped to just those)
//   seo.collect        gathers one check's results: after posting, and on the provider's pingback
//   seo.collect-due    every minute: anything still waiting (the fallback, and how development works)
//   seo.profile-sync   daily: calls, clicks and views from each linked Google Business Profile (Google gives them two or
//                      three days late, so more often brings nothing), and last month's searches until they're held
//   seo.reviews-sync   daily: every review again, to the end; asks Google again for notices of new ones (reviews/notices.ts)
//   seo.reviews-new    one Location's new reviews, answered as far as Auto-apply allows: on Google's notice, or hourly
//   seo.reviews-poll   hourly, only without Google's notices (no GOOGLE_PUBSUB_TOPIC): seo.reviews-new for each Location
//   seo.prune          daily: drops raw results older than 30 days
// Every job checks the feature is on for the Organization before doing work.

import { and, eq, isNotNull, sql } from "drizzle-orm";
import type { AppContext, JobDefinition } from "@app/kernel";
import { finishRun } from "@app/automation";
import { featureOn } from "@app/features";
import { FEATURE } from "../access";
import { syncProfileMetrics } from "../profile/service";
import { linkedWebsites, syncSearchConsole } from "../search-console/service";
import { locations } from "../schema";
import { autoReply } from "../reviews/service";
import { REVIEWS_NEW_JOB, watchReviews } from "../reviews/notices";
import { syncReviews } from "../reviews/sync";
import type { LocationRow } from "../locations/service";
import { generateTodos, refreshReviewReplies } from "../todos/generate";
import { CHECK_JOB } from "../locations/service";
import { collectCheck, dueChecks, pruneRaw } from "./collect";
import { COLLECT_JOB, startCycle, type CycleScope } from "./cycle";

/** Checks what was just added to an active Location, without waiting for its next scheduled check. */
export async function queueScopedCheck(ctx: AppContext, orgId: string, locationId: string, scope: CycleScope): Promise<void> {
  if (!scope.keywordIds?.length && !scope.questionIds?.length) return;
  const [l] = await ctx.db.select({ status: locations.status }).from(locations).where(eq(locations.id, locationId));
  if (l?.status !== "active") return;
  await ctx.enqueue?.(CHECK_JOB, { organizationId: orgId, targetId: locationId, scope, trigger: "event" }, { organizationId: orgId });
}

export const checkJob = (ctx: AppContext): JobDefinition => ({
  name: CHECK_JOB,
  perOrganization: true,
  retry: { limit: 2, delaySeconds: 60 },
  run: async (data) => {
    const orgId = String(data.organizationId ?? "");
    const locationId = String(data.targetId ?? "");
    const runId = data.runId ? String(data.runId) : null;
    if (!orgId || !locationId) return;
    const [l] = await ctx.db
      .select({ status: locations.status })
      .from(locations)
      .where(and(eq(locations.id, locationId), eq(locations.organizationId, orgId)));
    const reason = !l
      ? "The location was removed."
      : l.status !== "active"
        ? "The location's checks are paused."
        : !(await featureOn(ctx, orgId, FEATURE))
          ? "SEO is off."
          : null;
    if (reason) {
      if (runId) await finishRun(ctx, runId, { error: reason });
      return;
    }
    await startCycle(ctx, orgId, locationId, {
      queue: data.queue === "priority" ? "priority" : "standard",
      runId,
      scope: (data.scope as CycleScope | undefined) ?? undefined,
      trigger: data.trigger === "event" ? "event" : "scheduled",
    });
  },
});

export const collectJob = (ctx: AppContext): JobDefinition => ({
  name: COLLECT_JOB,
  retry: { limit: 3, delaySeconds: 30 },
  run: async (data) => {
    if (data.checkId) await collectCheck(ctx, String(data.checkId), data.task ? String(data.task) : undefined);
  },
});

export const collectDueJob = (ctx: AppContext): JobDefinition => ({
  name: "seo.collect-due",
  cron: "* * * * *",
  run: async (_data, { enqueue }) => {
    for (const checkId of await dueChecks(ctx)) await enqueue(COLLECT_JOB, { checkId });
  },
});

/** Active Locations linked to a Google Business Profile, in Organizations with SEO on. */
async function linkedLocations(ctx: AppContext): Promise<LocationRow[]> {
  const linked = await ctx.db
    .select()
    .from(locations)
    .where(and(eq(locations.status, "active"), isNotNull(locations.gbpLocationName)));
  const on: LocationRow[] = [];
  for (const l of linked) if (await featureOn(ctx, l.organizationId, FEATURE)) on.push(l);
  return on;
}

/**
 * Reads a Location's reviews (`full`: to the end), answers new ones as far as Auto-apply allows, and updates the to-do.
 * One run per Location at a time, across workers: Google's notices come in bursts and meet the hourly and daily runs,
 * and two at once would each answer the same new review. A run that has to wait then reads what came in meanwhile.
 */
async function catchUpReviews(ctx: AppContext, l: LocationRow, full: boolean): Promise<void> {
  await ctx.db.transaction(async (tx) => {
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${`seo.reviews:${l.id}`}))`);
    await syncReviews(ctx, l, { full });
    await autoReply(ctx, l).catch((err) => console.error(`seo reviews: replies ${l.id}:`, err));
    await refreshReviewReplies(ctx, l);
  });
}

export const profileSyncJob = (ctx: AppContext): JobDefinition => ({
  name: "seo.profile-sync",
  cron: "0 7 * * *",
  run: async () => {
    for (const l of await linkedLocations(ctx))
      await syncProfileMetrics(ctx, l).catch((err) => console.error(`seo.profile-sync ${l.id}:`, err));
  },
});

/** Each linked website's last 28 days from Search Console, once a day: Google adds a day at a time, two or three days late. */
export const searchConsoleSyncJob = (ctx: AppContext): JobDefinition => ({
  name: "seo.search-console-sync",
  cron: "30 6 * * *",
  run: async () => {
    for (const w of await linkedWebsites(ctx))
      await syncSearchConsole(ctx, w).catch((err) => console.error(`seo.search-console-sync ${w.id}:`, err));
  },
});

export const reviewsSyncJob = (ctx: AppContext): JobDefinition => ({
  name: "seo.reviews-sync",
  cron: "15 7 * * *",
  run: async () => {
    const watched = new Set<string>();
    for (const l of await linkedLocations(ctx)) {
      // Every review again, to the end: what changed on Google without moving up its list, what was deleted.
      await catchUpReviews(ctx, l, true).catch((err) => console.error(`seo.reviews-sync ${l.id}:`, err));
      // Google's notices are set per account: once a day each, in case they were turned off at Google.
      const account = `${l.gbpConnectionId}|${l.gbpLocationName!.slice(0, l.gbpLocationName!.indexOf("/locations/"))}`;
      if (l.gbpConnectionId && !watched.has(account)) {
        watched.add(account);
        await watchReviews(ctx, l.organizationId, l.gbpConnectionId, l.gbpLocationName!).catch((err) =>
          console.error(`seo.reviews-sync notices ${l.id}:`, err),
        );
      }
    }
  },
});

export const reviewsNewJob = (ctx: AppContext): JobDefinition => ({
  name: REVIEWS_NEW_JOB,
  retry: { limit: 2, delaySeconds: 60 },
  run: async (data) => {
    const [l] = await ctx.db
      .select()
      .from(locations)
      .where(eq(locations.id, String(data.locationId ?? "")));
    if (!l || l.status !== "active" || !l.gbpLocationName || !(await featureOn(ctx, l.organizationId, FEATURE))) return;
    await catchUpReviews(ctx, l, false);
  },
});

export const reviewsPollJob = (ctx: AppContext): JobDefinition => ({
  name: "seo.reviews-poll",
  cron: "0 * * * *",
  run: async (_data, { enqueue }) => {
    if (ctx.cfg.googleNotices) return;
    for (const l of await linkedLocations(ctx)) await enqueue(REVIEWS_NEW_JOB, { locationId: l.id }, { organizationId: l.organizationId });
  },
});

/**
 * The plays over the latest results, once a day, for every active business: a play added or changed reaches each one
 * within a day, without waiting for its next check or paying for one. Each check cycle runs them too, when it ends.
 */
export const playsDailyJob = (ctx: AppContext): JobDefinition => ({
  name: "seo.plays-daily",
  cron: "30 7 * * *",
  run: async () => {
    const active = await ctx.db.select().from(locations).where(eq(locations.status, "active"));
    for (const l of active) {
      if (!(await featureOn(ctx, l.organizationId, FEATURE))) continue;
      await generateTodos(ctx, l.organizationId, l.id).catch((err) => console.error(`seo.plays-daily ${l.id}:`, err));
    }
  },
});

export const pruneJob = (ctx: AppContext): JobDefinition => ({
  name: "seo.prune",
  cron: "30 3 * * *",
  run: async () => pruneRaw(ctx),
});
