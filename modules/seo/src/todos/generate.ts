// Writes a Location's to-dos after each check cycle. Every rule reads data the checks already gathered and
// says what it was based on (`evidence`); each to-do has a fingerprint, so one that was applied, dismissed or
// made pointless never comes back. Rules, highest value first:
//   categories   the businesses ahead of you on the map list categories your profile lacks; you tick → profile_change
//   listing      AI answers keep citing a directory                                             → listing
//   keyword      what your profile is found for (Google) or a competitor's site ranks for     → track_keyword
//   description  your profile's description misses the services you track (profile linked)   → profile_change
//   services     services you offer that your profile doesn't list, each with a description      → profile_change
//   rivalServices  what the #1 competitor's customers mention in reviews, as services to pick from → profile_change
//   emergency    only if the owner said they take emergency work: those searches tracked, and the profile saying so → track_keyword, profile_change
//   question     Google's "People also ask" for your keywords                                  → track_question
//   post         you haven't posted on the profile in a month (profile linked)                 → post
//   reviews      some of your newest Google reviews have no reply (profile linked)             → review_replies
//   site         the latest site audit's errors and warnings, one per kind of issue            → site_fix
//   link         pages about a key page's keywords that don't link to it                     → add_link
// When the Organization's Auto-apply is On for a to-do's action, it's applied straight away, unless it's done by
// hand (a listing, a site fix): marking those done would claim work nobody did.
//
// A site fix's fingerprint names the audit where its issue's current streak began. While the issue keeps being found
// it's the same to-do (refreshed with the latest counts while open); once an audit no longer finds it, an open
// one expires, and if the issue comes back later that's a new to-do, even if the old one was marked done.

import { and, desc, eq, gte, inArray, notInArray, sql } from "drizzle-orm";
import { newId, type AppContext } from "@app/kernel";
import { autoApplyFor } from "@app/automation";
import { invoke, type KeywordIdea, type Profile } from "@app/integrations";
import { getLocation, type LocationRow } from "../locations/service";
import { readProfile } from "../profile/service";
import { reviewFacts } from "../reviews/service";
import { syncReviews } from "../reviews/sync";
import {
  activeKeywords,
  activeQuestions,
  citationsOf,
  latestAnswers,
  latestScans,
  latestSerps,
  mentionsOf,
  standingsOf,
} from "../results/latest";
import { EMERGENCY, takesEmergencies, unlessEmergency } from "../lib/emergency";
import { normalizeQuestion, normalizeTerm } from "../lib/text";
import { auditIssues, auditPages, competitorOverrides, places, profileSearchTerms, todos, websites } from "../schema";
import { fixFor } from "../audit/fixes";
import { issueOf, issues, sortFindings, type IssueCode } from "../audit/issues";
import { fixFactsFor, latestAudits } from "../audit/results";
import { pathOf } from "../key-pages/logic";
import { expireAdded, keyPageFacts, linkFingerprint } from "../key-pages/service";
import { DESCRIPTION_MIN } from "../profile/completeness";
import { descriptionDraft, list, serviceBlurb } from "../profile/drafts";
import { serviceTopics, servicesFromRival } from "../profile/suggest";
import { placeFacts } from "../catalog/place-details";
import { meaningless } from "../onboarding/ideas";
import { praise } from "../onboarding/service";
import { kindInfo, payloadSchemas, toChoose, type Helps, type Payload, type TodoKind } from "./kinds";
import { applyTodo } from "./service";

export type Draft<K extends TodoKind = TodoKind> = {
  kind: K;
  title: string;
  why: string;
  evidence: string[];
  payload: Payload<K>;
  fingerprint: string;
  score: number;
  /** The check it moves most, when the kind doesn't say (a site fix). */
  helps?: Helps;
  /** The check it came from (a site fix: the audit). */
  checkId?: string;
};

const fmt = (n: number) => n.toLocaleString("en-US");

type Context = {
  l: LocationRow;
  yourDomain: string | null;
  yourCategories: string[];
  profile: Profile | null;
  /** The businesses ahead of you on the map, most top-3 spots first; the first three with their full profile (place-details.ts). */
  rivals: {
    placeId: string;
    name: string;
    domain: string | null;
    categories: string[];
    primaryCategory: string | null;
    topics: string[];
    spots: number;
  }[];
  trackedTerms: Set<string>;
  trackedQuestions: Set<string>;
};

/** The categories the business lists: the linked profile's, else those kept on its place. */
const categoriesOf = (profile: Profile | null, kept: string[] | undefined) =>
  profile ? [profile.primaryCategory, ...profile.additionalCategories].filter((x): x is string => !!x) : (kept ?? []);

