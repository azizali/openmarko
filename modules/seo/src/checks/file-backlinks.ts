// Files a backlinks read: one row per business it read (yours with your counts, each competitor counted or read in
// full), the websites linking to each business read in full and the links themselves (page to page), and your pages
// other websites link to that are gone (one row per page, with a few of the links to it). The Backlinks page and the
// link rules read these small tables.

import type { Tx } from "@app/kernel";
import type { BacklinksResult } from "@app/integrations";
import { backlinkBroken, backlinkLinks, backlinkReads, backlinkSites } from "../schema";
import type { TaskTarget } from "./cycle";
import type { Filing } from "./filing";

type BacklinksTask = { target: Extract<TaskTarget, { kind: "backlinks" }>; result: BacklinksResult | null };

/** Links kept per broken page: enough to say where they are. */
const FROM_PER_PAGE = 5;

const dateOf = (s: string | null) => {
  if (!s) return null;
  const d = new Date(s.replace(/ \+00:00$/, "Z").replace(" ", "T"));
  return Number.isNaN(d.getTime()) ? null : d;
};
const round = (n: number | null) => (n === null ? null : Math.round(n));
/** The first of each key wins (a provider listing the same thing twice). */
const unique = <T>(rows: T[], key: (r: T) => string) => [...new Map(rows.toReversed().map((r) => [key(r), r])).values()].toReversed();

export async function fileBacklinks(tx: Tx, f: Filing, received: BacklinksTask[]): Promise<void> {
  const done = received.find((r) => r.result);
  if (!done?.result) return;
  const r = done.result;
  const q = done.target.query;
  const l = f.location;
  const base = { checkId: f.checkId, organizationId: l.organizationId, locationId: l.id, checkedAt: f.checkedAt };

  const reads = [
    ...(q.site && r.summary
      ? [
          {
            ...base,
            target: q.site,
            you: true,
            full: q.full.includes(q.site),
            rank: round(r.summary.rank),
            referringDomains: r.summary.referringDomains,
            backlinks: r.summary.backlinks,
            brokenBacklinks: r.summary.brokenBacklinks,
          },
        ]
      : []),
    ...r.counts
      .filter((c) => c.domain !== q.site)
      .map((c) => ({
        ...base,
        target: c.domain,
        you: false,
        full: q.full.includes(c.domain),
        rank: round(c.rank),
        referringDomains: c.referringDomains,
        backlinks: null,
        brokenBacklinks: null,
      })),
  ];
  // A business read in full without a count of its own (none asked) still gets its row, counted from its list.
  for (const target of q.full)
    if (!reads.some((x) => x.target === target))
      reads.push({
        ...base,
        target,
        you: target === q.site,
        full: true,
        rank: null,
        referringDomains: r.sites.filter((s) => s.target === target).length,
        backlinks: null,
        brokenBacklinks: null,
      });
  if (!reads.length) return;
  await tx.insert(backlinkReads).values(reads);

  const full = new Set(reads.filter((x) => x.full).map((x) => x.target));
  const sites = unique(
    r.sites
      .filter((s) => full.has(s.target))
      .map((s) => ({
        checkId: f.checkId,
        target: s.target,
        domain: s.domain,
        rank: round(s.rank),
        backlinks: s.backlinks,
        firstSeen: dateOf(s.firstSeen),
        spamScore: round(s.spamScore),
      })),
    (s) => `${s.target} ${s.domain}`,
  );
  if (sites.length) await tx.insert(backlinkSites).values(sites);

  const links = unique(
    r.links
      .filter((b) => full.has(b.target))
      .map((b) => ({
        checkId: f.checkId,
        target: b.target,
        fromUrl: b.from,
        toUrl: b.to,
        domain: b.domainFrom,
        title: b.title?.slice(0, 200) ?? null,
        anchor: b.anchor?.slice(0, 200) ?? null,
        dofollow: b.dofollow,
        rank: round(b.rank),
        firstSeen: dateOf(b.firstSeen),
      })),
    (b) => `${b.target} ${b.fromUrl} ${b.toUrl}`,
  );
  // In slices: a full read of a few businesses is thousands of rows, past what one statement may bind.
  for (let i = 0; i < links.length; i += 2000) await tx.insert(backlinkLinks).values(links.slice(i, i + 2000));

  const byPage = new Map<
    string,
    { statusCode: number | null; from: { url: string; domain: string; anchor: string | null }[]; sites: Set<string> }
  >();
  for (const b of r.broken) {
    const page = byPage.get(b.url) ?? { statusCode: b.statusCode, from: [], sites: new Set<string>() };
    page.sites.add(b.domainFrom);
    if (page.from.length < FROM_PER_PAGE) page.from.push({ url: b.from, domain: b.domainFrom, anchor: b.anchor?.slice(0, 200) ?? null });
    byPage.set(b.url, page);
  }
  if (byPage.size)
    await tx
      .insert(backlinkBroken)
      .values([...byPage].map(([url, p]) => ({ checkId: f.checkId, url, statusCode: p.statusCode, from: p.from, sites: p.sites.size })));
}
