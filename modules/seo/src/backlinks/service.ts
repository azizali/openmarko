// Backlinks: what the Backlinks page reads, the competitors picked to compare with, and the facts its rules make
// suggestions from (suggestions/generate.ts). A read is per business (checks/file-backlinks.ts files it): yours in full
// with each picked competitor's totals, monthly; a picked competitor's linking websites when someone asks. So the page
// takes, for each business, its latest totals and its latest full read, and works out which websites link to
// competitors and not to you from their lists. Kept as a service so the assistant's tools read the same thing.

import { and, desc, eq, inArray, or } from "drizzle-orm";
import { AppError, type AppContext, type Db } from "@app/kernel";
import { getLocation, type LocationRow } from "../locations/service";
import {
  auditPages,
  backlinkBroken,
  backlinkLinks,
  backlinkReads,
  backlinkRivals,
  backlinkSites,
  keyPages,
  places,
  suggestions,
  websites,
} from "../schema";
import { latestAudits } from "../audit/results";
import { listSuggestions } from "../suggestions/service";
import { pathOf } from "../key-pages/logic";
import { competitorsPage } from "../results/competitors";
import { BACKLINK_RIVALS_MAX, bareDomain } from "../checks/cycle";
import { asksFrom, isDirectory, isSpam, redirectTo } from "./logic";

/** The kinds of suggestion backlinks make. */
export const backlinkKinds = ["get_link", "redirect"] as const;

export const askFingerprint = (domain: string) => `get_link:${domain}`;
export const redirectFingerprint = (path: string) => `redirect:${path}`;

/** Pages shown for one website: enough to find the one to ask. */
export const PAGES_PER_SITE = 5;
/** Competitors suggested to pick, from the rankings. */
const CANDIDATES = 8;

/** A page of another website that links to the businesses read: where it is, and whose pages it links to. */
export type LinkingPage = {
  url: string;
  title: string | null;
  rank: number | null;
  dofollow: boolean;
  /** The pages it links to, with the words it links with; `name` is whose page (a competitor's name, or yours). */
  to: { url: string; name: string; anchor: string | null; you: boolean }[];
};

type ReadRow = typeof backlinkReads.$inferSelect;
type Page = LinkingPage & { domain: string; targets: Set<string> };

/** For each business read for the Location: its latest totals, and its latest read in full. */
async function latestReads(db: Db, locationId: string) {
  const rows = await db
    .select()
    .from(backlinkReads)
    .where(eq(backlinkReads.locationId, locationId))
    .orderBy(desc(backlinkReads.checkedAt))
    .limit(500);
  const counted = new Map<string, ReadRow>();
  const full = new Map<string, ReadRow>();
  let you: ReadRow | null = null;
  for (const r of rows) {
    if (r.you) {
      if (r.full && !you) you = r;
      continue;
    }
    if (!counted.has(r.target)) counted.set(r.target, r);
    if (r.full && !full.has(r.target)) full.set(r.target, r);
  }
  return { you, counted, full };
}

/** The competitors picked for a Location, in the order they were added. */
export async function pickedRivals(db: Db, locationId: string) {
  return db.select().from(backlinkRivals).where(eq(backlinkRivals.locationId, locationId)).orderBy(backlinkRivals.addedAt);
}

/**
 * Everything the latest reads found: your read and its websites, each picked competitor's totals and websites (each
 * website with its pages that link, and to whom), the websites linking to competitors and not to you (spam left out),
 * the ones worth asking, and your pages linked to that are gone (each with where it should redirect). `skip`:
 * websites already suggested another way (a listing AI answers cite). Null before your first read.
 */
