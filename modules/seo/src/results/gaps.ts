// The few competitors that matter, and what they have that you don't. The short list is the businesses ahead of you
// most often across all three channels (Maps, Google search, AI answers) together, plus any added by hand; the rest
// stay on the full per-channel list. A gap is a number from their Google Business Profile that beats yours (reviews,
// new reviews a month, rating, categories, a website, a claimed profile), each with what to do about it. Everything is
// from the shared catalog and results already gathered: nothing here calls a provider.

import { inArray } from "drizzle-orm";
import type { AppContext } from "@app/kernel";
import { numbersOf, type PlaceNumbers } from "../catalog/places";
import { getLocation } from "../locations/service";
import { places } from "../schema";
import { channels, competitorsPage, type Channel } from "./competitors";

/** How many competitors the short list names before "and N more". */
export const TOP = 5;

export const gapKeys = ["reviews", "new_reviews", "rating", "categories", "website", "claimed"] as const;
export type GapKey = (typeof gapKeys)[number];

/**
 * One thing compared, theirs beside yours: as it reads (`them`, `you`) and, for a count, as numbers to draw it by
 * (`scale`, null for a yes or no). `missing` names the categories they list that you don't.
 */
export type Fact = {
  key: GapKey;
  label: string;
  them: string;
  you: string;
  scale: { them: number; you: number } | null;
  behind: boolean;
  missing: string[];
};

type Profile = { categories: string[]; domain: string | null; numbers: PlaceNumbers | undefined };

/** A place's id, as opposed to a site (`domain:…`) or a name an AI answer gave (`name:…`): only places have a profile. */
const isPlace = (id: string) => !id.startsWith("domain:") && !id.startsWith("name:");

const count = (n: number) => n.toLocaleString("en-US");
const yesNo = (b: boolean) => (b ? "Yes" : "No");

/** Their profile beside yours, fact by fact; a fact either side doesn't know is left out. */
export function compare(them: Profile, you: Profile, youHaveSite: boolean): Fact[] {
  const out: Fact[] = [];
  const t = them.numbers;
  const y = you.numbers;
  const num = (key: GapKey, label: string, a: number | null | undefined, b: number | null | undefined, show = count) => {
    if (a === null || a === undefined || b === null || b === undefined) return;
    out.push({ key, label, them: show(a), you: show(b), scale: { them: a, you: b }, behind: a > b, missing: [] });
  };
  num("reviews", "Reviews", t?.reviewCount, y?.reviewCount);
  num("new_reviews", "New reviews a month", t?.newReviewsPerMonth, y?.newReviewsPerMonth);
  num("rating", "Rating", t?.rating, y?.rating, (n) => n.toFixed(1));
  if (them.categories.length) {
    const mine = new Set(you.categories.map((c) => c.toLowerCase()));
    const missing = them.categories.filter((c) => !mine.has(c.toLowerCase()));
    out.push({
      key: "categories",
      label: "Categories",
      them: count(them.categories.length),
      you: count(you.categories.length),
      scale: { them: them.categories.length, you: you.categories.length },
      // Behind when they list one you don't, even with as many: it's the one they're found for.
      behind: missing.length > 0,
      missing,
    });
  }
  const theirSite = !!them.domain;
  if (theirSite || youHaveSite)
    out.push({
      key: "website",
      label: "Website",
      them: yesNo(theirSite),
      you: yesNo(youHaveSite),
      scale: null,
      behind: theirSite && !youHaveSite,
      missing: [],
    });
  if (t?.isClaimed != null && y?.isClaimed != null)
    out.push({
      key: "claimed",
      label: "Claimed profile",
      them: yesNo(t.isClaimed),
      you: yesNo(y.isClaimed),
      scale: null,
      behind: t.isClaimed && !y.isClaimed,
      missing: [],
    });
  return out;
}

async function profilesOf(ctx: AppContext, ids: string[]): Promise<Map<string, Profile>> {
  if (!ids.length) return new Map();
  const [rows, numbers] = await Promise.all([
    ctx.db.select({ id: places.id, categories: places.categories, domain: places.domain }).from(places).where(inArray(places.id, ids)),
    numbersOf(ctx.db, ids),
  ]);
  return new Map(rows.map((r) => [r.id, { categories: r.categories, domain: r.domain, numbers: numbers.get(r.id) }]));
}

