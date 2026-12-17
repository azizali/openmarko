// What every play reads, gathered once per run: the Location, its website, its categories, the profile as Google has it
// now, the businesses ahead of it on the map, and what's already tracked.

import { and, eq } from "drizzle-orm";
import type { AppContext } from "@app/kernel";
import type { Profile } from "@app/integrations";
import { getLocation } from "../locations/service";
import { readProfile } from "../profile/service";
import { activeKeywords, activeQuestions, latestScans, standingsOf } from "../results/latest";
import { placeFacts } from "../catalog/place-details";
import { competitorOverrides, places, websites } from "../schema";
import type { Context, Rival } from "./types";

export const fmt = (n: number) => n.toLocaleString("en-US");

/** The categories the business lists: the linked profile's, else those kept on its place. */
export const categoriesOf = (profile: Profile | null, kept: string[] | undefined) =>
  profile ? [profile.primaryCategory, ...profile.additionalCategories].filter((x): x is string => !!x) : (kept ?? []);

/** The categories kept on the Location's own place, for when its profile can't be read. */
export async function placeCategories(ctx: AppContext, placeId: string | null): Promise<string[] | undefined> {
  if (!placeId) return undefined;
  const [own] = await ctx.db.select({ categories: places.categories }).from(places).where(eq(places.id, placeId));
  return own?.categories;
}

export async function gather(ctx: AppContext, orgId: string, locationId: string, runId: string | null = null): Promise<Context> {
  const l = await getLocation(ctx, orgId, locationId);
  const [site] = l.websiteId ? await ctx.db.select({ domain: websites.domain }).from(websites).where(eq(websites.id, l.websiteId)) : [];
  const profile = await readProfile(ctx, l).catch(() => null);
  const hidden = new Set(
    (
      await ctx.db
        .select({ placeId: competitorOverrides.placeId })
        .from(competitorOverrides)
        .where(and(eq(competitorOverrides.locationId, l.id), eq(competitorOverrides.action, "hidden")))
    ).map((r) => r.placeId),
  );
  const standings = await standingsOf(
    ctx.db,
    (await latestScans(ctx.db, l.id)).map((s) => s.id),
  );
  const bySpots = new Map<string, Rival>();
  for (const s of standings) {
    if (s.placeId === l.placeId || hidden.has(s.placeId)) continue;
    const r = bySpots.get(s.placeId) ?? {
      placeId: s.placeId,
      name: s.name,
      domain: s.domain,
      categories: s.categories,
      primaryCategory: s.primaryCategory,
      topics: [],
      spots: 0,
    };
    r.spots += s.top3Spots;
    bySpots.set(s.placeId, r);
  }
  const rivals = [...bySpots.values()].filter((r) => r.spots > 0).sort((a, b) => b.spots - a.spots);
  // The top three's whole profile: a map result shows a category or two, and nothing of what customers say.
  const facts = await placeFacts(
    ctx,
    l,
    rivals.slice(0, 3).map((r) => r.placeId),
  );
  for (const r of rivals.slice(0, 3)) {
    const f = facts.get(r.placeId);
    if (f) Object.assign(r, { categories: f.categories, primaryCategory: f.primaryCategory, topics: f.topics });
  }
  return {
    l,
    yourDomain: site?.domain ?? null,
    yourCategories: categoriesOf(profile, await placeCategories(ctx, l.placeId)),
    profile,
    rivals,
    trackedTerms: new Set((await activeKeywords(ctx.db, l.id)).map((k) => k.term)),
    trackedQuestions: new Set((await activeQuestions(ctx.db, l.id)).map((q) => q.text.toLowerCase())),
    runId,
  };
}