export async function backlinkFacts(db: Db, l: LocationRow, skip: Set<string> = new Set()) {
  const { you, counted, full } = await latestReads(db, l.id);
  if (!you) return null;
  const rivals = await pickedRivals(db, l.id);
  const names = new Map(rivals.map((r) => [r.domain, r.name]));
  const nameOf = (domain: string) => (domain === you.target ? l.name : (names.get(domain) ?? domain));
  const lists = [
    { checkId: you.checkId, target: you.target },
    ...rivals.flatMap((r) => {
      const f = full.get(r.domain);
      return f ? [{ checkId: f.checkId, target: r.domain }] : [];
    }),
  ];
  const [sites, links, broken, [audit], keys] = await Promise.all([
    db
      .select()
      .from(backlinkSites)
      .where(or(...lists.map((x) => and(eq(backlinkSites.checkId, x.checkId), eq(backlinkSites.target, x.target))))),
    db
      .select()
      .from(backlinkLinks)
      .where(or(...lists.map((x) => and(eq(backlinkLinks.checkId, x.checkId), eq(backlinkLinks.target, x.target))))),
    db.select().from(backlinkBroken).where(eq(backlinkBroken.checkId, you.checkId)),
    latestAudits(db, l.id, 1),
    db
      .select({ path: keyPages.path })
      .from(keyPages)
      .where(and(eq(keyPages.locationId, l.id), eq(keyPages.status, "key"))),
  ]);

  // Every page that links, with each business it links to (one "best of" page can name several).
  const pages = new Map<string, Page>();
  for (const b of links) {
    const page = pages.get(b.fromUrl) ?? {
      url: b.fromUrl,
      title: b.title,
      rank: b.rank,
      dofollow: false,
      domain: b.domain,
      targets: new Set<string>(),
      to: [],
    };
    page.dofollow ||= b.dofollow;
    page.targets.add(b.target);
    page.to.push({ url: b.toUrl, name: nameOf(b.target), anchor: b.anchor, you: b.target === you.target });
    pages.set(b.fromUrl, page);
  }
  const byDomain = new Map<string, Page[]>();
  for (const p of pages.values()) byDomain.set(p.domain, [...(byDomain.get(p.domain) ?? []), p]);
  /** A website's pages linking to `target`, the ones naming most businesses first. */
  const pagesOf = (target: string, domain: string): LinkingPage[] =>
    (byDomain.get(domain) ?? [])
      .filter((p) => p.targets.has(target))
      .toSorted((a, b) => b.to.length - a.to.length || (b.rank ?? 0) - (a.rank ?? 0))
      .slice(0, PAGES_PER_SITE)
      .map(({ url, title, rank, dofollow, to }) => ({ url, title, rank, dofollow, to }));

  const listOf = (target: string) => sites.filter((s) => s.target === target);
  const yours = new Set(listOf(you.target).map((s) => s.domain));
  const readRivals = rivals.filter((r) => full.has(r.domain)).map((r) => r.domain);
  // Websites linking to a competitor read and not to you: which competitors, and the strongest score seen.
  const gapBy = new Map<string, { domain: string; rank: number | null; linksTo: string[]; directory: boolean }>();
  for (const s of sites) {
    if (!readRivals.includes(s.target) || yours.has(s.domain) || isSpam(s.spamScore)) continue;
    const g = gapBy.get(s.domain) ?? { domain: s.domain, rank: s.rank, linksTo: [], directory: isDirectory(s.domain) };
    g.linksTo.push(s.target);
    g.rank = Math.max(g.rank ?? 0, s.rank ?? 0);
    gapBy.set(s.domain, g);
  }
  const gap = [...gapBy.values()].map((g) => ({
    ...g,
    pages: [...new Map(g.linksTo.flatMap((t) => pagesOf(t, g.domain)).map((p) => [p.url, p])).values()].slice(0, PAGES_PER_SITE),
  }));

  const live = audit
    ? (
        await db
          .select({
            url: auditPages.url,
            title: auditPages.title,
            h1: auditPages.h1,
            depth: auditPages.depth,
            statusCode: auditPages.statusCode,
          })
          .from(auditPages)
          .where(eq(auditPages.checkId, audit.checkId))
      )
        .filter((p) => p.statusCode >= 200 && p.statusCode < 300)
        .map((p) => ({ url: p.url, title: p.h1 ?? p.title, depth: p.depth }))
    : [];
  const keyPaths = new Set(keys.map((k) => k.path));

  return {
    /** Your latest read in full. */
    read: you,
    rivals,
    counted,
    full,
    nameOf,
    yours,
    listOf,
    pagesOf,
    gap,
    asks: asksFrom(gap, readRivals.length, skip),
    broken: broken
      .map((b) => ({ ...b, path: pathOf(b.url), redirectTo: redirectTo(b.url, live, keyPaths) }))
      .toSorted((a, b) => b.sites - a.sites || a.path.localeCompare(b.path)),
  };
}

