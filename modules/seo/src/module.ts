import { defineModule } from "@app/kernel";
import { seoPermissions } from "./access";
import {
  checkJob,
  collectDueJob,
  collectJob,
  playsDailyJob,
  profileSyncJob,
  pruneJob,
  reviewsNewJob,
  reviewsPollJob,
  reviewsSyncJob,
  searchConsoleSyncJob,
} from "./checks/jobs";
import { unlinkConnection } from "./locations/service";
import { unlinkSearchConnection } from "./search-console/service";
import { seoRoutes } from "./routes";
import { registerExecutors } from "./todos/executors";
import { seoTools } from "./tools";

// SEO: where an Organization's businesses (Locations) show on Google Maps, Google search and AI answers, who beats
// them keyword by keyword, and what to do about it. Owns the `seo` schema (docs/features/seo/data-model.md).
//   locations/    Locations and Websites; launching puts a Location's checks on automation's schedule
//   tracking/     keywords, questions, and competitors added or hidden by hand
//   checks/       a cycle posts queries to the search-data provider, collects results and files them
//   results/      what each page reads: overview, maps, Google search, AI answers, competitors
//   audit/        the site audit: which crawl facts are issues, health, fixes, and what its pages read
//   backlinks/    who links to the website beside its competitors: the links worth getting, the gone pages to redirect
//   plays/        one file each: what to suggest after each cycle, as to-dos (run.ts stores them)
//   todos/        the To-do list; applying one is an automation Task
//   profile/      the Google Business Profile: linking, reading, changing, opening hours, how complete it is, disconnecting,
//                 and its calls and clicks
//                 (a handler unlinks Locations when the Google Connection is revoked, wherever that happened)
//   reviews/      the profile's Google reviews, drafting a reply, posting, changing and removing it
//                 (and Google's notices of new ones, through Pub/Sub, when GOOGLE_PUBSUB_TOPIC is set)
//   onboarding/   finding the business, ideas for what to track, launch and its progress
//   admin/        what search data costs, for app admins
// Search data comes through integrations (`search.*`, `site.audit`, `site.backlinks`, `places.find`, `places.details`,
// `profile.manage`),
// never directly.
export const seoModule = defineModule({
  id: "seo",
  apiGroup: {
    name: "SEO",
    description:
      "Locations, rankings on Google Maps and search, AI answers, competitors, site audits, backlinks, to-dos and SEO onboarding.",
  },
  dependsOn: ["integrations", "automation", "features"],
  roleGroups: [{ id: "seo", label: "SEO" }],
  assistantBrief: [
    "Local SEO, AEO and GEO for the organization's businesses: where each shows on Google Maps, Google search and AI answers, who beats it, and what to change. Each business is a Location, chosen at the top of every page in the section.",
    "Each page is its own row in the sidebar, in three groups: To-do and Reviews (with how many wait), Presence (Google profile, Website, Backlinks) and Rankings (Google Maps, Google search, AI answers, Competitors); Search settings sits at the foot.",
    "- Dashboard: a figure per check with its change over 30 days, the first few to-dos with the site's health, and what's behind the figures.",
    "- Google Maps: per Maps keyword, how much of a grid of spots around the business sees it in the top 3, its average position and who is first. A keyword opens its map and why the ones ahead are ahead.",
    "- Google search: per search keyword, searches a month, position, its change in 30 days and who is first, and whether Google showed a map pack or an AI Overview.",
    "- AI answers: per question, whether ChatGPT, Google's AI Overview, Perplexity and other assistants name the business, where, and which sites they cite.",
    "- Competitors: who is ahead on each channel and on how many keywords; each opens their results beside the business's.",
    "- To-do: every to-do in one list (its Plays tab shows the same to-dos by the play that made them), most useful first, filtered by the ranking it should move and where it came from: fixing the website (from the site audit), links to add to key pages (from Website → Key pages), links to get from other websites and gone pages to redirect (from Backlinks), the Google Business Profile (categories, description, posts), keywords and questions to track, and sites to get listed on. Applying one is a Task, which can be undone; website fixes, links to add or get, redirects and listings are done by hand and marked done.",
    "- Website: the site audit, the website's health out of 100, and each kind of issue found by crawling it (local business markup, phone matching the Google Business Profile, a page per service, AI crawlers shut out by robots.txt, broken or slow pages, titles), with how to fix it and every page it's on. Errors and warnings are in the To-do list.",
    "- Website → Key pages: the pages of the website the business most wants customers to land on, each chosen for some tracked keywords (suggested from the page Google shows for a keyword, accepted or turned down by a member). From the site audit's crawl: how many pages link to each, and the pages about its keywords that should link to it but don't (each key page's links to add are one To-do list item, added by hand and marked done).",
    "- Backlinks: who links to the website (other websites), read monthly beside up to ten competitors picked: how many websites link to each, the websites linking to competitors and not to it (directories to list on, sites to ask), and its pages other websites link to that are gone. The five best asks and each redirect are To-do list items, done by hand and marked done; the next read says whether they took.",
    "- Google profile: how complete the linked Google Business Profile is, as a score and a checklist (main and more categories, description, services, website matching the business's own, phone, opening hours), each with what was found and why it matters, and an editor for it (main category, more categories, description, services with descriptions, website, phone, opening hours) for a member who may publish; the description and services can be drafted by AI first. Changes go to Google at once, and a main category change can be held for review. Below it a link customers use to leave a review.",
    "- Reviews: the newest Google reviews with the average and total, those with no reply first, and a reply box on each for a member who may publish (AI can draft it first; posting goes to Google at once, and a reply can be changed or removed). Replies can be drafted for many reviews and posted together after a read. With Auto-apply for 'Reply to new Google reviews' (Search settings), new reviews get a draft within minutes of Google telling the app (or within the hour, without Google's notices), and on Auto-apply replies to 4 and 5 star reviews are posted on their own, marked 'posted automatically'; lower ratings always wait for a person. In chat, seo.reviews reads them and seo.reply_to_review proposes a reply. Below it the review link and a QR code to print on a card.",
    "- Search settings: business details, what is checked and how often, the map grid, linking or disconnecting the Google Business Profile, and linking the website to Google Search Console (read only: which pages get clicks from Google search, and for which searches; the links play links from those pages).",
  ].join("\n"),
  permissions: [seoPermissions],
  setup: (ctx) => {
    registerExecutors();
    return {
      routes: seoRoutes(ctx),
      handlers: [
        {
          event: "connection.revoked",
          name: "seo.unlink-profiles",
          fn: (tx, e) => unlinkConnection(tx, String(e.payload.connectionId)),
        },
        {
          event: "connection.revoked",
          name: "seo.unlink-search-console",
          fn: (tx, e) => unlinkSearchConnection(tx, String(e.payload.connectionId)),
        },
      ],
      jobs: [
        checkJob(ctx),
        collectJob(ctx),
        collectDueJob(ctx),
        profileSyncJob(ctx),
        searchConsoleSyncJob(ctx),
        reviewsSyncJob(ctx),
        reviewsNewJob(ctx),
        reviewsPollJob(ctx),
        playsDailyJob(ctx),
        pruneJob(ctx),
      ],
      tools: seoTools,
    };
  },
});