async function gather(ctx: AppContext, orgId: string, locationId: string): Promise<Context> {
  const l = await getLocation(ctx, orgId, locationId);
  const [site] = l.websiteId ? await ctx.db.select({ domain: websites.domain }).from(websites).where(eq(websites.id, l.websiteId)) : [];
  const [own] = l.placeId ? await ctx.db.select({ categories: places.categories }).from(places).where(eq(places.id, l.placeId)) : [];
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
  const bySpots = new Map<string, Context["rivals"][number]>();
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
    yourCategories: categoriesOf(profile, own?.categories),
    profile,
    rivals,
    trackedTerms: new Set((await activeKeywords(ctx.db, l.id)).map((k) => k.term)),
    trackedQuestions: new Set((await activeQuestions(ctx.db, l.id)).map((q) => q.text.toLowerCase())),
  };
}

// ---------- Rules ----------

/** Google allows a main category and up to 9 more. */
const MORE_CATEGORIES = 9;

/**
 * The "steal their categories" play. The businesses ahead of you on the map, with every category their profile lists
 * (place-details.ts): a category at least two of the top three list, or the one first on the map lists, that your
 * profile doesn't. The owner ticks the ones that describe the business: each is a search Google can show it for, and a
 * wrong one shows it to people looking for something else.
 */
function categoriesRule(c: Context, max = 5): Draft<"profile_change">[] {
  const top = c.rivals.slice(0, 3);
  const first = top[0];
  if (!first || !c.yourCategories.length) return [];
  const mine = new Set(c.yourCategories.map((x) => x.toLowerCase()));
  const who = new Map<string, { name: string; by: string[] }>();
  for (const r of top)
    for (const cat of r.categories) {
      if (mine.has(cat.toLowerCase())) continue;
      const k = cat.toLowerCase();
      const held = who.get(k) ?? { name: cat, by: [] };
      if (!held.by.includes(r.name)) held.by.push(r.name);
      who.set(k, held);
    }
  const room = MORE_CATEGORIES + 1 - c.yourCategories.length;
  const missing = unlessEmergency(c.l, [...who.values()], (x) => x.name)
    .filter((x) => x.by.length >= 2 || x.by.includes(first.name))
    .sort((a, b) => b.by.length - a.by.length)
    .slice(0, Math.min(max, room));
  if (!missing.length) return [];
  const added = missing.map((m) => m.name);
  const yourMain = c.profile?.primaryCategory ?? c.yourCategories[0];
  const mainDiffers = first.primaryCategory && yourMain && first.primaryCategory.toLowerCase() !== yourMain.toLowerCase();
  return [
    {
      kind: "profile_change",
      title:
        added.length === 1
          ? `Add “${added[0]}”, a category the businesses ahead of you use`
          : `Add the categories the businesses ahead of you use`,
      why: `Google shows a business for searches that match its categories. The businesses ahead of you on the map list ${added.length === 1 ? "this one" : "these"} and you don't. Tick the ones that describe what you do.`,
      // Who lists each one is said beside it, in the list to tick.
      evidence: [
        `${first.name} is in the top 3 on more of your map than anyone else; the categories are from its profile and the next two's.`,
        ...(mainDiffers ? [`${first.name}'s main category is “${first.primaryCategory}”; yours is “${yourMain}”.`] : []),
      ],
      payload: {
        field: "categories",
        before: c.yourCategories,
        after: [...c.yourCategories, ...added],
        from: { name: first.name, placeId: first.placeId },
        notes: Object.fromEntries(missing.map((m) => [m.name, `Listed by ${list(m.by)}`])),
      },
      fingerprint: `profile_change:categories:${added
        .map((a) => a.toLowerCase())
        .sort()
        .join("|")}`,
      score: 90,
    },
  ];
}

async function listingRule(ctx: AppContext, c: Context): Promise<Draft<"listing">[]> {
  const answers = await latestAnswers(ctx.db, c.l.id);
  if (answers.length < 3) return [];
  const cites = await citationsOf(
    ctx.db,
    answers.map((a) => a.id),
  );
  const known = new Set([...c.rivals.map((r) => r.domain), c.yourDomain].filter(Boolean));
  const byDomain = new Map<string, Set<string>>();
  for (const x of cites) if (!known.has(x.domain)) byDomain.set(x.domain, new Set([...(byDomain.get(x.domain) ?? []), x.answerId]));
  const mentions = await mentionsOf(
    ctx.db,
    answers.map((a) => a.id),
  );
  return [...byDomain]
    .filter(([, ids]) => ids.size >= 2)
    .sort((a, b) => b[1].size - a[1].size)
    .slice(0, 2)
    .map(([domain, ids]) => {
      const named = [...new Set(mentions.filter((m) => ids.has(m.answerId) && m.placeId !== c.l.placeId).map((m) => m.name))].slice(0, 3);
      return {
        kind: "listing" as const,
        title: `Get listed on ${domain}`,
        why: "AI assistants lean on this site when they recommend businesses like yours. Being listed there is how a business gets named.",
        evidence: [
          `Cited in ${ids.size} of ${answers.length} AI answers.`,
          ...(named.length ? [`Those answers named ${list(named)}.`] : []),
        ],
        payload: { domain, citedIn: ids.size, answers: answers.length },
        fingerprint: `listing:${domain}`,
        score: 70 + ids.size,
      };
    });
}

