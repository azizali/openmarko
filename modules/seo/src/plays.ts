// The plays: the known ways to get a business ranking better on Google, each one what a rule in
// to-dos/generate.ts (or a Tool, or a setup step) does for a Location. This list is what the docs, the app and
// the marketing site read, so a play is described once. Adding a play means writing its rule (or step) and one entry
// here; `status` says how far it is. docs/features/seo/plays.md explains each in full.

import type { TodoKind } from "./todos/kinds";

/** `built` works end to end; `partial` works but leaves out part of the play; `planned` is not built yet. */
export type PlayStatus = "built" | "partial" | "planned";

/** How the play reaches the customer: a To-do in the To-do list, a guided step, or help text. */
export type PlayVia = "todo" | "setup" | "assistant" | "guide";

export type Play = {
  id: string;
  title: string;
  /** One sentence for a customer: what it does and why it helps. */
  summary: string;
  /** What it moves: Google Maps, Google search, or AI answers. */
  helps: "maps" | "keywords" | "ai";
  via: PlayVia;
  /** The To-do kind it makes, when it is one. */
  kind: TodoKind | null;
  /** The rule in to-dos/generate.ts that makes it, when it is one. */
  rule: string | null;
  status: PlayStatus;
  /** What is left, for `partial` and `planned`. */
  remaining: string | null;
  /** What it has to have before it can look: the linked profile, a map check, or a site audit. */
  needs: "profile" | "map_scan" | "site_audit" | "emergency" | null;
  /** Who makes the change: the app, on Google, when you press the button; or you, on your website (the app can't edit it). */
  applies: "google" | "app" | "website" | "none";
  /** What the play reads to decide, in the customer's words: the signal it watches. */
  watches: string | null;
  /** The Auto-apply action that lets it act on its own, when it can (see the web app's autoApply.tsx). */
  auto: "seo.track" | "seo.publish" | "seo.reply" | null;
  /** What the page says when the play looked and found nothing to do. */
  idle: string | null;
  /** What it adds is ticked by the owner before it goes out (ADR 0044): never one click, never on its own. */
  picks?: true;
};

