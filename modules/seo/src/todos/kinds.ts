// The kinds of to-do: what each one carries, which check it should move, the action applying it needs, and the
// automation Task kind that applies it. Payloads are checked by zod when a to-do is written and when it's applied.

import { z } from "zod";
import type { SeoAction } from "../access";

export const todoKinds = [
  "track_keyword",
  "track_question",
  "profile_change",
  "post",
  "listing",
  "site_fix",
  "add_link",
  "review_replies",
  "get_link",
  "redirect",
] as const;
export type TodoKind = (typeof todoKinds)[number];

/** The check a to-do should move. */
export type Helps = "maps" | "keywords" | "ai";
const helps = z.enum(["maps", "keywords", "ai"]);

/** Where a to-do comes from, as the To-do list groups them. */
export type Source = "tracking" | "profile" | "listings" | "audit" | "key_pages" | "backlinks";

const serviceItems = z.array(z.object({ label: z.string().min(2).max(140), description: z.string().max(300) }));
/**
 * The competitor the additions were taken from. With it, the owner chooses which to add (applyTodo's `keep`): only they
 * know what they offer, so such a to-do is never applied whole, by Auto-apply or the assistant.
 */
const from = z.object({ name: z.string(), placeId: z.string() }).optional();
/** Of those, the ones the owner ticked when it was applied; Undo clears it, so the whole list is offered again. */
const kept = z.array(z.string()).optional();
/** A line per addition saying where it came from ("Listed by A and B"), shown under it in the list to tick. */
const notes = z.record(z.string(), z.string()).optional();
/** The play a to-do serves when its kind doesn't say (plays.ts, playOf): an emergency search, or emergency services. */
const forPlay = z.literal("emergency").optional();
/** Additions the owner chooses from that didn't come from a competitor (emergency services): only they know. */
const choose = z.literal(true).optional();

export const payloadSchemas = {
  track_keyword: z.object({ term: z.string().min(2), monthlySearches: z.number().nullable(), for: forPlay }),
  track_question: z.object({ text: z.string().min(8) }),
  profile_change: z.discriminatedUnion("field", [
    z.object({ field: z.literal("categories"), before: z.array(z.string()), after: z.array(z.string()), from, kept, notes }),
    z.object({ field: z.literal("description"), before: z.string(), after: z.string().min(20).max(750) }),
    // Google allows 300 characters a service description and 140 a name.
    z.object({ field: z.literal("services"), before: serviceItems, after: serviceItems.min(1), from, kept, choose, for: forPlay }),
  ]),
  post: z.object({ text: z.string().min(20).max(1500) }),
  listing: z.object({ domain: z.string(), citedIn: z.number(), answers: z.number() }),
  // One kind of issue a site audit found, with how to fix it (audit/fixes.ts). `helps` is every check it holds back.
  site_fix: z.object({
    code: z.string(),
    count: z.number().int().min(1),
    items: z.array(z.string()),
    sample: z.array(z.string()),
    helps: z.array(helps).min(1),
    steps: z.array(z.string()).min(1),
    snippet: z.object({ label: z.string(), text: z.string() }).nullable(),
  }),
  // Links to a key page from pages about its keywords (key-pages/logic.ts). `keyword` is the words to link with.
  add_link: z.object({
    keyword: z.string(),
    monthlySearches: z.number().nullable(),
    to: z.string(),
    // `clicks`: what the page got from Google search in Search Console's last 28 days, when the website is linked.
    from: z.array(z.object({ url: z.string(), title: z.string().nullable(), clicks: z.number().optional() })).min(1),
  }),
  // Reviews with no reply, among the newest ones read (reviews/service.ts). It refreshes while open and leaves once none is left.
  review_replies: z.object({
    unanswered: z.number().int().min(1),
    shown: z.number().int().min(1),
    /** How many of the unanswered are 1 or 2 stars. */
    low: z.number().int().min(0),
    /** Days the oldest unanswered review has waited. */
    oldestDays: z.number().int().min(0),
  }),
  // A website linking to competitors and not to you (backlinks/logic.ts): a directory to list yourself on, or a site
  // to ask. `helps` is every check a link from it moves.
  get_link: z.object({
    domain: z.string(),
    rank: z.number().nullable(),
    directory: z.boolean(),
    linksTo: z.array(z.object({ domain: z.string(), name: z.string() })).min(1),
    /** Its pages that link to competitors (a few, the most competitors first): where to ask, or theirs to copy. */
    pages: z
      .array(z.object({ url: z.string(), title: z.string().nullable(), linksTo: z.array(z.string()) }))
      .max(3)
      .default([]),
    helps: z.array(helps).min(1),
  }),
  // A page of the site other websites link to that's gone: a permanent redirect to `to` keeps their visitors.
  redirect: z.object({
    url: z.string(),
    path: z.string(),
    statusCode: z.number().nullable(),
    sites: z.number().int().min(1),
    from: z.array(z.object({ url: z.string(), domain: z.string(), anchor: z.string().nullable() })),
    to: z.string(),
  }),
} satisfies Record<TodoKind, z.ZodType>;