/** Where asking each website stands in the Action plan: open, done, dismissed or expired. */
async function planStates(db: Db, locationId: string) {
  const asked = await db
    .select({ fingerprint: suggestions.fingerprint, status: suggestions.status })
    .from(suggestions)
    .where(and(eq(suggestions.locationId, locationId), inArray(suggestions.kind, ["get_link", "listing"])));
  return new Map(
    asked.map((s) => [s.fingerprint.replace(/^(get_link|listing):/, ""), s.status === "applied" ? "done" : s.status] as const),
  );
}

/** The website's domain, bare, or null without one. */
async function websiteOf(ctx: AppContext, l: LocationRow) {
  if (!l.websiteId) return null;
  const [w] = await ctx.db.select({ domain: websites.domain }).from(websites).where(eq(websites.id, l.websiteId));
  return w ? bareDomain(w.domain) : null;
}

/** Competitors from the rankings with a website, not picked yet, the ones ahead of you most first. */
async function candidates(ctx: AppContext, orgId: string, l: LocationRow, skip: Set<string>) {
  const ahead = new Map<string, { name: string; domain: string; score: number }>();
  for (const channel of ["maps", "google"] as const)
    for (const r of (await competitorsPage(ctx, orgId, l.id, channel)).rows) {
      const domain = r.domain ? bareDomain(r.domain) : null;
      if (r.kind !== "business" || !domain || skip.has(domain)) continue;
      const c = ahead.get(domain) ?? { name: r.name, domain, score: 0 };
      c.score += r.ahead + (r.addedByYou ? 100 : 0);
      ahead.set(domain, c);
    }
  return [...ahead.values()]
    .toSorted((a, b) => b.score - a.score || a.domain.localeCompare(b.domain))
    .slice(0, CANDIDATES)
    .map(({ name, domain }) => ({ name, domain }));
}

/**
 * The Backlinks page: you and each picked competitor (totals, and whether and when its links were read), competitors
 * from the rankings to pick, and the backlinks actions (open and done) from the Action plan.
 */
export async function backlinksView(ctx: AppContext, orgId: string, locationId: string) {
  const l = await getLocation(ctx, orgId, locationId);
  const website = await websiteOf(ctx, l);
  const f = await backlinkFacts(ctx.db, l);
  const rivals = f?.rivals ?? (await pickedRivals(ctx.db, l.id));
  const reads = f ?? (await latestReads(ctx.db, l.id));
  const plan = await listSuggestions(ctx, orgId, l.id);
  const mine = (s: { kind: string }) => (backlinkKinds as readonly string[]).includes(s.kind);
  return {
    website,
    read: f
      ? {
          domain: f.read.target,
          checkedAt: f.read.checkedAt,
          rank: f.read.rank,
          backlinks: f.read.backlinks,
          referringDomains: f.read.referringDomains,
          brokenBacklinks: f.read.brokenBacklinks,
        }
      : null,
    /** You, then each picked competitor: its totals, and its list of websites when read. */
    compare: [
      ...(f
        ? [
            {
              domain: f.read.target,
              name: l.name,
              you: true,
              rank: f.read.rank,
              referringDomains: f.read.referringDomains as number | null,
              countedAt: f.read.checkedAt as Date | null,
              listedAt: f.read.checkedAt as Date | null,
              listed: f.listOf(f.read.target).length,
              notYours: null as number | null,
            },
          ]
        : []),
      ...rivals.map((r) => {
        const c = reads.counted.get(r.domain);
        const full = reads.full.get(r.domain);
        return {
          domain: r.domain,
          name: r.name,
          you: false,
          rank: c?.rank ?? null,
          referringDomains: c?.referringDomains ?? null,
          countedAt: c?.checkedAt ?? null,
          listedAt: full?.checkedAt ?? null,
          listed: f && full ? f.listOf(r.domain).length : 0,
          notYours: f && full ? f.gap.filter((g) => g.linksTo.includes(r.domain)).length : null,
        };
      }),
    ],
    /** How many more competitors can be picked. */
    canPick: Math.max(0, BACKLINK_RIVALS_MAX - rivals.length),
    candidates: website ? await candidates(ctx, orgId, l, new Set([website, ...rivals.map((r) => r.domain)])) : [],
    toDo: { open: plan.open.filter(mine), done: plan.done.filter(mine) },
  };
}

/**
 * One business's list (yours, or a picked competitor's) from its latest read in full: every website linking to it,
 * strongest first, each with its pages that link and, for a competitor's, whether it links to you too, which other
 * competitors it links to, and where asking it stands in the Action plan.
 */
