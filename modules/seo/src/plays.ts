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
  needs: "profile" | "map_scan" | "site_audit" | null;
  /** Who makes the change: the app, on Google, when you press the button; or you, on your website (the app can't edit it). */
  applies: "google" | "app" | "website" | "none";
  /** What the play reads to decide, in the customer's words: the signal it watches. */
  watches: string | null;
  /** The Auto-apply action that lets it act on its own, when it can (see the web app's autoApply.tsx). */
  auto: "seo.publish" | "seo.reply" | null;
  /** What the page says when the play looked and found nothing to do. */
  idle: string | null;
};

export const plays: Play[] = [
  {
    id: "steal-categories",
    title: "Use the categories your competitors use",
    summary:
      "Add the Google Business Profile categories the businesses ahead of you list and you don't, read from their full profiles, so you show in more searches. You tick the ones that describe your business.",
    helps: "maps",
    via: "todo",
    kind: "profile_change",
    rule: "categoriesRule",
    status: "built",
    remaining: null,
    needs: "map_scan",
    applies: "google",
    watches: "The categories of the top three businesses on your map",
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
    status: "built",
    remaining: null,
    needs: "profile",
    applies: "google",
    watches: "Your services, and what customers of the business first on your map praise",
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
    watches: "Your profile description, for your services and city",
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
    watches: "When you last posted on your profile",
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
    watches: "Your newest Google reviews, for any without a reply",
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
    remaining: "Sending the link by email or text from the app, and counting who was asked and who left a review.",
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
    status: "built",
    remaining: null,
    needs: "profile",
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
    watches: "Your key pages, and every page that links to them",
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
 * Which play made a To-do, read from its kind (and, for a profile change, the field it changes). Null for the
 * rules that track and fix rather than come from a play: a keyword or question to track, a directory to get listed in,
 * a site fix. To-dos don't store their play, so adding one never needs a migration.
 */
export function playOf(kind: string, payload: unknown): string | null {
  if ((payload as { for?: string } | null)?.for === "emergency") return "emergency-keywords";
  if (kind === "post") return "google-posts";
  if (kind === "add_link") return "internal-links";
  if (kind === "review_replies") return "review-replies";
  if (kind !== "profile_change") return null;
  const field = (payload as { field?: string } | null)?.field;
  if (field === "categories") return "steal-categories";
  if (field === "services") return "service-list";
  if (field === "description") return "profile-description";
  return null;
}
