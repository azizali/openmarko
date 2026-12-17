// A Location's website in Google Search Console, through the Organization's Search Console Connection (`site.searches`):
// which properties the account can read, linking the website to its own (matched by domain), and bringing in the
// clicks, views and searches of the last 28 days Google has numbers for. The link and the numbers are the website's,
// so every Location on the same site shares them. Read only: nothing is ever sent to Search Console (ADR 0047).

import { and, eq, isNotNull, sql } from "drizzle-orm";
import { conflict, logActivity, type AppContext, type Tx } from "@app/kernel";
import { disconnect, invoke, listConnections, type SearchPage, type SearchProperty, type SearchQuery } from "@app/integrations";
import { getLocation } from "../locations/service";
import { pathOf } from "../key-pages/logic";
import { siteSearchPages, siteSearchQueries, websites } from "../schema";

/** How many days a window is, and how many the latest day lags: Google's numbers settle after two or three days. */
const WINDOW_DAYS = 28;
const LAG_DAYS = 3;
/** The most searches kept per website: the most clicked, enough to read each page's main searches. */
const QUERIES_KEPT = 5000;

type WebsiteRow = typeof websites.$inferSelect;

/** The Organization's Search Console Connection, or null. */
export async function searchConsoleConnection(ctx: AppContext, orgId: string) {
  const conns = await listConnections(ctx, orgId);
  return conns.find((c) => c.capabilities.includes("site.searches")) ?? null;
}

async function websiteOf(ctx: AppContext, orgId: string, locationId: string): Promise<WebsiteRow> {
  const l = await getLocation(ctx, orgId, locationId);
  const [w] = l.websiteId ? await ctx.db.select().from(websites).where(eq(websites.id, l.websiteId)) : [];
  if (!w) throw conflict("Add this location's website first.", { needs: "website" });
  return w;
}

/**
 * The Location's website's own properties that the connected account can read, the best first: only those, because
 * the clicks have to be for the site the audit crawls and the links play links on. `connected` is false without a
 * Connection; `stub` is true when it answers with sample numbers; `match` is the one linking picks on its own.
 */
export async function searchProperties(
  ctx: AppContext,
  orgId: string,
  locationId: string,
): Promise<{ connected: boolean; stub: boolean; properties: SearchProperty[]; match: string | null }> {
  const conn = await searchConsoleConnection(ctx, orgId);
  if (!conn) return { connected: false, stub: false, properties: [], match: null };
  const l = await getLocation(ctx, orgId, locationId);
  const [w] = l.websiteId ? await ctx.db.select({ domain: websites.domain }).from(websites).where(eq(websites.id, l.websiteId)) : [];
  if (!w) return { connected: true, stub: conn.mode === "stub", properties: [], match: null };
  const out = await invoke<{ sites: SearchProperty[] }>(
    ctx,
    orgId,
    "site.searches",
    { op: "sites", hint: [w.domain] },
    { connectionId: conn.id },
  );
  const properties = propertiesFor(out.output.sites, w.domain);
  return { connected: true, stub: conn.mode === "stub", properties, match: properties[0]?.site ?? null };
}

/**
 * The properties that are this domain, the best first: the whole domain (it counts every address the site answers
 * on), then the https address with and without www, then http, then any narrower one (a folder). Another site's are
 * left out.
 */
export function propertiesFor(properties: SearchProperty[], domain: string): SearchProperty[] {
  const d = domain.toLowerCase().replace(/^www\./, "");
  const order = [`sc-domain:${d}`, `https://${d}/`, `https://www.${d}/`, `http://${d}/`, `http://www.${d}/`];
  return properties.filter((p) => p.domain === d).toSorted((a, b) => rank(order, a.site) - rank(order, b.site));
}

/** The property linking picks for a domain on its own, or null when the account can't read the site. */
export const bestMatch = (properties: SearchProperty[], domain: string) => propertiesFor(properties, domain)[0] ?? null;
const rank = (order: string[], site: string) => (order.includes(site) ? order.indexOf(site) : order.length);

/**
 * Links the Location's website to one of its own Search Console properties (named, or the best when none is), and
 * brings its numbers in. Null unlinks. Returns the linked property, or null when the account can't read that one for
 * this website: another site's property is never linked.
 */
export async function linkSearchConsole(
  ctx: AppContext,
  orgId: string,
  by: string | null,
  locationId: string,
  site: string | null | undefined,
): Promise<string | null> {
  const w = await websiteOf(ctx, orgId, locationId);
  if (site === null) {
    await setLink(ctx, orgId, by, w, null);
    return null;
  }
  const conn = await searchConsoleConnection(ctx, orgId);
  if (!conn) throw conflict("Connect Search Console first.", { needs: "site.searches" });
  const { properties, match } = await searchProperties(ctx, orgId, locationId);
  const pick = site ? properties.find((p) => p.site === site) : properties.find((p) => p.site === match);
  if (!pick) return null;
  await setLink(ctx, orgId, by, w, { connectionId: conn.id, site: pick.site });
  const [linked] = await ctx.db.select().from(websites).where(eq(websites.id, w.id));
  await syncSearchConsole(ctx, linked!).catch((err) => console.error(`seo search console ${w.id}:`, err));
  return pick.site;
}

async function setLink(
  ctx: AppContext,
  orgId: string,
  by: string | null,
  w: WebsiteRow,
  link: { connectionId: string; site: string } | null,
) {
  await ctx.db.transaction(async (tx) => {
    await tx
      .update(websites)
      .set({ gscConnectionId: link?.connectionId ?? null, gscProperty: link?.site ?? null, searchSyncedAt: null })
      .where(eq(websites.id, w.id));
    // Another property's numbers aren't this one's.
    await forgetNumbers(tx, w.id);
    await logActivity(tx, {
      organizationId: orgId,
      actorType: "member",
      actorId: by,
      action: "seo.manage",
      resourceType: "seo_website",
      resourceId: w.id,
      summary: link ? `Linked ${w.domain} to Search Console (${link.site})` : `Unlinked ${w.domain} from Search Console`,
    });
  });
}

