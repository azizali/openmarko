// The Location's Google Business Profile, through the Organization's Google Connection (`profile.manage`): which
// profile locations the account manages, linking one to a Location (matched by Google's place id when it can be),
// reading and changing the profile, and the daily calls, clicks and views shown on the overview's results card.

import { and, eq, gte, sql } from "drizzle-orm";
import { conflict, logActivity, type AppContext } from "@app/kernel";
import {
  disconnect,
  invoke,
  listConnections,
  type DailyMetrics,
  type OpenPeriod,
  type Profile,
  type ProfileChange,
  type ProfileLocation,
  type SpecialDay,
} from "@app/integrations";
import { getLocation, linkProfile, unlinkConnection, type LocationRow } from "../locations/service";
import { watchReviews } from "../reviews/notices";
import { checkDetails } from "./details";
import { checkHours, checkSpecialHours } from "./hours";
import { places, profileMetrics, profileSearchTerms, todos } from "../schema";

/** The Organization's Google Business Profile Connection, or null. */
export async function profileConnection(ctx: AppContext, orgId: string) {
  const conns = await listConnections(ctx, orgId);
  return conns.find((c) => c.capabilities.includes("profile.manage")) ?? null;
}

/**
 * The profile locations the Organization's Google account manages. Empty when Google isn't connected. `stub` is true
 * when the Connection answers with sample profiles, so the page can offer to connect a real Google account (which
 * replaces it).
 */
export async function profileLocations(
  ctx: AppContext,
  orgId: string,
): Promise<{
  connected: boolean;
  stub: boolean;
  locations: ProfileLocation[];
}> {
  const conn = await profileConnection(ctx, orgId);
  if (!conn) return { connected: false, stub: false, locations: [] };
  const out = await invoke<{ locations: ProfileLocation[] }>(ctx, orgId, "profile.manage", { op: "locations" }, { connectionId: conn.id });
  return {
    connected: true,
    stub: conn.mode === "stub",
    locations: out.output.locations,
  };
}

/**
 * Disconnects the Organization's Google account: its access is withdrawn at Google, and every Location that used it is
 * unlinked at once (the `connection.revoked` handler would too, a moment later). False when none was connected.
 */
export async function disconnectGoogle(ctx: AppContext, orgId: string, by: string | null): Promise<boolean> {
  const conn = await profileConnection(ctx, orgId);
  if (!conn) return false;
  await disconnect(ctx, orgId, conn.id, by);
  await ctx.db.transaction((tx) => unlinkConnection(tx, conn.id));
  return true;
}

/**
 * Links a Location to a profile location, or picks the one with the Location's own place id when none is named.
 * Returns the linked name, or null when nothing matched.
 */
export async function linkLocationProfile(
  ctx: AppContext,
  orgId: string,
  by: string | null,
  locationId: string,
  name?: string | null,
): Promise<string | null> {
  const l = await getLocation(ctx, orgId, locationId);
  const conn = await profileConnection(ctx, orgId);
  if (!conn) throw conflict("Connect Google first.", { needs: "profile.manage" });
  const { locations } = await profileLocations(ctx, orgId);
  let pick = name ? locations.find((x) => x.name === name) : undefined;
  if (!pick && !name && l.placeId) {
    const [p] = await ctx.db.select({ key: places.googlePlaceId }).from(places).where(eq(places.id, l.placeId));
    pick = locations.find((x) => x.placeId && x.placeId === p?.key);
  }
  if (!pick) return null;
  await linkProfile(ctx, orgId, by, l.id, {
    connectionId: conn.id,
    locationName: pick.name,
  });
  // Google's word of new reviews, from now on; the daily review sync asks again if this fails.
  await watchReviews(ctx, orgId, conn.id, pick.name).catch((err) => console.error(`seo watch reviews ${l.id}:`, err));
  return pick.name;
}

/** The linked profile as Google has it now. Null when the Location isn't linked. */
export async function readProfile(ctx: AppContext, l: LocationRow): Promise<Profile | null> {
  if (!l.profile) return null;
  const out = await invoke<{ profile: Profile }>(
    ctx,
    l.organizationId,
    "profile.manage",
    { op: "read", location: l.profile.name },
    { connectionId: l.profile.connectionId },
  );
  return out.output.profile;
}