/** The Location's own profile and whether it has a site, to compare against. Null without a linked place. */
async function yoursOf(ctx: AppContext, l: Awaited<ReturnType<typeof getLocation>>) {
  if (!l.placeId) return null;
  const p = (await profilesOf(ctx, [l.placeId])).get(l.placeId);
  return p ? { profile: p, hasSite: !!l.websiteId || !!p.domain } : null;
}

type Ahead = Record<Channel, number>;

/** Every competitor across the three channels, with how often each is ahead per channel and out of how many. */
async function everyone(ctx: AppContext, orgId: string, locationId: string) {
  const pages = await Promise.all(channels.map((c) => competitorsPage(ctx, orgId, locationId, c)));
  const of = Object.fromEntries(pages.map((p) => [p.channel, p.columns.length])) as Ahead;
  const all = new Map<string, { id: string; name: string; domain: string | null; addedByYou: boolean; ahead: Ahead }>();
  for (const p of pages)
    for (const r of p.rows) {
      const e = all.get(r.id) ?? {
        id: r.id,
        name: r.name,
        domain: r.domain,
        addedByYou: r.addedByYou,
        ahead: { maps: 0, google: 0, ai: 0 },
      };
      e.ahead[p.channel] = r.ahead;
      all.set(r.id, e);
    }
  return { of, all: [...all.values()] };
}

const total = (a: Ahead) => a.maps + a.google + a.ai;
/** Most often ahead first, then by name. */
const byAhead = (a: { ahead: Ahead; name: string }, b: { ahead: Ahead; name: string }) =>
  total(b.ahead) - total(a.ahead) || a.name.localeCompare(b.name);

/**
 * The short list: businesses added by hand, then the ones ahead of you most often across every channel, up to TOP,
 * each with its gaps. `others` is how many more competitors the full list has.
 */
export async function topCompetitors(ctx: AppContext, orgId: string, locationId: string) {
  const l = await getLocation(ctx, orgId, locationId);
  const { of, all } = await everyone(ctx, orgId, locationId);
  const businesses = all.filter((c) => isPlace(c.id));
  const added = businesses.filter((c) => c.addedByYou).toSorted(byAhead);
  const ahead = businesses.filter((c) => !c.addedByYou && total(c.ahead) > 0).toSorted(byAhead);
  const picked = [...added, ...ahead.slice(0, Math.max(0, TOP - added.length))].toSorted(byAhead);

  const [profiles, yours] = await Promise.all([
    profilesOf(
      ctx,
      picked.map((c) => c.id),
    ),
    yoursOf(ctx, l),
  ]);
  return {
    of,
    /** False when the Location has no Google Business Profile to compare: the gaps are empty then. */
    compared: !!yours,
    competitors: picked.map((c) => {
      const p = profiles.get(c.id);
      return {
        ...c,
        rating: p?.numbers?.rating ?? null,
        reviewCount: p?.numbers?.reviewCount ?? null,
        facts: p && yours ? compare(p, yours.profile, yours.hasSite) : [],
      };
    }),
    others: all.length - picked.length,
  };
}

/**
 * What the competitors ahead of you have that you don't, for the Dashboard: for each thing compared, the competitor
 * most often ahead of you that beats you on it, and how many of the short list do. Things nobody beats you on are left
 * out, so an empty list means none of them has more, as far as their profiles say.
 */
export async function gapsAcross(ctx: AppContext, orgId: string, locationId: string) {
  const top = await topCompetitors(ctx, orgId, locationId);
  const gaps = gapKeys.flatMap((key) => {
    const ahead = top.competitors.filter((c) => c.facts.some((f) => f.key === key && f.behind));
    const first = ahead[0];
    if (!first) return [];
    const fact = first.facts.find((f) => f.key === key)!;
    return [{ ...fact, competitor: { id: first.id, name: first.name }, ahead: ahead.length }];
  });
  return { compared: top.compared, competitors: top.competitors.length, gaps };
}

/** One competitor's profile beside yours, for its page. The route takes place ids only (sites and names have no profile). */
export async function competitorGaps(ctx: AppContext, orgId: string, locationId: string, placeId: string) {
  const l = await getLocation(ctx, orgId, locationId);
  const [profiles, yours] = await Promise.all([profilesOf(ctx, [placeId]), yoursOf(ctx, l)]);
  const p = profiles.get(placeId);
  return {
    compared: !!yours && !!p,
    rating: p?.numbers?.rating ?? null,
    reviewCount: p?.numbers?.reviewCount ?? null,
    facts: p && yours ? compare(p, yours.profile, yours.hasSite) : [],
  };
}