async function keywordRule(ctx: AppContext, orgId: string, c: Context, runId: string | null): Promise<Draft<"track_keyword">[]> {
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
      orgId,
      "search.keywords",
      { op: "ideas", domain: rival.domain, seeds: [], countryCode: c.l.countryCode, languageCode: c.l.languageCode, limit: 50 },
      { runId },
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

function descriptionRule(c: Context): Draft<"profile_change">[] {
  if (!c.profile) return [];
  const before = c.profile.description ?? "";
  const lower = before.toLowerCase();
  const missing = unlessEmergency(c.l, c.l.services, (s) => s)
    .filter((s) => !lower.includes(s.toLowerCase()))
    .slice(0, 4);
  if (before.length >= DESCRIPTION_MIN && !missing.length) return [];
  const after = descriptionDraft(c.l, c.profile);
  if (after.length < 20 || after === before) return [];
  return [
    {
      kind: "profile_change",
      title: before ? "Say what you offer in your description" : "Add a description to your Google Business Profile",
      why: before
        ? "Your description doesn't name the services people search for."
        : "Your profile has no description, so Google has less to match searches with.",
      evidence: missing.length
        ? [`It doesn't mention ${list(missing.map((m) => `“${m}”`))}.`]
        : [`It's ${before.length} characters; Google allows 750.`],
      payload: { field: "description", before, after },
      fingerprint: `profile_change:description:${after.length}:${after.slice(0, 40).toLowerCase()}`,
      score: 55,
    },
  ];
}

function servicesRule(c: Context): Draft<"profile_change">[] {
  if (!c.profile) return [];
  const listed = new Set(c.profile.services.map((s) => s.label.toLowerCase()));
  const missing = unlessEmergency(c.l, c.l.services, (s) => s)
    .filter((s) => s.length >= 2 && s.length <= 140 && !listed.has(s.toLowerCase()))
    .slice(0, 10);
  if (!missing.length) return [];
  const { phone } = c.profile;
  const after = [...c.profile.services, ...missing.map((label) => ({ label, description: serviceBlurb(c.l, phone, label) }))];
  return [
    {
      kind: "profile_change",
      title: missing.length === 1 ? `Add “${missing[0]}” to your profile's services` : `Add ${missing.length} services to your profile`,
      why: "Services on your profile, each with a description, are what Google matches searches for that service to.",
      evidence: [
        c.profile.services.length
          ? `Your profile lists ${c.profile.services.length} ${c.profile.services.length === 1 ? "service" : "services"} and not ${list(missing.map((m) => `“${m}”`))}.`
          : `Your profile lists no services. You offer ${list(missing.map((m) => `“${m}”`))}.`,
      ],
      payload: { field: "services", before: c.profile.services, after },
      fingerprint: `profile_change:services:${missing
        .map((m) => m.toLowerCase())
        .sort()
        .join("|")}`,
      score: 65,
    },
  ];
}

/**
 * The "copy the #1 competitor's services" play. Google shows no business's service list to anyone but its owner, so
 * this reads what the competitor first on your map is known for: the topics its customers mention in reviews. The
 * ones your profile doesn't list become services, named and described (service and city) by a model when one is set up.
 * The owner ticks the ones they offer: the to-do carries `from`, so it's never applied whole. A new to-do comes only
 * when the competitor or its topics change, so the model isn't asked every cycle.
 */
async function rivalServicesRule(ctx: AppContext, c: Context): Promise<Draft<"profile_change">[]> {
  const rival = c.rivals[0];
  if (!c.profile || !rival?.topics.length) return [];
  const listed = [...c.profile.services.map((s) => s.label), ...c.l.services].map((s) => s.toLowerCase());
  const known = (t: string) => listed.some((x) => x === t.toLowerCase() || x.includes(t.toLowerCase()) || t.toLowerCase().includes(x));
  const topics = unlessEmergency(
    c.l,
    serviceTopics(rival.topics, (t) => praise.test(t), meaningless),
    (t) => t,
  ).filter((t) => !known(t));
  if (!topics.length) return [];
  const fingerprint = `profile_change:services:from:${rival.placeId}:${topics
    .map((t) => t.toLowerCase())
    .sort()
    .join("|")}`;
  const [seen] = await ctx.db
    .select({ id: todos.id })
    .from(todos)
    .where(and(eq(todos.locationId, c.l.id), eq(todos.fingerprint, fingerprint)));
  if (seen) return [];
  const { services } = await servicesFromRival(ctx, c.l, c.profile, rival, topics);
  if (!services.length) return [];
  const where = c.l.city ? ` and ${c.l.city}` : "";
  return [
    {
      kind: "profile_change",
      title: `Add the services ${rival.name} is known for, that you offer`,
      why: `${rival.name} leads you on Google Maps. Its customers name these services in reviews, and your profile doesn't list them. Tick the ones you offer: each goes on your profile with a description that names the service${where}.`,
      evidence: [
        `${rival.name} is in the top 3 on more of your map than anyone else.`,
        `Its customers mention ${list(topics.slice(0, 6).map((t) => `“${t}”`))}.`,
      ],
      payload: {
        field: "services",
        before: c.profile.services,
        after: [...c.profile.services, ...services],
        from: { name: rival.name, placeId: rival.placeId },
      },
      fingerprint,
      score: 70,
    },
  ];
}

/**
 * The emergency keywords play, which runs only when the owner said the business takes emergency or same-day work
 * (Setup, Settings): nothing here knows it otherwise. People who need it now call the first business that says it takes
 * emergencies. From
 * the emergency searches that showed your profile in the last three months and the emergency keywords you track: the
 * searches nobody watches yet are tracked, and while you're not on Google's first page for them (or don't track
 * them) and your profile doesn't say you take emergency or same-day work, emergency services to tick, named after the
 * searches. Only the owner knows whether they take emergencies, so nothing is added unticked.
 */
async function emergencyRule(ctx: AppContext, c: Pick<Context, "l" | "profile" | "yourCategories" | "trackedTerms">): Promise<Draft[]> {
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

async function questionRule(ctx: AppContext, c: Context): Promise<Draft<"track_question">[]> {
  const serps = await latestSerps(ctx.db, c.l.id);
  const seen = new Map<string, number>();
  for (const s of serps) for (const q of s.peopleAlsoAsk) seen.set(normalizeQuestion(q), (seen.get(normalizeQuestion(q)) ?? 0) + 1);
  return [...seen]
    .filter(([q]) => !c.trackedQuestions.has(q.toLowerCase()))
    .sort((a, b) => b[1] - a[1])
    .slice(0, 2)
    .map(([text, n]) => ({
      kind: "track_question" as const,
      title: `Track “${text}”`,
      why: "People ask this on Google, so they ask AI assistants too. Tracking it shows whether they recommend you.",
      evidence: [`Google shows it under “People also ask” for ${n} of your keywords.`],
      payload: { text },
      fingerprint: `track_question:${text.toLowerCase()}`,
      score: 35 + n,
    }));
}

async function postRule(ctx: AppContext, c: Context): Promise<Draft<"post">[]> {
  if (!c.profile) return [];
  const [last] = await ctx.db
    .select({
      open: sql<number>`count(*) filter (where ${todos.status} = 'open')::int`,
      at: sql<Date | null>`max(${todos.decidedAt}) filter (where ${todos.status} = 'applied')`,
    })
    .from(todos)
    .where(and(eq(todos.locationId, c.l.id), eq(todos.kind, "post")));
  if (last?.open) return [];
  const lastAt = last?.at ? new Date(last.at) : null;
  if (lastAt && Date.now() - lastAt.getTime() < 28 * 86_400_000) return [];
  const service = c.l.services[0];
  const text = [
    service ? `Looking for ${service.toLowerCase()}${c.l.city ? ` in ${c.l.city}` : ""}?` : `Thank you for choosing ${c.l.name}.`,
    `${c.l.name} is here to help${c.l.services.length > 1 ? `, with ${list(c.l.services.slice(1, 4).map((s) => s.toLowerCase()))} too` : ""}.`,
    c.profile.phone ? `Call ${c.profile.phone} or book online.` : "Book online today.",
  ].join(" ");
  const week = Math.floor(Date.now() / (7 * 86_400_000));
  return [
    {
      kind: "post",
      title: service ? `Post about ${service.toLowerCase()}` : "Post an update on your Google Business Profile",
      why: "Recent posts show on your profile and tell Google the business is active.",
      evidence: [
        lastAt
          ? `Your last post from here was ${Math.round((Date.now() - lastAt.getTime()) / (7 * 86_400_000))} weeks ago.`
          : "You haven't posted from here yet.",
      ],
      payload: { text },
      fingerprint: `post:${week}`,
      score: 30,
    },
  ];
}

/**
 * Reviews with no reply, among those kept from the profile (reviews/sync.ts). One to-do per Location while any is left:
 * it takes the latest counts while open (its fingerprint stays), and once every one has a reply it expires, so the next
 * unanswered review starts a new one. A new to-do is named for the newest unanswered review, so dismissing it stays
 * dismissed until a review newer than that one comes in.
 *
 * Run after each check cycle, with the daily profile sync, and whenever the Reviews page has just read the reviews, so
 * it's there without waiting for the next cycle. Nothing changes when the reviews have never been read.
 */
export async function refreshReviewReplies(ctx: AppContext, l: LocationRow): Promise<number> {
  if (!l.gbpLocationName) return 0;
  await syncReviews(ctx, l, { maxAgeMs: 5 * 60_000 }).catch(() => undefined);
  const f = await reviewFacts(ctx, l.id);
  if (!f) return 0;
  if (!f.unanswered || !f.newestId) {
    await ctx.db
      .update(todos)
      .set({ status: "expired", decidedAt: new Date() })
      .where(and(eq(todos.locationId, l.id), eq(todos.kind, "review_replies"), eq(todos.status, "open")));
    return 0;
  }
  const [existing] = await ctx.db
    .select({ fingerprint: todos.fingerprint })
    .from(todos)
    .where(and(eq(todos.locationId, l.id), eq(todos.kind, "review_replies"), eq(todos.status, "open")));
  // One that left because every review was answered comes back when reviews wait again (a dismissed one stays dismissed).
  if (!existing)
    await ctx.db
      .update(todos)
      .set({ status: "open", decidedAt: null })
      .where(
        and(
          eq(todos.locationId, l.id),
          eq(todos.kind, "review_replies"),
          eq(todos.fingerprint, `review_replies:${f.newestId}`),
          eq(todos.status, "expired"),
        ),
      );
  const oldestDays = f.oldest ? Math.max(0, Math.floor((Date.now() - f.oldest.getTime()) / 86_400_000)) : 0;
  const n = f.unanswered;
  return store(ctx, l.organizationId, l.id, [
    {
      kind: "review_replies",
      title: `Reply to ${n} Google ${n === 1 ? "review" : "reviews"}`,
      why: "A reply is the part of a review the business controls. People reading your reviews see whether you answer, and the unhappy ones most of all.",
      evidence: [
        `${n} of your ${f.total} reviews ${n === 1 ? "has" : "have"} no reply.`,
        ...(f.low ? [`${f.low} ${f.low === 1 ? "is" : "are"} 1 or 2 stars.`] : []),
        `The oldest has waited ${oldestDays === 0 ? "less than a day" : `${oldestDays} ${oldestDays === 1 ? "day" : "days"}`}.`,
      ],
      payload: { unanswered: n, shown: f.total, low: f.low, oldestDays },
      fingerprint: existing?.fingerprint ?? `review_replies:${f.newestId}`,
      score: 50 + Math.min(15, n * 2) + (f.low ? 10 : 0),
    },
  ]);
}

/** The latest site audit's errors and warnings, one to-do per kind of issue. Notices stay on the audit page. */
async function siteRule(ctx: AppContext, c: Context): Promise<Draft<"site_fix">[]> {
  const audits = await latestAudits(ctx.db, c.l.id);
  const now = audits[0];
  if (!now) return [];
  const all = await ctx.db
    .select()
    .from(auditIssues)
    .where(
      inArray(
        auditIssues.checkId,
        audits.map((a) => a.checkId),
      ),
    );
  const found = sortFindings(
    all
      .filter((f) => f.checkId === now.checkId && issueOf(f.code)?.severity !== "notice")
      .map((f) => ({ ...f, code: f.code as IssueCode })),
  );
  if (!found.length) return [];
  const facts = await fixFactsFor(ctx.db, c.l, now.homeUrl);
  const when = now.checkedAt.toLocaleDateString("en-US", { month: "short", day: "numeric" });
  const drafts: Draft<"site_fix">[] = [];
  for (const f of found) {
    const info = issues[f.code];
    // Where this issue's streak began: the oldest audit in the unbroken run of audits that found it.
    let start = now.checkId;
    for (const a of audits) {
      if (!all.some((x) => x.checkId === a.checkId && x.code === f.code)) break;
      start = a.checkId;
    }
    const sample =
      info.per === "page"
        ? (
            await ctx.db
              .select({ url: auditPages.url })
              .from(auditPages)
              .where(and(eq(auditPages.checkId, now.checkId), sql`${f.code} = any(${auditPages.issues})`))
              .orderBy(auditPages.url)
              .limit(5)
          ).map((r) => r.url)
        : f.items.slice(0, 5);
    const fix = fixFor(f.code, f.items, facts);
    drafts.push({
      kind: "site_fix",
      title: info.todo(f.count),
      why: info.why,
      evidence: [
        info.per === "page"
          ? `Found on ${fmt(f.count)} ${f.count === 1 ? "page" : "pages"} of ${now.domain} in the audit of ${when}.`
          : `Found in the audit of ${now.domain} on ${when}.`,
        ...(info.per === "page" ? sample.slice(0, 3) : f.items.length ? [list(f.items.slice(0, 6))] : []),
      ],
      payload: { code: f.code, count: f.count, items: f.items, sample, helps: info.helps, steps: fix.steps, snippet: fix.snippet },
      fingerprint: `site_fix:${f.code}:${start}`,
      score: (info.severity === "error" ? 80 : 40) + Math.min(10, f.count),
      helps: info.helps[0],
      checkId: now.checkId,
    });
  }
  return drafts;
}

/**
 * Links worth adding, from the latest crawl: one to-do per key page, naming up to three pages about its keywords
 * that don't link to it, and the words to link with. With Search Console linked, those are the pages that get the most
 * clicks from Google (key-pages/logic.ts). While it's open it takes the latest pages; once the crawl finds
 * the links (or the page stops being a key page, or its keywords change) it expires.
 */
async function linkRule(ctx: AppContext, l: LocationRow): Promise<Draft<"add_link">[]> {
  const facts = await keyPageFacts(ctx.db, l);
  if (!facts) return [];
  const when = facts.audit.checkedAt.toLocaleDateString("en-US", { month: "short", day: "numeric" });
  const drafts = facts.keyPages.flatMap((k): Draft<"add_link">[] => {
    if (!k.url || !k.keyword || !k.from.length) return [];
    const n = k.from.length;
    const payload = { keyword: k.keyword, monthlySearches: k.monthlySearches, to: k.url, from: k.from };
    const clicked = k.from.filter((f) => (f.clicks ?? 0) > 0);
    return [
      {
        kind: "add_link",
        title: `Link to ${k.path} from ${n} ${n === 1 ? "page" : "pages"} about "${k.keyword}"`,
        why: `${k.path} is a key page, and pages about "${k.keyword}" don't link to it. Links whose words name the keyword tell Google which page to show for it, and pass on some of the linking page's weight.`,
        evidence: [
          `${k.path} is a key page for "${k.keyword}", with ${k.linksIn} ${k.linksIn === 1 ? "page" : "pages"} of ${facts.audit.domain} linking to it.`,
          ...(k.monthlySearches ? [`About ${fmt(k.monthlySearches)} searches a month.`] : []),
          `Found in the crawl of ${facts.audit.domain} on ${when}: ${list(k.from.map((f) => pathOf(f.url)))} ${n === 1 ? "doesn't" : "don't"} link there.`,
          ...(clicked.length
            ? [
                `From Search Console, the last 28 days: ${list(clicked.map((f) => `${pathOf(f.url)} got ${fmt(f.clicks!)} ${f.clicks === 1 ? "click" : "clicks"}`))} from Google. A link from a page people reach passes on more.`,
              ]
            : []),
        ],
        payload,
        fingerprint: linkFingerprint({ path: k.path, keyword: k.keyword }),
        score: 45 + Math.min(15, Math.round((k.monthlySearches ?? 0) / 200)),
        checkId: facts.audit.checkId,
      },
    ];
  });
  await expireAdded(
    ctx.db,
    l.id,
    drafts.map((d) => d.fingerprint),
  );
  return drafts;
}

/**
 * A list to tick that a newer one replaces: the categories or services the competitors offer change as their profiles
 * do, and each set is its own to-do, so the open ones of an older set leave when a newer set is written. One asked for
 * on a competitor's page is kept.
 */
async function expireSuperseded(ctx: AppContext, locationId: string, drafts: Draft[]): Promise<void> {
  for (const field of ["categories", "services"] as const) {
    const now = drafts.filter(
      (d) =>
        d.kind === "profile_change" &&
        (d.payload as { field: string; from?: unknown }).field === field &&
        (d.payload as { from?: unknown }).from,
    );
    if (!now.length) continue;
    await ctx.db
      .update(todos)
      .set({ status: "expired", decidedAt: new Date() })
      .where(
        and(
          eq(todos.locationId, locationId),
          eq(todos.kind, "profile_change"),
          eq(todos.status, "open"),
          sql`${todos.payload}->>'field' = ${field}`,
          sql`${todos.payload} ? 'from'`,
          sql`not (${todos.evidence}::text like '%asked for on its page%')`,
          notInArray(
            todos.fingerprint,
            now.map((d) => d.fingerprint),
          ),
        ),
      );
  }
}

/** Open site fixes for issues the latest audit no longer found: fixed, so they leave the plan. */
async function expireFixed(ctx: AppContext, locationId: string): Promise<void> {
  const [now] = await latestAudits(ctx.db, locationId, 1);
  if (!now) return;
  const found = (await ctx.db.select({ code: auditIssues.code }).from(auditIssues).where(eq(auditIssues.checkId, now.checkId))).map(
    (r) => r.code,
  );
  await ctx.db
    .update(todos)
    .set({ status: "expired", decidedAt: new Date() })
    .where(
      and(
        eq(todos.locationId, locationId),
        eq(todos.kind, "site_fix"),
        eq(todos.status, "open"),
        found.length ? notInArray(sql<string>`${todos.payload}->>'code'`, found) : undefined,
      ),
    );
}

// ---------- Writing them ----------

/** Runs every rule for a Location and stores what's new. Returns how many were added. */
export async function generateTodos(ctx: AppContext, orgId: string, locationId: string, runId: string | null = null): Promise<number> {
  const c = await gather(ctx, orgId, locationId);
  const drafts: Draft[] = [
    ...categoriesRule(c),
    ...(await emergencyRule(ctx, c)),
    ...(await listingRule(ctx, c)),
    ...(await keywordRule(ctx, orgId, c, runId)),
    ...descriptionRule(c),
    ...servicesRule(c),
    ...(await rivalServicesRule(ctx, c)),
    ...(await questionRule(ctx, c)),
    ...(await postRule(ctx, c)),
    ...(await siteRule(ctx, c)),
    ...(await linkRule(ctx, c.l)),
  ];
  await expireFixed(ctx, locationId);
  await expireSuperseded(ctx, locationId, drafts);
  // Every review answered: the to-do is done, whoever answered them.
  const reviews = c.profile ? await refreshReviewReplies(ctx, c.l) : 0;
  return reviews + (await store(ctx, orgId, locationId, drafts));
}

/** Stores new to-dos, refreshes ones still open, and applies the new ones Auto-apply is On for. Returns how many were added. */
async function store(ctx: AppContext, orgId: string, locationId: string, drafts: Draft[]): Promise<number> {
  let added = 0;
  for (const d of drafts) {
    const payload = payloadSchemas[d.kind].parse(d.payload) as Record<string, unknown>;
    const id = newId();
    const [row] = await ctx.db
      .insert(todos)
      .values({
        id,
        organizationId: orgId,
        locationId,
        kind: d.kind,
        helps: d.helps ?? kindInfo[d.kind].helps,
        title: d.title,
        why: d.why,
        evidence: d.evidence,
        payload,
        fingerprint: d.fingerprint,
        status: "open",
        score: d.score,
        checkId: d.checkId ?? null,
      })
      .onConflictDoNothing()
      .returning({ id: todos.id });
    if (!row) {
      // Still found: an open site fix takes the latest counts, pages and fix; a link to add, the latest pages; reviews to reply to, the latest counts.
      if (d.kind === "site_fix" || d.kind === "add_link" || d.kind === "review_replies")
        await ctx.db
          .update(todos)
          .set({ title: d.title, evidence: d.evidence, payload, score: d.score, checkId: d.checkId ?? null })
          .where(and(eq(todos.locationId, locationId), eq(todos.fingerprint, d.fingerprint), eq(todos.status, "open")));
      continue;
    }
    added++;
    if (
      !kindInfo[d.kind].byHand &&
      !toChoose(d.kind, payload) &&
      (await autoApplyFor(ctx, orgId, `seo.${kindInfo[d.kind].action}`)) === "on"
    )
      await applyTodo(ctx, { organizationId: orgId, userId: null, actorType: "assistant" }, row.id).catch(() => undefined);
  }
  return added;
}

/**
 * Writes the emergency play's to-dos now, for a Location whose owner just said it takes emergency work (ADR 0046). Only
 * that rule runs, over what the checks already stored (searches that showed the profile, tracked keywords and their
 * latest positions) and the profile as Google has it now, so it asks no paid search and no model. The other rules wait
 * for the next check. Returns how many were added; none when the answer isn't a yes.
 */
export async function refreshEmergency(ctx: AppContext, orgId: string, locationId: string): Promise<number> {
  const l = await getLocation(ctx, orgId, locationId);
  if (!takesEmergencies(l)) return 0;
  const profile = await readProfile(ctx, l).catch(() => null);
  const [own] = l.placeId ? await ctx.db.select({ categories: places.categories }).from(places).where(eq(places.id, l.placeId)) : [];
  const trackedTerms = new Set((await activeKeywords(ctx.db, l.id)).map((k) => k.term));
  const drafts = await emergencyRule(ctx, { l, profile, yourCategories: categoriesOf(profile, own?.categories), trackedTerms });
  return store(ctx, orgId, locationId, drafts);
}

/** Refreshes the links to add after the key pages change, without the other rules (some of which ask the providers). */
export async function refreshLinksToAdd(ctx: AppContext, orgId: string, locationId: string): Promise<number> {
  const l = await getLocation(ctx, orgId, locationId);
  return store(ctx, orgId, locationId, await linkRule(ctx, l));
}

/**
 * To-dos from one competitor, asked for on its page: the categories it lists that you don't, and the services its
 * customers mention that your profile doesn't list, each to tick (ADR 0044). What it adds joins the open to-do of the
 * same field when there is one (one list of categories to tick, not one per competitor); otherwise it's a new to-do,
 * and one dismissed before opens again, since it's asked for. Returns each one's id, so the page can open it.
 */
export async function todosFromPlace(
  ctx: AppContext,
  orgId: string,
  locationId: string,
  placeId: string,
): Promise<{ categories: string | null; services: string | null }> {
  const c = await gather(ctx, orgId, locationId);
  const facts = (await placeFacts(ctx, c.l, [placeId], 1)).get(placeId);
  if (!facts) return { categories: null, services: null };
  const [p] = await ctx.db.select({ name: places.name, domain: places.domain }).from(places).where(eq(places.id, placeId));
  const one: Context = {
    ...c,
    rivals: [
      {
        placeId,
        name: p!.name,
        domain: p!.domain,
        categories: facts.categories,
        primaryCategory: facts.primaryCategory,
        topics: facts.topics,
        spots: 0,
      },
    ],
  };
  const asked = `From ${p!.name}'s Google profile, asked for on its page.`;
  // Every category the page shows it has, so whichever is ticked there is one the to-do offers.
  const drafts = [...categoriesRule(one, MORE_CATEGORIES), ...(await rivalServicesRule(ctx, one))].map((d) => ({
    ...d,
    evidence: [asked, ...d.evidence.slice(1)],
  }));
  const out = { categories: null as string | null, services: null as string | null };
  for (const d of drafts as Draft<"profile_change">[]) {
    const field = d.payload.field as "categories" | "services";
    out[field] = (await joinOpen(ctx, locationId, d, p!.name)) ?? (await storeOrReopen(ctx, orgId, locationId, d));
  }
  // The rule makes no new services to-do for topics it has offered before; asked for again, that one comes back.
  if (!out.services) {
    const [before] = await ctx.db
      .select({ id: todos.id, status: todos.status })
      .from(todos)
      .where(and(eq(todos.locationId, locationId), sql`${todos.fingerprint} like ${`profile_change:services:from:${placeId}:%`}`))
      .orderBy(desc(todos.createdAt))
      .limit(1);
    if (before && before.status !== "applied") {
      if (before.status !== "open")
        await ctx.db.update(todos).set({ status: "open", decidedBy: null, decidedAt: null }).where(eq(todos.id, before.id));
      out.services = before.id;
    }
  }
  return out;
}

/** Adds a draft's additions to the open to-do of its field that's chosen from, if there is one; returns its id. */
async function joinOpen(ctx: AppContext, locationId: string, d: Draft<"profile_change">, from: string): Promise<string | null> {
  const field = d.payload.field;
  const [open] = await ctx.db
    .select()
    .from(todos)
    .where(
      and(
        eq(todos.locationId, locationId),
        eq(todos.kind, "profile_change"),
        eq(todos.status, "open"),
        sql`${todos.payload}->>'field' = ${field}`,
        sql`${todos.payload} ? 'from'`,
      ),
    )
    .orderBy(desc(todos.createdAt))
    .limit(1);
  if (!open) return null;
  const name = (x: unknown) => (typeof x === "string" ? x : (x as { label: string }).label).toLowerCase();
  const have = new Set((open.payload.after as unknown[]).map(name));
  const more = (d.payload.after as unknown[]).filter((x) => !have.has(name(x)));
  if (more.length) {
    const notes: Record<string, string> = { ...(open.payload.notes as Record<string, string> | undefined) };
    for (const x of more) if (typeof x === "string") notes[x] = `Listed by ${from}`;
    const payload = payloadSchemas.profile_change.parse({
      ...open.payload,
      after: [...(open.payload.after as unknown[]), ...more],
      ...(field === "categories" && { notes }),
    }) as Record<string, unknown>;
    // A list of more than one competitor's services no longer names one of them.
    const mixed = field === "services" && (open.payload.from as { name?: string } | undefined)?.name !== from;
    await ctx.db
      .update(todos)
      .set({
        ...(mixed && {
          title: "Add the services your competitors are known for, that you offer",
          why: "Customers of the businesses you compete with name these services in their reviews, and your profile doesn't list them. Tick the ones you offer: each goes on your profile with a description that names the service and your city.",
        }),
        payload,
        evidence: [
          ...open.evidence,
          `${from} adds ${list(more.map((x) => `“${typeof x === "string" ? x : (x as { label: string }).label}”`))}, asked for on its page.`,
        ],
      })
      .where(eq(todos.id, open.id));
  }
  return open.id;
}

/** Stores a draft, or finds the to-do it already is, opening it again if it was dismissed or expired. */
async function storeOrReopen(ctx: AppContext, orgId: string, locationId: string, d: Draft): Promise<string | null> {
  await store(ctx, orgId, locationId, [d]);
  const [row] = await ctx.db
    .select({ id: todos.id, status: todos.status })
    .from(todos)
    .where(and(eq(todos.locationId, locationId), eq(todos.fingerprint, d.fingerprint)));
  if (!row) return null;
  if (row.status === "dismissed" || row.status === "expired")
    await ctx.db.update(todos).set({ status: "open", decidedBy: null, decidedAt: null }).where(eq(todos.id, row.id));
  return row.id;
}
