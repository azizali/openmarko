// The SEO overview: where the Location stands this week (one number per check with its change, the three rows
// that say the most, and one keyword's map now and a month ago), what was done in the last 30 days, the results card from its Google Business Profile, the site's health, and the Plan's usage. The to-dos beside it, and
// what's being checked right now (checks/status.ts), come from their own routes.

import type { AppContext } from "@app/kernel";
import { planLimits } from "../access";
import { auditSummary } from "../audit/results";
import { getLocationView, getLocation } from "../locations/service";
import { resultsCard } from "../profile/service";
import { openCounts } from "../todos/service";
import { aiPage } from "./ai";
import { competitorCounts } from "./competitors";
import { keywordsPage } from "./keywords";
import { activeKeywords, lastCheckedAt } from "./latest";
import { gridBefore, mapsSummary } from "./maps";
import { workDone } from "./work";

export async function overview(ctx: AppContext, orgId: string, locationId: string) {
  const l = await getLocation(ctx, orgId, locationId);
  const [location, maps, kw, ai, competitors, open, profile, checked, limits, tracked, site, work] = await Promise.all([
    getLocationView(ctx, orgId, locationId),
    mapsSummary(ctx, orgId, locationId),
    keywordsPage(ctx, orgId, locationId),
    aiPage(ctx, orgId, locationId),
    competitorCounts(ctx, orgId, locationId),
    openCounts(ctx, locationId),
    resultsCard(ctx, l).catch(() => null),
    lastCheckedAt(ctx.db, locationId),
    planLimits(ctx, orgId),
    activeKeywords(ctx.db, locationId),
    auditSummary(ctx, locationId),
    workDone(ctx, locationId),
  ]);
  const ready = maps.keywords.filter((k) => !k.pending);
  // The keyword whose map says the most about the month: the one that gained the most spots in the top 3, else
  // (the first month, nothing to compare) the first one checked.
  const compared = ready.filter((k) => k.top3Before !== null).sort((a, b) => b.top3 - b.top3Before! - (a.top3 - a.top3Before!));
  const shown = compared[0] ?? ready[0];
  const before = shown && compared[0] ? await gridBefore(ctx, locationId, shown.id, shown.size) : null;
  const ranked = kw.keywords.filter((k) => !k.pending).sort((a, b) => (a.position ?? 999) - (b.position ?? 999));
  return {
    location,
    lastCheckedAt: checked,
    maps: {
      top3: maps.totals.top3,
      spots: maps.totals.spots,
      top3Before: maps.totals.top3Before,
      keywords: maps.keywords.length,
      rows: ready.slice(0, 3).map((k) => ({ id: k.id, term: k.term, top3: k.top3, spots: k.size * k.size, size: k.size, grid: k.grid })),
      /** One keyword's map now and about a month ago (`gridBefore` null in the first month), for the dashboard. */
      moved: shown ? { id: shown.id, term: shown.term, size: shown.size, grid: shown.grid, gridBefore: before } : null,
    },
    keywords: {
      firstPage: kw.firstPage,
      firstPageBefore: kw.firstPageBefore,
      total: kw.keywords.length,
      rows: ranked.slice(0, 3).map((k) => ({ id: k.id, term: k.term, position: k.position })),
    },
    ai: { named: ai.named, total: ai.total, namedBefore: ai.namedBefore, questions: ai.questions.length, byEngine: ai.byEngine },
    competitors,
    openTodos: { maps: open.maps ?? 0, keywords: open.keywords ?? 0, ai: open.ai ?? 0 },
    profile,
    /** What was done in the last 30 days, by kind (work.ts). */
    work,
    /** The latest site audit, in a line. Null before the first. */
    site,
    usage: {
      // Maps and search share the limit: every keyword tracked anywhere counts once.
      keywords: { used: tracked.length, limit: limits.keywords },
      questions: { used: ai.questions.length, limit: limits.questions },
    },
  };
}
