// Show up for emergency searches: only when the owner said they take that work (ADR 0046).

import { and, eq, gte, sql } from "drizzle-orm";
import type { AppContext } from "@app/kernel";
import { activeKeywords, latestSerps } from "../results/latest";
import { EMERGENCY, takesEmergencies } from "../lib/emergency";
import { normalizeTerm } from "../lib/text";
import { profileSearchTerms } from "../schema";
import { fmt } from "./context";
import { forEmergency, type Context, type Draft, type Play } from "./types";

/**
 * The emergency keywords play, which runs only when the owner said the business takes emergency or same-day work
 * (Setup, Settings): nothing here knows it otherwise. People who need it now call the first business that says it takes
 * emergencies. From
 * the emergency searches that showed your profile in the last three months and the emergency keywords you track: the
 * searches nobody watches yet are tracked, and while you're not on Google's first page for them (or don't track
 * them) and your profile doesn't say you take emergency or same-day work, emergency services to tick, named after the
 * searches. Only the owner knows whether they take emergencies, so nothing is added unticked.
 */
export async function emergencyDrafts(
  ctx: AppContext,
  c: Pick<Context, "l" | "profile" | "yourCategories" | "trackedTerms">,
): Promise<Draft[]> {
  if (!takesEmergencies(c.l)) return [];
  const seen = await ctx.db
    .select({ term: profileSearchTerms.term, impressions: sql<number>`sum(${profileSearchTerms.impressions})::int` })
    .from(profileSearchTerms)
    .where(and(eq(profileSearchTerms.locationId, c.l.id), gte(profileSearchTerms.month, sql`current_date - interval '93 days'`)))
    .groupBy(profileSearchTerms.term);
  const searched = seen
    .filter((s) => EMERGENCY.test(s.term))
    .map((s) => ({ term: normalizeTerm(s.term), impressions: s.impressions }))
    .sort((a, b) => b.impressions - a.impressions);
  const tracked = (await activeKeywords(ctx.db, c.l.id)).filter((k) => EMERGENCY.test(k.term));
  if (!searched.length && !tracked.length) return [];
  const position = new Map((await latestSerps(ctx.db, c.l.id)).map((r) => [r.keywordId, r.yourPosition]));
  const weak = tracked.filter((k) => {
    const p = position.get(k.id);
    return p === undefined || p === null || p > 10;
  });
  const untracked = searched.filter((s) => !c.trackedTerms.has(s.term));
  const drafts: Draft[] = untracked.slice(0, 2).map((s) => ({
    kind: "track_keyword",
    title: `Track “${s.term}”`,
    why: "Someone searching this needs help now, and calls the first business that says it can. Tracking it shows where you stand for it.",
    evidence: [`${fmt(s.impressions)} people saw your profile after searching this in the last three months.`],
    payload: { term: s.term, monthlySearches: null, for: "emergency" },
    // The keyword rule's fingerprint, so the same search is never two to-dos.
    fingerprint: `track_keyword:${s.term}`,
    score: 78,
  }));

  const p = c.profile;
  const says = (text: string | null | undefined) => !!text && EMERGENCY.test(text);
  const profileSays =
    !!p && (says(p.description) || p.services.some((s) => says(s.label) || says(s.description)) || c.yourCategories.some(says));
  if (!p || profileSays || (!weak.length && !untracked.length)) return drafts;

  // Services named after the searches, without the place: "emergency dentist austin" → "Emergency dentist".
  const place = [c.l.city, ...c.l.cities].filter((x): x is string => !!x).map((x) => x.split(",")[0]!.toLowerCase());
  const bare = (term: string) =>
    place
      .reduce((t, x) => t.replace(new RegExp(`\\b${x.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "g"), ""), term.toLowerCase())
      .replace(/\b(near me|in|tx|nearby)\b/g, "")
      .replace(/\s+/g, " ")
      .trim();
  const labels = [...new Set([...searched.map((s) => s.term), ...tracked.map((k) => k.term)].map(bare).filter((t) => t.length >= 3))]
    .map((t) => t.charAt(0).toUpperCase() + t.slice(1))
    .filter((t) => !p.services.some((s) => s.label.toLowerCase() === t.toLowerCase()))
    .slice(0, 3);
  if (!labels.some((l) => /same[- ]day/i.test(l))) labels.push("Same-day appointments");
  const where = c.l.city ? ` in ${c.l.city}` : "";
  const reach = p.phone ? `Call ${p.phone}` : "Call us";
  const added = labels.map((label) => ({
    label,
    description: `${label}${where}. ${reach} and we'll see you as soon as we can.`.slice(0, 300),
  }));
  const standing = [
    ...weak.slice(0, 3).map((k) => {
      const at = position.get(k.id);
      return `“${k.term}”: ${at ? `#${at} on Google, not on the first page` : at === null ? "not in Google's results for you" : "not checked yet"}.`;
    }),
    ...untracked.slice(0, 2).map((s) => `“${s.term}”: ${fmt(s.impressions)} saw your profile from it, and nobody tracks it.`),
  ];
  drafts.push({
    kind: "profile_change",
    title: "Say on your profile that you take emergency and same-day work",
    why: "People with an emergency search for it and call the first business that says it can help now. Your profile doesn't say you take emergencies or same-day work. Tick what you offer: each goes on your profile as a service, with a line saying how to reach you.",
    evidence: [...standing, "Your profile's description, services and categories don't mention emergency or same-day work."],
    payload: { field: "services", before: p.services, after: [...p.services, ...added], choose: true, for: "emergency" },
    fingerprint: `profile_change:services:emergency:${labels
      .map((l) => l.toLowerCase())
      .sort()
      .join("|")}`,
    score: 76,
  });
  return drafts;
}

export const play: Play = {
  meta: {
    id: "emergency-keywords",
    title: "Show up for emergency searches",
    summary:
      "Track the emergency and same-day searches people find you with, and while you're not on Google's first page for them, say on your profile that you take that work: emergency services you tick.",
    helps: "keywords",
    kind: "track_keyword",
    picks: true,
    status: "built",
    remaining: null,
    // The owner's answer to "Do you take emergency or same-day work?" (Setup, Settings): the play runs only on a yes.
    needs: "emergency",
    applies: "google",
    watches: "Emergency searches that show your profile, and where you rank for the ones you track",
    // Only you know whether you take emergencies: what it adds is ticked, never applied on its own.
    auto: null,
    idle: "No emergency search found your profile in three months, or your profile already says you take that work and you're on the first page.",
  },
  owns: (_kind, payload) => forEmergency(payload),
  detect: emergencyDrafts,
};