export type Payload<K extends TodoKind> = z.infer<(typeof payloadSchemas)[K]>;

/**
 * Per kind: the check it moves (a site fix's own `helps` says which, per issue), the action applying it needs, the
 * Task kind that applies it, whether it needs the Google Business Profile linked, and whether it's done by hand. A kind done
 * by hand is only marked done, so Auto-apply never applies it: nobody has done the work.
 */
export const kindInfo: Record<
  TodoKind,
  { helps: Helps; source: Source; action: SeoAction; task: string; needsProfile: boolean; byHand: boolean }
> = {
  track_keyword: { helps: "keywords", source: "tracking", action: "track", task: "seo.track_keyword", needsProfile: false, byHand: false },
  track_question: { helps: "ai", source: "tracking", action: "track", task: "seo.track_question", needsProfile: false, byHand: false },
  profile_change: { helps: "maps", source: "profile", action: "publish", task: "seo.profile_change", needsProfile: true, byHand: false },
  post: { helps: "maps", source: "profile", action: "publish", task: "seo.post", needsProfile: true, byHand: false },
  // Getting listed is done by hand; applying marks it done.
  listing: { helps: "ai", source: "listings", action: "track", task: "seo.listing", needsProfile: false, byHand: true },
  // The site is the customer's own: the fix is made there, marked done here, and checked by the next audit.
  site_fix: { helps: "keywords", source: "audit", action: "track", task: "seo.site_fix", needsProfile: false, byHand: true },
  // A link to a key page is added on the customer's site, by hand like a fix; the next crawl finds it and it expires.
  add_link: { helps: "keywords", source: "key_pages", action: "track", task: "seo.add_link", needsProfile: false, byHand: true },
  // Replies are written on the Reviews page, each by a person; the to-do only points there and leaves when none is left.
  review_replies: { helps: "maps", source: "profile", action: "publish", task: "seo.review_replies", needsProfile: true, byHand: true },
  // Links from other websites are asked for (or listed) by hand; the next backlinks read finds them and it expires.
  get_link: { helps: "keywords", source: "backlinks", action: "track", task: "seo.get_link", needsProfile: false, byHand: true },
  // A redirect is made on the customer's site, like a fix; the next backlinks read no longer finds the page broken.
  redirect: { helps: "keywords", source: "backlinks", action: "track", task: "seo.redirect", needsProfile: false, byHand: true },
};

/** What a profile change adds: the names in `after` that `before` doesn't have. */
export function addedBy(change: { before: unknown; after: unknown }): string[] {
  const name = (x: unknown) => (typeof x === "string" ? x : (x as { label: string }).label);
  const had = new Set((change.before as unknown[]).map((x) => name(x).toLowerCase()));
  return (change.after as unknown[]).map(name).filter((n) => !had.has(n.toLowerCase()));
}

/** A to-do whose additions the owner chooses from (a competitor's services or categories) before it can be applied. */
export const toChoose = (kind: string, payload: Record<string, unknown>) =>
  kind === "profile_change" && (!!payload.from || payload.choose === true);