const linked = (l: LocationRow) => {
  if (!l.profile)
    throw conflict("Link this location's Google Business Profile first.", {
      needs: "profile.manage",
    });
  return { connectionId: l.profile.connectionId, location: l.profile.name };
};

export async function changeProfile(ctx: AppContext, l: LocationRow, change: ProfileChange): Promise<void> {
  const g = linked(l);
  await invoke(ctx, l.organizationId, "profile.manage", { op: "update", location: g.location, change }, { connectionId: g.connectionId });
}

/**
 * Sets the opening hours, the usual week and/or one-off dates (each replaces what the profile has). Checked first: what
 * is sent goes out under the business's name at once, so a list that overlaps or runs backwards is refused.
 */
export async function changeHours(
  ctx: AppContext,
  l: LocationRow,
  by: string | null,
  change: { hours?: OpenPeriod[]; specialHours?: SpecialDay[] },
  now = new Date(),
): Promise<void> {
  const checked = {
    ...(change.hours && { hours: checkHours(change.hours) }),
    ...(change.specialHours && {
      specialHours: checkSpecialHours(change.specialHours, isoDay(now)),
    }),
  };
  await changeProfile(ctx, l, checked);
  await ctx.db.transaction((tx) =>
    logActivity(tx, {
      organizationId: l.organizationId,
      actorType: "member",
      actorId: by,
      action: "seo.publish",
      resourceType: "seo_location",
      resourceId: l.id,
      summary: `Changed ${l.name}'s ${checked.hours ? "opening hours" : "special hours"} on its Google Business Profile`,
    }),
  );
}

/** The names of what a change sets, as the Activity line says them. */
const fieldNames: [keyof ProfileChange, string][] = [
  ["primaryCategory", "main category"],
  ["additionalCategories", "more categories"],
  ["description", "description"],
  ["services", "services"],
  ["website", "website"],
  ["phone", "phone number"],
];

/**
 * Sets the profile's main category, more categories, description, services, website and/or phone, each replacing what
 * the profile has. Checked first (details.ts): it goes out under the business's name at once. A new main category that
 * is already one of the more categories moves out of that list, which Google would otherwise refuse.
 */
export async function changeDetails(ctx: AppContext, l: LocationRow, by: string | null, change: ProfileChange): Promise<void> {
  const now = await readProfile(ctx, l);
  if (!now)
    throw conflict("Link this location's Google Business Profile first.", {
      needs: "profile.manage",
    });
  const checked = checkDetails(change, now.primaryCategory);
  if (checked.primaryCategory && !checked.additionalCategories) {
    const rest = now.additionalCategories.filter((c) => c.toLowerCase() !== checked.primaryCategory!.toLowerCase());
    if (rest.length !== now.additionalCategories.length) checked.additionalCategories = rest;
  }
  await changeProfile(ctx, l, checked);
  const set = fieldNames.filter(([k]) => checked[k] !== undefined).map(([, name]) => name);
  await ctx.db.transaction((tx) =>
    logActivity(tx, {
      organizationId: l.organizationId,
      actorType: "member",
      actorId: by,
      action: "seo.publish",
      resourceType: "seo_location",
      resourceId: l.id,
      summary: `Changed ${l.name}'s ${set.join(", ")} on its Google Business Profile`,
    }),
  );
}

export async function publishPost(ctx: AppContext, l: LocationRow, text: string): Promise<string> {
  const g = linked(l);
  const out = await invoke<{ post: string }>(
    ctx,
    l.organizationId,
    "profile.manage",
    { op: "post", location: g.location, text },
    { connectionId: g.connectionId },
  );
  return out.output.post;
}

export async function deletePost(ctx: AppContext, l: LocationRow, post: string): Promise<void> {
  const g = linked(l);
  await invoke(ctx, l.organizationId, "profile.manage", { op: "deletePost", post }, { connectionId: g.connectionId });
}

const isoDay = (d: Date) => d.toISOString().slice(0, 10);

/** How far back the dashboard's charts go: six months, and the six before them to compare against. */
const HISTORY_DAYS = 370;