async function forgetNumbers(tx: Tx, websiteId: string) {
  await tx.delete(siteSearchPages).where(eq(siteSearchPages.websiteId, websiteId));
  await tx.delete(siteSearchQueries).where(eq(siteSearchQueries.websiteId, websiteId));
}

const isoDay = (d: Date) => d.toISOString().slice(0, 10);

/**
 * Brings in a linked website's last 28 days with numbers: each page's clicks, views and position, and its most
 * clicked searches. The window moves a day at a time, so it's replaced whole rather than added to.
 */
export async function syncSearchConsole(ctx: AppContext, w: WebsiteRow, now = new Date()): Promise<void> {
  if (!w.gscConnectionId || !w.gscProperty) return;
  const to = new Date(now.getTime() - LAG_DAYS * 86_400_000);
  const from = new Date(to.getTime() - (WINDOW_DAYS - 1) * 86_400_000);
  const range = { site: w.gscProperty, from: isoDay(from), to: isoDay(to) };
  const call = <T>(input: object) =>
    invoke<T>(ctx, w.organizationId, "site.searches", input, { connectionId: w.gscConnectionId! }).then((r) => r.output);
  const { pages } = await call<{ pages: SearchPage[] }>({ op: "pages", ...range });
  const { queries } = await call<{ queries: SearchQuery[] }>({ op: "queries", ...range, limit: QUERIES_KEPT });
  await ctx.db.transaction(async (tx) => {
    await forgetNumbers(tx, w.id);
    const own = { websiteId: w.id, organizationId: w.organizationId };
    for (let i = 0; i < pages.length; i += 1000)
      await tx.insert(siteSearchPages).values(pages.slice(i, i + 1000).map((p) => ({ ...own, ...p, from: range.from, to: range.to })));
    // Google can name the same search twice for a page (by case or spacing); one row each.
    const seen = new Set<string>();
    const unique = queries.filter((q) => {
      const key = `${q.url} ${q.query.toLowerCase().trim()}`;
      return seen.has(key) ? false : (seen.add(key), true);
    });
    for (let i = 0; i < unique.length; i += 1000)
      await tx
        .insert(siteSearchQueries)
        .values(unique.slice(i, i + 1000).map((q) => ({ ...own, ...q, query: q.query.toLowerCase().trim() })));
    await tx.update(websites).set({ searchSyncedAt: now }).where(eq(websites.id, w.id));
  });
}

/** Every website linked to Search Console: what the daily sync brings up to date. */
export async function linkedWebsites(ctx: AppContext): Promise<WebsiteRow[]> {
  return ctx.db
    .select()
    .from(websites)
    .where(and(isNotNull(websites.gscConnectionId), isNotNull(websites.gscProperty)));
}

/**
 * Disconnects the Organization's Search Console account: its access is withdrawn at Google, and every website that
 * used it is unlinked. False when none was connected.
 */
export async function disconnectSearchConsole(ctx: AppContext, orgId: string, by: string | null): Promise<boolean> {
  const conn = await searchConsoleConnection(ctx, orgId);
  if (!conn) return false;
  await disconnect(ctx, orgId, conn.id, by);
  await ctx.db.transaction((tx) => unlinkSearchConnection(tx, conn.id));
  return true;
}

/**
 * Unlinks every website that used a Search Console Connection which is gone, and drops its numbers (they'd only go
 * stale). Run when any Connection is revoked; a Connection that wasn't Search Console's matches nothing. Safe to repeat.
 */
export async function unlinkSearchConnection(tx: Tx, connectionId: string): Promise<void> {
  const freed = await tx
    .update(websites)
    .set({ gscConnectionId: null, gscProperty: null, searchSyncedAt: null })
    .where(eq(websites.gscConnectionId, connectionId))
    .returning({ id: websites.id, organizationId: websites.organizationId, domain: websites.domain });
  for (const w of freed) {
    await forgetNumbers(tx, w.id);
    await logActivity(tx, {
      organizationId: w.organizationId,
      actorType: "system",
      action: "seo.manage",
      resourceType: "seo_website",
      resourceId: w.id,
      summary: `Unlinked ${w.domain} from Search Console: Google was disconnected`,
    });
  }
}

/**
 * The clicks each page of a website got in the latest window, by path. Only the site's own address counts (with or
 * without www, http or https): a whole-domain property also covers its other subdomains. Empty when it isn't linked.
 */
export async function clicksByPath(ctx: Pick<AppContext, "db">, websiteId: string | null): Promise<Map<string, number>> {
  if (!websiteId) return new Map();
  const [w] = await ctx.db.select({ domain: websites.domain }).from(websites).where(eq(websites.id, websiteId));
  if (!w) return new Map();
  const host = w.domain.toLowerCase().replace(/^www\./, "");
  const rows = await ctx.db
    .select({ url: siteSearchPages.url, clicks: siteSearchPages.clicks })
    .from(siteSearchPages)
    .where(and(eq(siteSearchPages.websiteId, websiteId), sql`${siteSearchPages.clicks} > 0`));
  const out = new Map<string, number>();
  for (const r of rows) {
    let at: string;
    try {
      at = new URL(r.url).hostname.toLowerCase().replace(/^www\./, "");
    } catch {
      continue;
    }
    if (at !== host) continue;
    const path = pathOf(r.url);
    out.set(path, (out.get(path) ?? 0) + r.clicks);
  }
  return out;
}