export const plays: Play[] = [
  // The rules that were here before the plays: each is a play too, so every to-do belongs to one.
  {
    id: "track-searches",
    title: "Track what people search to find you",
    summary:
      "Track the searches people already find your profile with, and the ones the strongest competitor's website ranks for, so you see where you stand on each.",
    helps: "keywords",
    via: "todo",
    kind: "track_keyword",
    rule: "keywordRule",
    status: "built",
    remaining: null,
    needs: null,
    applies: "app",
    watches: "The searches that show your profile, and what the strongest competitor ranks for",
    auto: "seo.track",
    idle: "Every search that finds your profile is tracked, and the competitor's had nothing new this month.",
  },
  {
    id: "track-questions",
    title: "Track what people ask AI assistants",
    summary: "Ask the AI assistants the questions Google shows people asking about your keywords, to see whether they name you.",
    helps: "ai",
    via: "todo",
    kind: "track_question",
    rule: "questionRule",
    status: "built",
    remaining: null,
    needs: null,
    applies: "app",
    watches: "The questions Google shows people asking about your keywords",
    auto: "seo.track",
    idle: "Every question Google shows for your keywords is already asked.",
  },
  {
    id: "get-listed",
    title: "Get listed where AI assistants look",
    summary: "Get listed on the directories AI assistants keep citing when they recommend businesses like yours.",
    helps: "ai",
    via: "todo",
    kind: "listing",
    rule: "listingRule",
    status: "built",
    remaining: null,
    needs: null,
    applies: "none",
    watches: "The sites AI answers cite when they name businesses like yours",
    auto: null,
    idle: "No directory keeps coming up in AI answers that you're missing from.",
  },
  {
    id: "fix-website",
    title: "Fix what holds your website back",
    summary: "Fix the errors and warnings the site audit finds, one kind of issue at a time, with the steps and what to paste.",
    helps: "keywords",
    via: "todo",
    kind: "site_fix",
    rule: "siteRule",
    status: "built",
    remaining: null,
    needs: "site_audit",
    applies: "website",
    watches: "Every page of your website, at each site audit",
    auto: null,
    idle: "The latest site audit found no errors or warnings.",
  },
  {
    id: "steal-categories",
    title: "Use the categories your competitors use",
    summary:
      "Add the Google Business Profile categories the businesses ahead of you list and you don't, read from their full profiles, so you show in more searches. You tick the ones that describe your business.",
    helps: "maps",
    via: "todo",
    kind: "profile_change",
    rule: "categoriesRule",
    picks: true,
    status: "built",
    remaining: null,
    needs: "map_scan",
    applies: "google",
    watches: "The top 3 on your map",
    // You tick which categories describe the business, so Auto-apply never adds them on its own (ADR 0044).
    auto: null,
    idle: "Neither the business first on your map nor two of the top three list a category you are missing.",
  },
  {
    id: "service-list",
    title: "List every service, with a description",
    summary:
      "Add each service you offer to your profile's Services, with a short description that names the service and the city: the ones you entered, and the ones customers of the business first on your map mention, which you tick.",
    helps: "maps",
    via: "todo",
    kind: "profile_change",
    rule: "servicesRule",
    picks: true,
    status: "built",
    remaining: null,
    needs: "profile",
    applies: "google",
    watches: "Your services, and the leader's reviews",
    auto: "seo.publish",
    idle: "Every service you entered is already listed on your profile.",
  },
  {
    id: "profile-description",
    title: "Say what you offer in the profile description",
    summary: "Write a description that names your services and where you work, up to Google's 750 characters.",
    helps: "maps",
    via: "todo",
    kind: "profile_change",
    rule: "descriptionRule",
    status: "built",
    remaining: null,
    needs: "profile",
    applies: "google",
    watches: "Your profile description",
    auto: "seo.publish",
    idle: "Your description is long enough and names your services.",
  },
  {
    id: "google-posts",
    title: "Post on your profile",
    summary:
      "Publish a post about a service and an area. Recent posts tell Google the business is active and give AI answers something to cite.",
    helps: "maps",
    via: "todo",
    kind: "post",
    rule: "postRule",
    status: "partial",
    remaining: "Attach a photo from a real job, name one area, and draft case-study posts.",
    needs: "profile",
    applies: "google",
    watches: "Your last post",
    auto: "seo.publish",
    idle: "You posted in the last 28 days.",
  },
  {
    id: "review-replies",
    title: "Reply to every review",
    summary:
      "Answer each review, the bad ones too: a to-do says how many are waiting, and the Reviews page drafts the replies for you to read and post, one at a time or all together. With Auto-apply, replies to 4 and 5 star reviews go out on their own.",
    helps: "maps",
    via: "todo",
    kind: "review_replies",
    rule: "refreshReviewReplies",
    status: "built",
    remaining: null,
    needs: "profile",
    applies: "google",
    watches: "Your newest reviews",
    auto: "seo.reply",
    idle: "Every one of your newest reviews has a reply.",
  },
  {
    id: "ask-for-reviews",
    title: "Ask every customer for a review",
    summary:
      "Send a customer your Google review link after a job, and see how many you asked and how many left a review. Today the Reviews page has the link and a QR code to print.",
    helps: "maps",
    via: "guide",
    kind: null,
    rule: null,
    status: "planned",
    // Deferred until notifications: both need a sender in the business's name (on our or the Partner's domain), opt-outs
    // and consent, and text needs an SMS provider. See plays.md, "Later: ask for reviews, with notifications".
    remaining:
      "Sending the link by email or text from the app, and counting who was asked and who left a review. Comes with notifications.",
    needs: null,
    applies: "none",
    watches: null,
    auto: null,
    idle: null,
  },
  {
    id: "emergency-keywords",
    title: "Show up for emergency searches",
    summary:
      "Track the emergency and same-day searches people find you with, and while you're not on Google's first page for them, say on your profile that you take that work: emergency services you tick.",
    helps: "keywords",
    via: "todo",
    kind: "track_keyword",
    rule: "emergencyRule",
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
  {
    id: "internal-links",
    title: "Link from pages that get visitors to the pages that earn",
    summary: "Add links on your site from pages about a key page's keywords to that key page, so it gets their authority.",
    helps: "keywords",
    via: "todo",
    kind: "add_link",
    rule: "linkRule",
    status: "partial",
    remaining: "Pick the linking pages by Search Console clicks; today they come from the site crawl.",
    needs: "site_audit",
    applies: "website",
    watches: "Links to your key pages",
    auto: null,
    idle: "Every key page already has links from the pages about its keywords.",
  },
  {
    id: "better-content",
    title: "Fill the gaps your competitors left",
    summary: "Compare your page with the top three for the same search, then answer questions about your own work to add what they missed.",
    helps: "keywords",
    via: "assistant",
    kind: null,
    rule: null,
    status: "planned",
    remaining: "A Tool that fetches the pages and compares them, and an interview that turns the answers into content to add.",
    needs: null,
    applies: "none",
    watches: null,
    auto: null,
    idle: null,
  },
  {
    id: "backlink-gap",
    title: "Get the links your competitors have",
    summary:
      "List the sites that link to a competitor and not to you, starting with the strongest, and which of them you can ask or submit to.",
    helps: "keywords",
    via: "todo",
    kind: "listing",
    rule: null,
    status: "planned",
    remaining: "A backlinks provider, a backlink To-do done by hand, and a check that each link is not nofollow.",
    needs: null,
    applies: "none",
    watches: null,
    auto: null,
    idle: null,
  },
  {
    id: "analytics-link",
    title: "Link Google Analytics to your profile",
    summary: "See your profile's calls and clicks inside Analytics.",
    helps: "maps",
    via: "setup",
    kind: null,
    rule: null,
    status: "planned",
    remaining: "A step on the Dashboard's list of what to connect, with the clicks to make.",
    needs: null,
    applies: "none",
    watches: null,
    auto: null,
    idle: null,
  },
  {
    id: "business-name",
    title: "Put your main service in your business name",
    summary: "A profile named for the service ranks for it. Worth knowing before you name a business.",
    helps: "maps",
    via: "guide",
    kind: null,
    rule: null,
    status: "planned",
    remaining: "A hint where a Location is named during onboarding.",
    needs: null,
    applies: "none",
    watches: null,
    auto: null,
    idle: null,
  },
  {
    id: "ranking-factors",
    title: "How Google ranks you: anchors, body, clicks",
    summary: "What others say about you, what your site says, and whether visitors stay: the three things to work on.",
    helps: "keywords",
    via: "guide",
    kind: null,
    rule: null,
    status: "planned",
    remaining: "Help text on the Dashboard.",
    needs: null,
    applies: "none",
    watches: null,
    auto: null,
    idle: null,
  },
];

/**
 * Which play made a To-do, read from its kind (and, for a profile change, the field it changes; for an emergency
 * search, `for`). Every kind has one, so the To-do list can group by play. To-dos don't store their play, so adding
 * one never needs a migration.
 */
export function playOf(kind: string, payload: unknown): string | null {
  if ((payload as { for?: string } | null)?.for === "emergency") return "emergency-keywords";
  if (kind === "post") return "google-posts";
  if (kind === "listing") return "get-listed";
  if (kind === "site_fix") return "fix-website";
  if (kind === "track_keyword") return "track-searches";
  if (kind === "track_question") return "track-questions";
  if (kind === "add_link") return "internal-links";
  if (kind === "review_replies") return "review-replies";
  if (kind !== "profile_change") return null;
  const field = (payload as { field?: string } | null)?.field;
  if (field === "categories") return "steal-categories";
  if (field === "services") return "service-list";
  if (field === "description") return "profile-description";
  return null;
}