export async function backlinkSitesView(ctx: AppContext, orgId: string, locationId: string, target: string) {
  const l = await getLocation(ctx, orgId, locationId);
  const domain = bareDomain(target);
  const f = await backlinkFacts(ctx.db, l);
  if (!f) throw new AppError(404, "not_found", "Backlinks haven't been read yet.");
  const you = domain === f.read.target;
  if (!you && !f.rivals.some((r) => r.domain === domain)) throw new AppError(404, "not_found", "That competitor isn't picked.");
  const read = you ? f.read : (f.full.get(domain) ?? null);
  const state = await planStates(ctx.db, l.id);
  const gapOf = new Map(f.gap.map((g) => [g.domain, g]));
  return {
    domain,
    name: f.nameOf(domain),
    you,
    listedAt: read?.checkedAt ?? null,
    referringDomains: read?.referringDomains ?? null,
    sites: read
      ? f
          .listOf(domain)
          .toSorted((a, b) => (b.rank ?? 0) - (a.rank ?? 0) || a.domain.localeCompare(b.domain))
          .map((s) => ({
            domain: s.domain,
            rank: s.rank,
            backlinks: s.backlinks,
            firstSeen: s.firstSeen,
            spam: isSpam(s.spamScore),
            directory: isDirectory(s.domain),
            linksToYou: you || f.yours.has(s.domain),
            /** The other competitors read that it links to too. */
            alsoLinksTo: (gapOf.get(s.domain)?.linksTo ?? []).filter((d) => d !== domain).map(f.nameOf),
            state: you ? null : (state.get(s.domain) ?? null),
            pages: f.pagesOf(domain, s.domain),
          }))
      : [],
  };
}

/** Picks a competitor to compare backlinks with: from the rankings, or a website typed. Nothing is read until asked. */
export async function addRival(ctx: AppContext, orgId: string, locationId: string, input: { domain: string; name?: string }) {
  const l = await getLocation(ctx, orgId, locationId);
  const domain = bareDomain(input.domain);
  if (!/^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(domain)) throw new AppError(400, "invalid", "That isn't a website address.");
  if (domain === (await websiteOf(ctx, l))) throw new AppError(400, "invalid", "That's your own website.");
  const picked = await pickedRivals(ctx.db, l.id);
  if (picked.some((r) => r.domain === domain)) return { domain };
  if (picked.length >= BACKLINK_RIVALS_MAX)
    throw new AppError(409, "conflict", `Up to ${BACKLINK_RIVALS_MAX} competitors: remove one to add another.`);
  const [place] = input.name?.trim()
    ? []
    : await ctx.db
        .select({ name: places.name })
        .from(places)
        .where(inArray(places.domain, [domain, `www.${domain}`]))
        .limit(1);
  await ctx.db
    .insert(backlinkRivals)
    .values({ organizationId: l.organizationId, locationId: l.id, domain, name: input.name?.trim() || place?.name || domain })
    .onConflictDoNothing();
  return { domain };
}

/** Stops comparing with a competitor. Its reads stay, unseen; its asks leave the plan with the next suggestions. */
export async function removeRival(ctx: AppContext, orgId: string, locationId: string, domain: string) {
  const l = await getLocation(ctx, orgId, locationId);
  await ctx.db.delete(backlinkRivals).where(and(eq(backlinkRivals.locationId, l.id), eq(backlinkRivals.domain, bareDomain(domain))));
}

/** Open asks for websites that now link to you (or no longer to competitors), and redirects that took: they leave the plan. */
export async function expireBacklinkActions(db: Db, locationId: string, still: { gap: string[]; broken: string[] }) {
  const gone = async (kind: "get_link" | "redirect", fingerprints: string[]) => {
    const open = await db
      .select({ id: suggestions.id, fingerprint: suggestions.fingerprint })
      .from(suggestions)
      .where(and(eq(suggestions.locationId, locationId), eq(suggestions.kind, kind), eq(suggestions.status, "open")));
    const ids = open.filter((s) => !fingerprints.includes(s.fingerprint)).map((s) => s.id);
    if (ids.length) await db.update(suggestions).set({ status: "expired", decidedAt: new Date() }).where(inArray(suggestions.id, ids));
  };
  await gone("get_link", still.gap.map(askFingerprint));
  await gone("redirect", still.broken.map(redirectFingerprint));
}