/**
 * Fetches the last 35 days of calls, clicks, messages, bookings and views, and last month's searches until they're held,
 * for a linked Location. Google gives the days two or three days late and revises them for a while after, so asking
 * more than once a day would bring nothing new, and asking for 35 picks up the revisions. While the
 * Location holds less than ten months of days (just linked, or linked before the charts), it asks for the whole
 * history instead, so the charts start full; if Google refuses the long range, the 35 days still come in.
 */
export async function syncProfileMetrics(ctx: AppContext, l: LocationRow, now = new Date()): Promise<void> {
  const g = linked(l);
  const to = new Date(now.getTime() - 2 * 86_400_000); // Google's numbers settle after a couple of days
  const daysBack = (n: number) => new Date(to.getTime() - n * 86_400_000);
  const performance = (from: Date) =>
    invoke<{ days: DailyMetrics[] }>(
      ctx,
      l.organizationId,
      "profile.manage",
      {
        op: "performance",
        location: g.location,
        from: isoDay(from),
        to: isoDay(to),
      },
      { connectionId: g.connectionId },
    );
  const [held] = await ctx.db
    .select({ first: sql<string | null>`min(${profileMetrics.day})` })
    .from(profileMetrics)
    .where(eq(profileMetrics.locationId, l.id));
  const first = held?.first;
  const short = !first || first > isoDay(daysBack(300));
  const perf = short
    ? await performance(daysBack(HISTORY_DAYS - 1)).catch(() => performance(daysBack(34)))
    : await performance(daysBack(34));
  const days = perf.output.days;
  if (days.length)
    await ctx.db
      .insert(profileMetrics)
      .values(
        days.map((d) => ({
          locationId: l.id,
          organizationId: l.organizationId,
          ...d,
        })),
      )
      .onConflictDoUpdate({
        target: [profileMetrics.locationId, profileMetrics.day],
        set: {
          calls: sql`excluded.calls`,
          websiteClicks: sql`excluded.website_clicks`,
          directionRequests: sql`excluded.direction_requests`,
          messages: sql`excluded.messages`,
          bookings: sql`excluded.bookings`,
          impressionsMaps: sql`excluded.impressions_maps`,
          impressionsSearch: sql`excluded.impressions_search`,
          impressionsMapsMobile: sql`excluded.impressions_maps_mobile`,
          impressionsSearchMobile: sql`excluded.impressions_search_mobile`,
        },
      });
  // Google gives the searches by month, and last month's never change once given: asked for only until they're held.
  const lastMonth = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 1, 1));
  const month = isoDay(lastMonth).slice(0, 7);
  const [had] = await ctx.db
    .select({ term: profileSearchTerms.term })
    .from(profileSearchTerms)
    .where(and(eq(profileSearchTerms.locationId, l.id), eq(profileSearchTerms.month, `${month}-01`)))
    .limit(1);
  if (had) return;
  const terms = await invoke<{
    terms: { term: string; impressions: number }[];
  }>(ctx, l.organizationId, "profile.manage", { op: "searchTerms", location: g.location, month }, { connectionId: g.connectionId });
  const unique = [...new Map(terms.output.terms.map((t) => [t.term.toLowerCase().trim(), t])).entries()];
  if (unique.length)
    await ctx.db
      .insert(profileSearchTerms)
      .values(
        unique.map(([term, t]) => ({
          locationId: l.id,
          organizationId: l.organizationId,
          month: `${month}-01`,
          term,
          impressions: t.impressions,
        })),
      )
      .onConflictDoUpdate({
        target: [profileSearchTerms.locationId, profileSearchTerms.month, profileSearchTerms.term],
        set: { impressions: sql`excluded.impressions` },
      });
}

