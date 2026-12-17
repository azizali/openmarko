// Track what people search to find you: the searches that showed the profile, and what the strongest competitor ranks for.

import { and, eq, gte, sql } from "drizzle-orm";
import type { AppContext } from "@app/kernel";
import { invoke, type KeywordIdea } from "@app/integrations";
import { EMERGENCY, takesEmergencies, unlessEmergency } from "../lib/emergency";
import { normalizeTerm } from "../lib/text";
import { profileSearchTerms, todos } from "../schema";
import { fmt } from "./context";
import { forEmergency, type Context, type Draft, type Play } from "./types";

async function keywordRule(ctx: AppContext, c: Context): Promise<Draft<"track_keyword">[]> {
  const out: Draft<"track_keyword">[] = [];
  // What people searched to find the profile: real searches, from Google.
  const found = await ctx.db
    .select({ term: profileSearchTerms.term, impressions: profileSearchTerms.impressions })
    .from(profileSearchTerms)
    .where(and(eq(profileSearchTerms.locationId, c.l.id), gte(profileSearchTerms.month, sql`current_date - interval '62 days'`)))
    .orderBy(sql`${profileSearchTerms.impressions} desc`)
    .limit(20);
  const yourName = c.l.name.toLowerCase();
  for (const f of unlessEmergency(c.l, found, (x) => x.term)) {
    const term = normalizeTerm(f.term);
    if (c.trackedTerms.has(term) || term.includes(yourName) || out.length >= 2) continue;
    out.push({
      kind: "track_keyword",
      title: `Track “${term}”`,
      why: "People already find your Google Business Profile with this search. Tracking it shows whether you're climbing for it.",
      evidence: [`${fmt(f.impressions)} people saw your profile after searching this last month.`],
      payload: { term, monthlySearches: null },
      fingerprint: `track_keyword:${term}`,
      score: 60 + Math.min(20, f.impressions / 50),
    });
  }
  // What the strongest competitor's website ranks for, at most once a month (it costs a request).
  const [recent] = await ctx.db
    .select({ n: sql<number>`count(*)::int` })
    .from(todos)
    .where(and(eq(todos.locationId, c.l.id), eq(todos.kind, "track_keyword"), gte(todos.createdAt, sql`now() - interval '30 days'`)));
  const rival = c.rivals.find((r) => r.domain);
  if (!recent?.n && rival) {
    const ideas = await invoke<{ ideas: KeywordIdea[] }>(
      ctx,
      c.l.organizationId,
      "search.keywords",
      { op: "ideas", domain: rival.domain, seeds: [], countryCode: c.l.countryCode, languageCode: c.l.languageCode, limit: 50 },
      { runId: c.runId },
    ).catch(() => null);
    const local = (c.l.city ?? "").toLowerCase();
    for (const i of (ideas?.output.ideas ?? [])
      .filter((i) => (i.monthlySearches ?? 0) >= 50 && i.position !== null && i.position <= 20)
      .filter((i) => !local || i.term.toLowerCase().includes(local) || /near me/.test(i.term))
      .filter((i) => takesEmergencies(c.l) || !EMERGENCY.test(i.term))
      .sort((a, b) => (b.monthlySearches ?? 0) - (a.monthlySearches ?? 0))) {
      const term = normalizeTerm(i.term);
      if (c.trackedTerms.has(term) || out.some((o) => o.payload.term === term) || out.length >= 3) continue;
      out.push({
        kind: "track_keyword",
        title: `Track “${term}”`,
        why: `${rival.name} ranks for this and you don't track it.`,
        evidence: [`${fmt(i.monthlySearches ?? 0)} searches a month.`, `${rival.name}'s site is at ${i.position} on Google for it.`],
        payload: { term, monthlySearches: i.monthlySearches },
        fingerprint: `track_keyword:${term}`,
        score: 50 + Math.min(25, (i.monthlySearches ?? 0) / 200),
      });
    }
  }
  return out;
}

export const play: Play = {
  meta: {
    id: "track-searches",
    title: "Track what people search to find you",
    summary:
      "Track the searches people already find your profile with, and the ones the strongest competitor's website ranks for, so you see where you stand on each.",
    helps: "keywords",
    kind: "track_keyword",
    status: "built",
    remaining: null,
    needs: null,
    applies: "app",
    watches: "The searches that show your profile, and what the strongest competitor ranks for",
    auto: "seo.track",
    idle: "Every search that finds your profile is tracked, and the competitor's had nothing new this month.",
  },
  owns: (kind, payload) => kind === "track_keyword" && !forEmergency(payload),
  detect: keywordRule,
};