export type ResultsCard = {
  days: number;
  calls: number;
  websiteClicks: number;
  directionRequests: number;
  views: number;
  /** The same 28 days before. Null without a month of history. */
  before: {
    calls: number;
    websiteClicks: number;
    directionRequests: number;
    views: number;
  } | null;
  /** Every day held, oldest first, up to a year back: what the dashboard's charts draw. */
  daily: {
    day: string;
    calls: number;
    websiteClicks: number;
    directionRequests: number;
    messages: number;
    bookings: number;
    viewsMaps: number;
    viewsSearch: number;
    /** The part of each seen on a phone. */
    viewsMapsMobile: number;
    viewsSearchMobile: number;
  }[];
  topSearches: { term: string; impressions: number }[];
  /**
   * The days to-dos were applied, in the Location's time zone, oldest first, with what each was: the charts mark them,
   * so the owner sees the work beside the numbers without the app claiming one moved the other (ADR 0050).
   */
  changes: { day: string; titles: string[] }[];
};

/**
 * The overview's results from Google: the last 28 days against the 28 before, and the days themselves for the charts.
 * Null when not linked or empty.
 */
export async function resultsCard(ctx: AppContext, l: LocationRow): Promise<ResultsCard | null> {
  if (!l.profile) return null;
  const rows = await ctx.db
    .select()
    .from(profileMetrics)
    .where(
      and(eq(profileMetrics.locationId, l.id), gte(profileMetrics.day, isoDay(new Date(Date.now() - (HISTORY_DAYS + 5) * 86_400_000)))),
    )
    .orderBy(profileMetrics.day);
  if (!rows.length) return null;
  const last = rows[rows.length - 1]!.day;
  const cut = (daysBack: number) => isoDay(new Date(new Date(`${last}T00:00:00Z`).getTime() - daysBack * 86_400_000));
  const sum = (from: string, to: string) => {
    const pick = rows.filter((r) => r.day > from && r.day <= to);
    return {
      n: pick.length,
      calls: pick.reduce((s, r) => s + r.calls, 0),
      websiteClicks: pick.reduce((s, r) => s + r.websiteClicks, 0),
      directionRequests: pick.reduce((s, r) => s + r.directionRequests, 0),
      views: pick.reduce((s, r) => s + r.impressionsMaps + r.impressionsSearch, 0),
    };
  };
  const now = sum(cut(28), last);
  const prev = sum(cut(56), cut(28));
  // The latest month only: the same search appears once a month.
  const top = await ctx.db
    .select({
      term: profileSearchTerms.term,
      impressions: profileSearchTerms.impressions,
    })
    .from(profileSearchTerms)
    .where(
      and(
        eq(profileSearchTerms.locationId, l.id),
        sql`${profileSearchTerms.month} = (select max(month) from seo.profile_search_terms where location_id = ${l.id})`,
      ),
    )
    .orderBy(sql`${profileSearchTerms.impressions} desc`)
    .limit(5);
  const applied = await ctx.db
    .select({ at: todos.decidedAt, title: todos.title })
    .from(todos)
    .where(and(eq(todos.locationId, l.id), eq(todos.status, "applied"), gte(todos.decidedAt, new Date(`${rows[0]!.day}T00:00:00Z`))))
    .orderBy(todos.decidedAt);
  const changes: ResultsCard["changes"] = [];
  for (const a of applied) {
    // The Location's own day, as Google counts its calls and clicks.
    const day = a.at!.toLocaleDateString("en-CA", { timeZone: l.timezone });
    const last = changes[changes.length - 1];
    if (last?.day === day) last.titles.push(a.title);
    else changes.push({ day, titles: [a.title] });
  }
  return {
    days: now.n,
    calls: now.calls,
    websiteClicks: now.websiteClicks,
    directionRequests: now.directionRequests,
    views: now.views,
    before:
      prev.n >= 20
        ? {
            calls: prev.calls,
            websiteClicks: prev.websiteClicks,
            directionRequests: prev.directionRequests,
            views: prev.views,
          }
        : null,
    daily: rows.map((r) => ({
      day: r.day,
      calls: r.calls,
      websiteClicks: r.websiteClicks,
      directionRequests: r.directionRequests,
      messages: r.messages,
      bookings: r.bookings,
      viewsMaps: r.impressionsMaps,
      viewsSearch: r.impressionsSearch,
      viewsMapsMobile: r.impressionsMapsMobile,
      viewsSearchMobile: r.impressionsSearchMobile,
    })),
    topSearches: top,
    changes,
  };
}
