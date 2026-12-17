---
id: seo
kind: feature
module: seo
status: built (stub data until live keys are connected)
depends_on: [automation, integrations, features]
capabilities: [search.maps, search.organic, search.ai, search.keywords, site.audit, site.backlinks, places.find, places.details, profile.manage]
permissions: seo
code: [modules/seo, apps/web/src/pages/seo, apps/web/src/pages/admin/SeoCosts.tsx]
related: [data-model.md, ../../decisions/0033-seo-module.md, ../../decisions/0037-rankings-and-actions.md, ../../decisions/0042-proof-beside-a-done-to-do.md, ../../decisions/0053-backlinks-a-monthly-check-beside-competitors.md]
---

# SEO

Where a local business shows up on Google Maps, on Google search and in AI answers (ChatGPT, Google's AI Overview,
Perplexity), who beats it keyword by keyword, and what to do next.

Where the business stands overall is the app's **Dashboard** (`/`); `/seo` opens it. In the sidebar each page is its own
row, grouped by what people come to do (ADR 0041):

- **To-do** (`/seo/plan`), one list of every to-do from every source, grouped by the play that made it,
  and **Reviews** (`/seo/reviews`). Each shows how many wait, for the Location being looked at
  (`GET /locations/:id/counts`).
- **Presence**: **Google profile** (`/seo/profile`), **Website** (`/seo/site-audit`, the site audit with its **Key
  pages**) and **Backlinks** (`/seo/backlinks`).
- **Rankings**, where you stand and who beats you: **Google Maps**, **Google search**, **AI answers**, **Competitors**.
- **Search settings** sits at the foot, beside Settings.

Built from the first mock (`apps/mock/src/pages/seo`, now on the branch `archive/mock-v1`); the current proposal is the Search rethink in `apps/mock/src/next`.

## Who uses it

A business owner, or a Partner's team working for a Client. Members with the View level see everything; Edit tracks
keywords, questions and competitors; Publish applies changes and posts to the Google Business Profile; Full adds Locations,
changes what checks cost and links the Google Business Profile.

## What it can do

- **Setup** (`/seo/setup`), a full screen without the app menu, with the steps as a numbered rail beside the content (on a phone, "Step 2 of 4 · Review" above it):
  1. **Find**: the business by its website or Google name (the website typed on the marketing site starts the search);
     picking it makes a draft Location.
  2. **Review**: a scan ticks off each part as it arrives (the Google Business Profile, competitors nearby, keywords, AI
     questions), then everything is on one screen to change: name, website and categories; areas served; services;
     **emergency work** (yes or no to "Do you take emergency or same-day work?", no default, and **Looks right** waits
     for it: only a yes lets emergency searches and services be suggested, ADR 0046);
     **competitors** (the nearest businesses in its main category, `GET …/competitors/nearby`, one Maps search, four
     kept by default; remove one, add another nearby, or find one by name); and **what to track**, one tab each for
     Google Maps, Google search and AI questions, about six of each ticked within the Plan, with a row to add your own.
     A first visit saves the profile's first three categories and its own city as the starting point, and the ideas
     are built from them; changing categories, areas or services offers **Update ideas**. The provider's ideas leave out
     searches for the business's own name (and typos of it), and on Google search keep only those that name a place or
     read as a full question. **How it's checked** is
     folded to one line. **Looks right** saves the business and its checks; the picks are kept for the browser tab.
  3. **Connect**: optionally the Google Business Profile.
  4. **Approvals**: what Marko may do on its own, per action: tracking new keywords and questions (`seo.track`,
     Auto-apply by default) and changing the Google Business Profile and posting (`seo.publish`, Draft for me by default) and replying to new Google reviews (`seo.reply`, Draft for me by default; ADR 0043), each
     Auto-apply, Draft for me or Off (`PUT /autoApply`). Only members with Auto-apply's Edit change them. **Start first
     check** switches at once to "Starting your first check": it saves the levels, keywords, questions and kept
     competitors together, then launches.
  Then the first check runs on the priority queue and the screen follows it to a first look, with **Open the
  dashboard**; **Leave, we'll keep going** leaves while it runs. **Cancel** at the top leaves for good: a draft is
  removed. Links to the old steps (`step=found`, `step=track`) open Review.
- **Dashboard** (`/`, the app's first page, `pages/seo/Dashboard.tsx`), a stack of cards, each titled inside:
  1. **The map.** The page's one large figure: the share of the area in Google Maps' top 3 with its change in 30 days.
     Beside it one keyword's grid about a month ago and today (the keyword that gained the most spots, `maps.moved` in
     the overview; today's alone in the first month), linked to that keyword. Under the figure, what was done in the
     last 30 days in a sentence ("12 review replies, 4 Google posts and 3 website fixes": `work` in the overview,
     `results/work.ts`), so the work is seen with the result; with nothing done it offers the open to-dos. A button
     opens every keyword (`/seo/maps`), or offers Add keywords when there are none. The map side is one link to that
     keyword's own page (its full map, who is ahead, the last 90 days).
  2. While the profile isn't linked, a row says "Connect Google to see clicks, calls and visits." with a **Google
     Business Profile** button; connecting signs in to Google if needed and opens Search settings with the profile to
     pick (`?link=profile`).
  3. **How you're doing**: Google search (keywords on the first page), AI answers (answers that name you) and Website
     audit (site health), each beside a ring filled to it, with its change in 30 days, and opening its page. A figure with nothing to show offers
     the step that fills it instead: Add keywords, Add questions, Audit now, or Add your website.
  4. With the profile linked, **From your Google profile** (`ProfileResults.tsx`): a column each for calls, website
     clicks and direction requests (and messages and bookings, for a profile that has ever had any), with the total
     for the chosen period (28 days, 3 months or 6 months), its change against the period before, and a small line over
     time (a point a day for 28 days, a point a week for longer). Under them, always shown, **How people found you** (views as
     a Google search line and a Google Maps line, then each on phones and computers) beside the searches that showed
     the profile. Every chart marks the days to-dos were applied with a faint dashed line, naming them when pointed at
     (ADR 0050). Under the card, the last day shown and that Google gives these two or three days late. They come
     from `seo.profile-sync` (07:00 UTC): once a day, because Google has nothing newer to give more often; each run
     reads the last 35 days again, as Google revises them. The searches come by month: last month's are asked for
     daily only until Google has given them.
  5. **What competitors have that you don't** (ADR 0052, `GET …/results/competitors/gaps`): a row per thing one of
     the competitors ahead of you beats you on (reviews, new reviews a month, rating, categories, a website, a claimed
     profile), naming the one most often ahead and how many more of the top five are, theirs beside yours as bars, and
     the to-do that fixes it ("Open the to-do": the categories to add; for a rating, the reviews waiting for a reply)
     or, with none, what to do. Then what plays took from them: the services the leader's customers mention and the
     directories AI answers cite, each opening its to-do. Beside it, **Done this
     week** (the first three applied in the last seven days, each with what can be confirmed of it in one line, ADR 0050), linking to the To-do list, where the rest and Undo are. On the To-do list, the
     Done list shows the newest 8 and the rest behind **Show all**.

  What's behind each figure (keyword by keyword, each assistant, who leads) is on its own page, not here.
  The header has the Location switcher (with several) and Check now. While the first check runs, a card above
  the figures shows it kind by kind (how many results are in, then the to-dos being written), and each figure
  still waiting for its first results says "Checking…" rather than offering a step. With none launched, it offers setup.
  Google's own marks (`components/GoogleMarks.tsx`) stand beside Google Business Profile and Search Console wherever
  they're named.
- **Google Maps ranking, Google search ranking and AI answers** end their header line with how many open to-dos would move
  that check ("· 3 to-dos"), linking to them on the To-do list; there's no link when there are none. Each opens
  with a **scorecard** (`Scorecard` in `parts.tsx`): the dashboard's figure for that check, the same number, words,
  mark, colour and change in 30 days, so the page reads as that figure opened up; beside it the last 13 weeks as a bar
  a week in the check's colour (the `history` its results route returns), then what the figure is made of: every grid
  spot of every Maps keyword, or every search keyword, split into rank bands in the grid's colours (top 3, 4–10, below,
  not found), and for AI answers each assistant's share. It shows once the first results are in.
- **Every page's header** (`CheckNow` in `checks.tsx`, the button and its line as one piece, used by `SeoHeader` and the dashboard so no page has one without the other) says, under Check now at its top right, when its data was last checked and, while a check runs, which kind and since when, with
  a link to its status (each kind's results in so far). **Check now** checks what the page shows (Google Maps,
  Google search or AI answers; everything on the dashboard and competitors) and offers the other kinds in the same
  drawer. A kind already running is skipped, never run twice.
- **Pages are a list, then deep pages.** A section page is its header (one short line) and one table with everything
  known per row; a row opens a full page for that item, with breadcrumbs back up (SEO › section › item). No drawers
  or view switches hide detail: a deep page shows all of it, top to bottom.
- **Google Maps ranking** (`/seo/maps`): the header line says what was measured (the grid's spots and radius); the
  scorecard leads with how much of the area sees you in the top 3 across all keywords and its change in 30 days. Then one table of every keyword with that share as a percentage beside its grid
  (the count of spots on hover, the change in 30 days in points), your rank at the business itself (the grid's middle
  spot), average rank, and who leads the area with their share (opening their business page). Columns sort by keyword,
  top 3, rank at the business and average rank, keywords on their first scan staying last; each column header has an (i)
  saying what it means (`InfoTip`, which a tap opens on phones); a last row sums all keywords together. Every page below
  a tab (a keyword, a business, an issue) has its tab named above its title, "Google Maps ›", as the way back to the list. A keyword
  (`/seo/maps/:keywordId`) shows its map (a real map, MapLibre on OpenFreeMap tiles, no key: zoom with the buttons or
  ctrl/⌘ + scroll, drag to move) beside a ranked leaderboard with each business's rating and reviews, and three tiles
  under the map (top-3 spots, average position, change in 30 days); then **Why they're ahead** (**How you compare**
  when you lead: your profile's facts against #1's as paired bars, and each fact where you're behind the median of the
  ones ahead, main category included); then **Over time** (your top-3 spots as a bar a week, and your grid now beside a
  month ago once one is a month old). `?who=<placeId>` draws another business's
  map. Any business opens its own page (`/seo/maps/places/:placeId`, from `GET …/locations/:id/places/:placeId`): its
  profile, new reviews per week and rating over 90 days from `place_snapshots`, the categories it lists that you don't,
  and where it stands on each of your Maps keywords, each opening that keyword's map drawn for it. Competitors' posts
  aren't tracked.
- **Google search ranking** (`/seo/keywords`, "Google search" in the sidebar): one table with, per keyword, searches a month, your position, its change in 30 days
  and who's first. A keyword (`/seo/keywords/:keywordId`) shows those facts, whether Google's results page showed a map
  pack and an AI Overview (and whether it cites you), your ranking page, your position by week over 90 days and Google's whole first page.
  Google serves scrapers "poisoned" pages (the usual layout, most organic results swapped for loosely related ones), so
  the search asks DataForSEO to `resolve_poisoned_results`: it checks the first page against Google's Web-only results
  and takes the organic list from there when they differ, for one page's extra cost. It also asks it to
  `resolve_goto_urls` (Google's redirect links, otherwise left wrapped on the priority queue), and each Maps spot is
  asked with `search_places: false`, so a place named in the keyword can't move the search away from the spot.
  What a request costs (`searchPriceUsd`: Google search per 10 results plus a page each for the AI Overview and the
  poisoned-page check, Maps per 100 places) prices both stub checks and the admin's monthly estimate.
- **AI answers** (`/seo/ai`): one table of question × assistant (whether you're named and where, and the sites cited),
  a last row with each assistant's total, and the sites answers lean on most. A question (`/seo/ai/:questionId`) shows
  a card per assistant with its mark: whether it names you and where, its answer with your name highlighted, who else
  it named, and what it cited.
- **Competitors** (`/seo/competitors`): the few that matter, not everyone. The businesses ahead of you most across all
  three channels together, up to five, plus any added by hand (`results/gaps.ts`); each row says how often it's ahead
  per channel and how many gaps it has on you. A link under it opens the full list (`?channel=`): per channel (a
  filter above the table), who's ahead of you on how many keywords and where they beat you most, the ones ahead first
  and the rest saying "Not ahead", with a totals row; add one by hand, or hide or unhide one. A competitor
  (`/seo/competitors/:id`) opens on a tile per channel (how often they're ahead, in the channel's colour), then **They
  have, you don't**: their Google Business Profile beside yours (reviews, new
  reviews a month, rating, categories, a website, a claimed profile; a fact either side lacks is left out), each gap
  with what to do about it and, for categories, the To-do list's fix when there is one; then **Where you're ahead**.
  Counts are drawn as a pair of bars, them in the competitors' colour and you in the brand's. Under those, one card
  with a section per channel they show up in, their result beside yours for every keyword or question (the ones they
  win first, marked), each linking to that keyword's page (on Maps, drawn for them); their Google Business Profile is
  linked beside the badges when they have one. The comparison uses only what's already gathered; their service pages, posts and
  directory listings aren't compared, since that would need requests per competitor.
- **Settings** (`/seo/settings`): one card of sections (business details, including whether it takes emergency work; checks within the Plan, with the grid's shape and each assistant's mark; the Google Business Profile link; Auto-apply, the same three choices as setup's step, saved as each is changed and applying to every Location; pause; remove), each with its one action, and the grid size and reach edited with the same map preview as setup. With two or more Locations, a list beside the settings picks which one you're viewing, and
  Select pauses, resumes or removes several together.
- **To-do list** (`/seo/plan`): every open to-do, grouped by the play that made it, the play with the most useful
  to-do first, from every source: the
  site audit, key pages, backlinks, the Google Business Profile (categories, description, posts), reviews to answer, what to track,
  and where to get listed. Each row says what to do, why, which ranking it helps and how it gets done ("One click, we
  send it to Google", "On your website, you make the change"), with its button and Not now. Its details open in place
  before anything is applied: what it's based on, a profile change's before and after, a post's text to edit (a post
  can't be published before it's been opened), a fix's steps and what to paste. One filter, the ranking it should move
  (`?helps=maps|keywords|ai`, where each Rankings page's "· 3 actions" link lands; a site fix moving two shows under
  both), with a count each. `?from=audit|key_pages|backlinks|profile|tracking|listings` still narrows it (Competitors links
  there), said above the list with Show every to-do. `?open=<id>` opens one to-do's details, scrolled to: the
  dashboard's "See steps" and "Review the post" land there. Each row is its title, its button and which ranking it
  helps; why it helps opens with its details. The header says where the list stands ("19 to do, 3 done in the last 30
  days"). Beside the list, once something is done, **Done in the last 30 days** with Undo
  and what can be **confirmed** of each (ADR 0050: whether the change landed, as the app made it or the latest audit
  or crawl since found it; never a number or a claim that it caused a result),
  and under the list **Auto-apply** in a line ("Auto-apply is on for new keywords. Profile changes and review replies wait for your OK.") linking to Search
  settings. The dashboard lists the first three.
- **Site audit** (`/seo/site-audit`): one table of each kind of issue the latest audit of the Location's website found,
  worst first: severity, how many pages (or services, or AI crawlers) it's on, the change since the audit before, the
  checks it holds back, and where its fix stands in the To-do list. The header's line is the site's health (0 to
  100). An issue (`/seo/site-audit/:code`) shows why it matters, how to fix it with what to paste (local business
  markup built from the Location and its Google Business Profile, robots.txt lines, an llms.txt), since when it's been found,
  and every page it's on, with Mark as done. **Audit now** in the header crawls the site; scheduled cycles audit it
  once a week at most. A Location with no website has nothing to audit and says so.
- **Key pages** (Site audit → Key pages, `/seo/site-audit?view=key-pages`): the pages of the website the Location most
  wants customers to land on, each for some tracked keywords (ADR 0038). One table: each key page, the keywords it's
  for, how many of the site's pages link to it, and its links to add; a row opens the links to add as the To-do list
  card (the pages to link from and the link to paste), with Change keywords and Remove. Below it, up to three
  suggested key pages (the page Google shows for a keyword no key page is for), each with Make it a key page or No.
  Add a key page opens a panel: the page (from the crawled ones, or typed) and the tracked keywords it's for. Until the
  audit has read the site's links it says so, with Audit now.
- **Backlinks** (`/seo/backlinks`): who links to the Location's website, beside the competitors a member picks (ADR
  0053). One table, **You and your competitors**: each business's count of linking websites (a bar), its authority,
  and its links (read on a date with how many websites link to it and not to you, or **Read links**). Under it, the
  competitors the rankings found to add with a click, or a website typed (ten at most); a row's × removes it. Pick a
  row whose links were read and **Websites linking to** it lists under the table (`?of=domain`): every website,
  strongest first, 25 at a time with Find a website; a competitor's opens on the ones not linking to you (or All),
  with which other competitors each links to and where asking it stands; spam is hidden behind a box. Each website
  opens to its exact pages that link: the page (opening it), whose pages it links to with what words, and whether
  it's nofollow. Then To do: the backlinks to-dos as To-do cards, with Done under them. The header's line is
  your count and authority; Check now reads yours. Until then it says so. No website, nothing to read.
- **To-dos**, each saying what it was based on: add categories competitors ahead of you list; get listed on a site
  AI answers cite; track a keyword your profile is found for or a competitor ranks for; say your services in your
  description; track a "People also ask" question; post on your profile; fix the website (one per kind of error or
  warning the site audit found); link to a key page from the pages about its keywords; get a link from a website that
  links to competitors; redirect a gone page other websites link to. Applying one is an automation Task, so it shows in Activity and can be undone;
  Auto-apply can apply a kind on its own, except the ones done by hand (getting listed, fixing the website, adding or getting links, redirects), which are
  only ever marked done by a person.
- **SEO costs** (Settings → App admin): this month's search-data spend per Organization, and each Location's monthly cost.

## In the chat

A member's chat knows what SEO does and which page shows what (the module's `assistantBrief`), and can read the same
numbers as the pages, for members whose Role has SEO's View (ADR 0036, `modules/seo/src/tools.ts`):

| Tool | Answers |
|---|---|
| `seo.list_locations` | the businesses tracked, where checks run and how often |
| `seo.overview` | where a business stands on each channel, with changes over 30 days, and its Google Business Profile's results |
| `seo.maps_rankings` | each Maps keyword: top-3 spots on the grid, average position, change, who is first |
| `seo.maps_keyword` | one Maps keyword's board: who ranks, with rating, reviews and categories |
| `seo.search_rankings` | each search keyword: searches a month, position, change, who is first, map pack and AI Overview |
| `seo.ai_answers` | each question per assistant: named or not, who else is named, which sites are cited |
| `seo.competitors` | who is ahead on a channel, and on how many keywords |
| `seo.todos` | the To-do list: open to-dos, with every ranking they'd improve, where they came from, and why |
| `seo.site_audit` | the website's health and each kind of issue, with how many pages, what it holds back, and its plan state |
| `seo.site_audit_issue` | one issue: why it matters, the steps, what to paste, and its pages |
| `seo.key_pages` | each key page: its keywords, pages linking to it, and its links to add; and the pages suggested as key pages |
| `seo.backlinks` | how many websites link to the business and to each picked competitor; for each competitor whose links were read, the strongest websites linking to it and not to you (with their pages, and where asking each stands); the strongest linking to you, with their links; competitors to pick; and the backlinks to-dos with their ids |
| `seo.reviews` | the linked profile's Google reviews: rating and total, how many have no reply or a draft waiting, and up to 10 reviews (no reply and unhappy first; by reply state, stars or words) with reply and kept draft. Review text is the customer's, read as data |

A tool works on the business it's asked about (by name), else the one on the member's page (`?location=`), else the
only one; with several and none named, it asks which.

Four tools change things, for members with SEO's Track (Publish for a reply). Each proposes an automation Task and changes nothing
itself: Auto-apply for the action applies it at once, or it waits for Apply (in the chat's card, on Automation, or on
the To-do list), and it can be undone.

| Tool | Proposes |
|---|---|
| `seo.track_keyword` | tracking a keyword on Google Maps and Google search (refused when it's tracked already) |
| `seo.track_question` | asking the AI assistants a question (refused when it's asked already) |
| `seo.apply_todo` | applying a to-do by its id; a Google Business Profile change or post also needs Publish |
| `seo.reply_to_review` | posting a reply the assistant wrote to one Google review, by its id (Task kind `seo.review_reply`, action `seo.publish`); Undo puts back the reply that was there, or takes it down |

Website fixes, links to add and listings are done by hand, so the assistant can't apply them: it gives the steps and says to mark
it done on the To-do list. However a to-do's Task is applied or undone (the To-do list, Automation, the chat),
the to-do follows it: applied, or back in the list. Asking twice for the same to-do returns the Task
already waiting.

## How to-dos are made

No model writes them: everything is rules and templates over data the providers return, so it is predictable and cheap.
This is where to improve it. Code: `modules/seo/src/onboarding/service.ts` (Setup) and
`modules/seo/src/plays/` (after every check: one file per play, run by `plays/run.ts`).

**Two different things, kept apart.** *Categories* are a finite list Google defines ("Dentist", "Cosmetic dentist"); a
business lists one primary and some additional ones, and a category can be applied to its profile. *Keywords* are
unlimited: any phrase a customer might search. A category is where a keyword idea starts, never the same thing.

**At Setup**
1. `places.find` (Google Places) gives the business and one category.
2. `places.details` (DataForSEO, Business Data → My Business Info; one request) gives every category it lists, what
   customers mention in reviews (`topics`), questions people ask, and nearby places. The categories are saved on the
   business. Without a details provider Setup carries on from the one category.
3. The person picks the **categories** and **cities** to track (defaults: the first three categories its profile lists, and its city;
   the rest are offered as one-click additions). Both are picked from Google's own lists, kept in the public catalog
   (`modules/seo/src/catalog/`) and refreshed monthly through `places.details`; only a name in a list is accepted,
   and without a list any text is. A list a stub provider made up is marked `stub` and fetched again as soon as a live
   provider answers, so connecting live never leaves the stub's market behind.
   - **Categories** (`seo.place_categories`, with how many businesses list each): typing searches it, most listed first.
     Only Google Business categories are offered, never Google Places type names, and catch-alls Google lists
     ("Services", "Store") are left out. Categories sharing a word with the business's own are offered as "related".
   - **Cities** (`seo.place_cities`, per country; the list of places Google can search from): cities, towns, boroughs and
     neighbourhoods only, not counties, states or postcodes. A place is picked and saved by its label ("Springfield, IL"),
     which names one place, so a name used in several states is never ambiguous; places in the business's own state
     are offered first. A profile's "Austin" is matched to the one in the business's state. A town Google doesn't
     list can't be picked: choose the nearest place that is listed.
4. Ideas (`onboarding/ideas.ts`). Up to 16 seeds, most useful first (each category in the first city, each service in
   it, "mice removal austin", the other cities, the bare category and services, "near me") go to DataForSEO Labs for
   ideas, with what the site already ranks for; a city is searched by its bare name, "springfield". Kept: terms naming a
   chosen city, saying "near me", or sharing a word with a category or service. Then two lists, each built from the
   picks too so neither is ever empty, and each given its searches a month (`keyword_metrics`, one request for all):
   - **Google Maps** (top 30): the categories and services, "<x> near me", and the ideas with the places taken out
     ("exterminator austin tx" is "exterminator"), up to four words.
   - **Google search** (top 50): every category and service in every city, "best <category> in <city>", and the ideas.
   If Labs fails, the screen says so beside the lists and they're built from the picks alone. A keyword is stored once
   with where it's searched (`maps`, `organic`); picking it in both lists tracks it on both and counts once against
   the Plan.
5. Services: the keywords with the city and "near me" removed; else the profile's categories; review topics are offered
   too. Questions: "Who is the best <category> in <city>?", "Which <category>s in <city> have the best reviews?",
   "Where can I get <service> in <city>?", "How much does <service> cost in <city>?", the other categories and
   cities, then the questions people ask about the business.

**Keeping what was picked.** The categories and cities picked on What we found are saved on the Location
(`categories`, `cities`) and edited in Settings → Business; ideas are built from what's saved, so a reload or the round
trip through Google's sign-in asks for the same ones. What's ticked on What to track is kept for the browser tab until
launch, so Back and on again keeps it.

**Stopping a keyword** is per place: Stop tracking on Google Maps or on Google search turns it off there only; off in both,
it's no longer tracked and stops counting against the Plan. Stopping a keyword or a question happens at once with an
**Undo** in the message, rather than an "Are you sure?".

**After every check** (each to-do states its evidence and has a fingerprint, so one applied, dismissed or made
pointless never returns):

| Play (file in `plays/`) | Reads | Suggests |
|---|---|---|
| steal-categories | the full profiles of the top three ahead on the map: categories the first lists, or two of the three, that you lack (up to 5) | categories to tick, each saying who lists it (profile change you choose from, ADR 0044) |
| get-listed | AI answers keep citing a directory | get listed there |
| track-searches | what your profile is found for, or a competitor's site ranks for | track the keyword |
| profile-description | the profile's description misses tracked services | say them (profile change) |
| service-list | services you offer that the profile's Services list lacks | list them, each with a description (profile change) |
| emergency-keywords | only when the owner said the business takes emergency work (ADR 0046); emergency searches that showed the profile in three months, tracked emergency keywords and their positions, and whether the profile says it takes emergencies | track the search; emergency services to tick while you're past page one and the profile doesn't say so |
| service-list (from the #1 competitor) | what customers of the competitor first on your map mention in its reviews, that your profile doesn't list | services to tick, each with a description naming the service and city (profile change you choose from, ADR 0044) |
| track-questions | Google's "People also ask" for your keywords | track the question |
| google-posts | no post on the profile in a month | post |
| fix-website | the latest site audit's errors and warnings | fix the website, one per kind of issue |
| internal-links | the key pages, and the latest crawl's pages and links | add links to a key page |
| backlink-gap | your latest backlinks read and each picked competitor's latest | get a link from a website (five at most) |
| broken-backlinks | your latest backlinks read, the latest crawl's pages and the key pages | redirect a gone page |

The top three competitors' full Google profiles (every category, and what their customers mention) are read at most
once a month each and kept on their place (`catalog/place-details.ts`), so the categories rule sees every category they
list. A profile change taken from a competitor carries `from` and shows as a list to tick on its card ("Add 2 to
Google"); it can't be applied whole by Auto-apply or the assistant, and applying any profile change adds to what the
profile has then rather than replacing it.

The rules run when every check cycle ends, and once a day for every active business (`seo.plays-daily`, 07:30 UTC)
over the latest results, so a new or changed rule reaches each business within a day without a check. The To-do list
has the same **Check now** as the other pages, checking everything, with when it last checked under it.

Both competitor pages (the Maps business page and the Competitors page) end with **What you can take from
<business>** (`FromCompetitor.tsx`): the categories it lists that you don't, as a list to tick, with the ones you share
named, and a button that sends the ticked ones to Google at once ("Add 2 to your Google profile", with Undo; without
Publish it puts them on the To-do list instead); and the services its customers mention, which "Draft services from
these" turns into the To-do card to tick and send, in place. Both go through `POST …/places/:placeId/suggest` and the
to-do's apply, so what's done there shows on the To-do list with what can be confirmed of it. What one competitor adds joins the open
list to tick of the same kind, and a newer list replaces an older open one, so there is one list of categories to
tick, not one per competitor.

The To-do list is grouped by play (ADR 0051): each play's to-dos under its name, who makes its changes and what it
does, the play with the most useful to-do first; then, in one card, the plays with nothing to do, each saying what it
looked at, that it's off, or what it needs. Every kind of to-do belongs to exactly one play (`playOf`), and each to-do
carries its `play`.

The rules are the app's **plays**; [plays.md](plays.md) lists them all, built and planned, and says how to add one.

A **site fix** is about the customer's own website, so the app can't make it: it carries the steps and what to paste,
and applying it marks it done. Its fingerprint names the audit where the issue's current run of audits began: while
audits keep finding it, it's one to-do (an open one takes the latest counts); when an audit no longer finds it, an
open one expires; if it comes back later, that's a new to-do, even if the old one was marked done.

A **link to add** (`key-pages/logic.ts`, pure) is per key page. The pages to link from (three at most, the most
linked-to first) are the live pages about one of its keywords that don't link to it yet, and the words to link with
are its keyword with the most searches that has such pages. What a page is about is read from its address, title and
main heading, leaving out the city and words that describe the whole site (in the home page's title or heading, or on
most pages), so "dentist austin" on a dentist's site is the home page's to rank for and "teeth whitening austin" isn't.
It's done by hand on the site, so applying it marks it done; while open it takes the latest pages, and once a crawl
finds the links (or the page stops being a key page, or its keywords change) it expires. Choosing or changing a key
page refreshes the links to add at once (`refreshLinksToAdd`). Orphan and deep pages stay site audit issues, so they
aren't suggested twice. **Suggested key pages** use the same reader: for each keyword no key page is for, the page
Google shows for it (not the home page), else the shallowest page about it; pages turned down aren't suggested again.

A **link to get** (`backlinks/logic.ts`, pure) is a website on a picked competitor's latest list and not on yours,
spam left out: with two competitors read or more it must link to two of them, and the five linking to the most (then the
strongest) are suggested at once. Directories ("Get listed on yelp.com") are told apart from sites to ask ("Ask
austinchamber.com for a link"); sites that link to everyone are left out, and a website already suggested as a
listing isn't asked again. It's done by hand, so applying it marks it done; once a read finds the website linking to
you (or no longer to competitors) an open one expires. A **redirect** is one per page of the site other websites link
to that answers with an error: to a key page sharing a word of its address, else the shallowest such page, else the
home page, with the line to paste. It expires once a read no longer finds the page broken.

## How backlinks are read

A backlinks read is a fifth kind of check (`backlinks`), with one provider task answered as it's posted (DataForSEO's
Backlinks API is live only, one request per business), so it's filed straight after the cycle posts it. Credits go
only on what someone chose:
1. **Yours** (Check now, then monthly): the site's summary (authority 0 to 100, links, linking websites, broken links),
   its linking websites (up to 1,000, the strongest) and its links (up to 1,000, three a website), up to 100 links to
   its pages that answer with an error, and the totals of every picked competitor (authority and linking websites: two
   requests for them all). Six requests, about $0.12 plus up to $0.06 of rows.
2. **A competitor's** (Read links, when asked): its linking websites and links, the same way, and its totals. Four
   requests, about $0.08 plus up to $0.06 of rows. A competitor is picked first (`backlink_rivals`), from the
   competitors the rankings found or typed; picking it reads nothing.
3. **Filing** (`checks/file-backlinks.ts`): one `backlink_reads` row per business read (`full` when its lists were
   read), `backlink_sites` (each website linking to it, with the provider's spam score) and `backlink_links` (each
   link, page to page) for each business read in full, and `backlink_broken` (each of your gone pages, with a few of
   the links to it), written once.

The page takes each business's latest totals and latest full read. A website **not linking to you** is on a picked
competitor's list and not on yours (your list is the strongest 1,000: past that, a website may link to you unseen);
one with a spam score of 50 or more is flagged and never asked. The stub makes reads up from the stub market's
directories (a listing page each), local press and suppliers (one page naming several) and a tail of small sites, a
third of them spam.

When: a scheduled cycle reads yours once the last read is a month old (`BACKLINKS_EVERY_DAYS`), and only once someone
has read them by hand; a competitor's links are never read on a schedule.

## How the site audit works

An audit is a fourth kind of check (`audit`), so it shares everything the others have: a `checks` row in the cycle's
Run with its cost, one provider task, collection by pingback or the every-minute job, and filing once.
1. **Crawl** (`site.audit`, DataForSEO's On-Page API): the site from its home page, following its own links, without
   running JavaScript, up to 500 pages (or the Plan's `seo_audit_pages`). The adapter returns facts per page (status,
   title, description, main heading, words, load time, links in, clicks from home) and about the site (structured
   data types and phone numbers on the home page, robots.txt, whether /llms.txt exists), and the links between its
   own pages with their words (5,000 at most, read from the same crawl). The stub makes up a site per domain with the
   usual problems, and links its pages the way a small site does.
2. **Issues** (`modules/seo/src/audit/issues.ts`, pure): the facts become issues in five groups (local signals, AI
   readiness, crawl and index, on-page, speed), each with a severity and the checks it holds back. Local signals
   compare the site with the business: its phone against the Google Business Profile's, and a page for each tracked service.
   **Health** is 100 less 10 per kind of error, 4 per warning and 1 per notice, however many pages each is on.
3. **Fixes** (`audit/fixes.ts`, pure): steps per issue, and what to paste where the business's facts are enough.
4. **Filing** (`checks/file-audit.ts`): `site_audits` (the audit and its health), `audit_pages` (each page and its
   issues), `audit_issues` (each kind of issue and how many) and `audit_links` (the links between pages), written once.

When: the first cycle at launch, then a scheduled cycle includes it once the last audit is a week old; Check now on
the Site audit (and its Key pages) asks for it outright. Check now elsewhere checks the rankings only.

**Ideas for later**
- **Search Console's searches and Analytics** as sources: Search Console is linked (ADR 0047) and its searches by page
  are held (`site_search_queries`), but only the links play reads it so far. Next: keywords you get clicks for but rank
  poorly on, or queries you never thought of, feeding the `keyword` rule; and calls and direction requests per keyword
  from Analytics.
- Read Google's category list from the Business Profile API (`categories.list`) instead of DataForSEO, once the Google
  Cloud project has access to it.
- A model to word questions and services from the full profile (`llm.complete`), and to rank to-dos.
- Use the saved categories and cities in to-dos (Setup and Settings already do).

## How it connects

- **Needs:** the `automation` module (Runs, schedules, Tasks); the app's DataForSEO and Google Places Connections
  (stubs until set live in Admin → Connections; DataForSEO also gives the business's full profile, `places.details`); `GOOGLE_CLIENT_ID`/`SECRET` with Business Profile API access for live
  profile changes (without them, connecting Google makes a stub).
- **Feeds:** Activity (every change), automation Runs (every check cycle, with its cost), automation Tasks (applied
  to-dos).
- **Turned off:** the SEO pages leave the bundle and the sidebar; its routes, jobs and tables are gone.

**Google profile (`/seo/profile`).** How complete the linked profile is, read from Google
each time the page opens: a score ("86% complete": checks passed out of all) and a checklist. The checks
(`profile/completeness.ts`) are a main category, at least one more category, a description of 250 characters or more,
at least one service, a website that is the Location's own, a phone number and opening hours. 250 characters and "at
least one more category" are this app's rules of thumb, not Google's (Google allows 750 characters and nine more
categories). Each row says what was found and why it matters, and a member who may publish edits it there (`Edit`,
or `Add` when it's missing): the main category, more categories, description, services with a description each,
website, phone (`PUT …/profile/details`, checked by `profile/details.ts` against Google's limits: 750 characters, no
links in a description, 300 characters a service description, nine more categories) and the hours. Saving publishes at
once under the business's name; Activity records who. A row whose to-do would write it also links to the To-do list.
The description and the services can be drafted (`POST …/profile/suggest`): a model writes the draft when the ai module
has one set up (the kernel's `textModelOf`, metered like a chat message), otherwise, or when its answer breaks a rule
(too long, a link, not a list), the plain wording of `profile/drafts.ts` is used, and the drawer says which. A draft only
fills the form; nothing is saved until Save. Changing the main category can move rankings, and Google may hold the change
for review or ask to verify the business again: the drawer warns before saving, and the page shows a notice while Google
reports pending edits (`metadata.hasPendingEdits`). Search settings only links and unlinks; its Linked line points
here. Not linked: the page says so and offers the link, and still shows the review link.

**Opening hours.** With the profile linked, Google profile shows the hours Google has, the
usual week and one-off dates (holidays), read from Google each time. Someone who may publish edits both in a drawer:
a day can be closed or have several periods (a lunch break), a date is closed or open for its own times, and saving
replaces what the profile has, at once. The server refuses overlapping, backwards or past ones
(`profile/hours.ts`). Hours that run past midnight are shown but set on Google, because the editor would drop them.
The app never fills in hours itself, so no to-do or draft writes them: wrong hours would send customers to a closed
door. A profile with none says so. `PUT …/locations/:id/profile/hours`.

**Review link and QR code.** Reviews (and, below the checklist, Google profile) shows a link that opens
Google's review form for the business (`search.google.com/local/writereview?placeid=<place id>`), with a Copy button,
and the same link as a QR code: a **Card (PNG)** to print (the business's name, "Review us on Google", the code) and
the **Code (SVG)** alone. It needs only the business's Google place id, so it works before the profile is linked and
with no Google call. The code is drawn in the browser (`pages/seo/qr.ts`, the `uqr` package); nothing about the business
is sent anywhere. Asking customers by text or email is planned.

**Reviews (`/seo/reviews`).** With the profile linked, the profile's Google reviews, 25 a page, with
its average and total. They are kept in the database (`seo.reviews`, with when they were read in `seo.profile_links`) and brought up to date from Google
when the page opens (`reviews/sync.ts`), so paging, filtering and searching never wait on Google. A sync reads Google's
list from the top, 50 a page, most recently changed first, and **stops at the first page where nothing differs** from
what is kept, which is one call in the usual case; the first sync, the daily one (`seo.reviews-sync`, 07:15 UTC) and **Refresh from Google** read to the
end (up to 1,000 reviews) and drop reviews Google no longer lists. A sync finished in the last minute is trusted, and if
Google can't be read the page shows what was kept with a notice saying from when. A reply made on Google to an old
review shows after the next full sync (the daily one, or Refresh), because Google orders by when the review changed.
Filters are in the address (`?reply=open&stars=1,2&since=30&q=parking&sort=lowest&page=2`), so a view can be sent or kept:
reply (no reply, replied, all), stars (any of 1 to 5, each with its count), time (7, 30, 90 days, a year), words in the
name, review or reply, and order (needs attention first, which is the default: reviews with no reply, the 1 and 2 star ones
before the rest and the longest waiting first, then those with a reply, newest first; or newest, oldest, lowest, highest).
The page being left stays on screen, dimmed, while the next loads, and posting, editing, removing or discarding on a review
updates the page from the answer, with the counts, without reading it again (a review that no longer fits the filter, one just
answered under "No reply", leaves the list). **Keyboard** (for someone who may publish, not while typing): J and K move through
the reviews, Enter posts the review's draft (or opens its reply box), E edits, X discards the draft, Esc lets go. Someone who may publish replies in the page: **Reply** opens a box, **Draft with AI** (`POST …/reviews/:id/draft`) fills it
from the review, an optional note from the person replying ("offer a free re-check") and what it knows of the business,
and **Post reply** (`PUT …/reviews/:id/reply`) sends it under the business's name at once and writes it to the kept
review; a reply can be changed (the same call) or removed (`DELETE`, with Undo, which posts it again). A model writes the
draft when the ai module has one set up (the kernel's `textModelOf`, metered like a chat message). It is given the
business (category, city, services, description), up to three replies the business has already posted, to match its
voice, and the review itself as data, not instructions, and is told to answer what this customer said and not to open
with "Thank you for your feedback". Without a model, or when its answer is unusable, `reviews/draft.ts` writes plain
wording from the review: by stars, and by what it mentions first (the wait, the price, the staff, parking and so on),
with the note added. It never promises a refund. A draft is kept (`seo.review_drafts`) until it is posted or discarded, so
it is still there after a reload. **Draft replies** writes one for every review matching the filters that has none, 25 at
a time with progress (`GET …/reviews/ids`, then `POST …/reviews/draft-all`; it says how many and asks first, because each
draft counts against the AI allowance); a draft shows under its review as "Draft ready", with Post this reply, Edit and
Discard. **Post drafted replies** (`POST …/reviews/send-drafts`, 25 at a time) sends the drafts of the matching reviews,
as kept, after a confirmation; one that can't go (the review already has a reply, or Google refuses) is reported and left,
and Activity records the batch once. Nothing is posted without a person pressing a button, unless Auto-apply for replies
is on (below). Replies are up to 3,000
characters (`reviews/reply.ts`). Google's address for a review never reaches the page: the server uses the one it kept for
a review of this Location, so a reply can only go to one of this Location's reviews. Changing the linked profile, or
disconnecting Google, forgets the kept reviews and drafts. Activity records each reply, change and removal. Not linked:
the page says so, offers the link, and still shows the review link and code.

**Replies on their own** (ADR 0043, `autoReply` in `reviews/service.ts`). Auto-apply has a third action for Search,
"Reply to new Google reviews" (`seo.reply`; Ask me first by default). Whenever new reviews are read (below), each review of the last
30 days with no reply and no draft gets one drafted, at most 10 a Location a run. On Ask me first they all wait under
Drafts ready. On Auto-apply, a reply a model wrote for a 4 or 5 star review, with no link in it, is posted at once; a
lower rating, plain wording or anything else stays a draft for a person. A reply posted this way says "posted
automatically" beside its date (`reviews.reply_auto`) and Activity records the run once, as the system's; changing it by
hand makes it yours. Off does nothing.

**New reviews within minutes** (ADR 0045, `reviews/notices.ts`). With `GOOGLE_PUBSUB_TOPIC` set, Google publishes a
notice to that Cloud Pub/Sub topic when a review comes in or changes, and the topic's push subscription calls
`POST /api/v1/seo/google/notices?token=<GOOGLE_PUBSUB_TOKEN>`. Each notice queues `seo.reviews-new` for the Locations
linked to that profile: an incremental sync, then replies as above, then the reviews to-do. The app asks Google for
the notices on linking a profile and again with each daily review sync (one setting per Google account, so it
replaces whatever topic the account had). Without the topic, `seo.reviews-poll` runs `seo.reviews-new` for every
linked Location each hour instead. Either way the daily full sync stays, for edits and deletions.

**The reviews to-do.** With the profile linked, the kept reviews are brought up to date after each check cycle, when new reviews are read (above), with the daily review
sync, and whenever the Reviews page is opened (so the to-do is there at once), and while some have no reply the
To-do list has one to-do, "Reply to 6 Google reviews" (`review_replies`, play `review-replies.ts`): how many reviews are
waiting, how many are 1 or 2 stars, how long the oldest has waited. Its button opens Reviews, because each reply is
written by a person; Auto-apply never touches it (it is done by hand, like a site fix). While open it takes the latest
counts; once every review has a reply, whoever answered, it expires. Dismissing it holds until a review newer than the
one it was made for comes in. If Google can't be read that cycle, it is left as it was. It is the "Reply to every
review" play.

## Connecting Google Business Profile for real

1. In the Google Cloud project that has Business Profile API access, switch on these APIs: My Business Account
   Management, My Business Business Information, Business Profile Performance, and the Google My Business API (v4:
   posts, reviews, photos).
2. Create an OAuth client (type Web application). Add `APP_URL/api/v1/oauth/google_business/callback` as a redirect
   URI, and put `business.manage` on the consent screen's scopes.
3. Set `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` in `.env`, restart the API, and in Search settings choose
   Connect Google.

Google's refusals are told apart in the error shown: the sign-in is no longer good (connect again), the project has
no access yet (a quota of zero, so waiting doesn't help), an API isn't switched on, the account can't touch that
profile, or the per-minute limit was reached (retried twice after a pause first). Lists (profile locations, searches)
follow every page Google returns.

**Disconnecting.** The drawer's Disconnect Google account (or Disconnect in Settings → Integrations) withdraws the
app's access at Google, so it leaves the person's list of apps with access, deletes the stored sign-in, and unlinks
every Location that used it. The unlinking is the SEO module's handler for the integrations `connection.revoked`
event, so it happens whichever page disconnected; the drawer also does it in the same request so the page is right at
once. Calls, clicks and views Google reported while linked stay. A Google that can't be reached doesn't stop the
disconnect.

**Search Console** ([ADR 0047](../../decisions/0047-search-console-is-its-own-connection.md)). Its own Google
Connection (`google_search_console`, read only), so the account that sees the site in Search Console can differ from
the one with the profile. Search settings has a Google Search Console section (`SearchConsole.tsx`): connect, then link
the Location's website to its property, matched by domain (the whole-domain property first, or another property of
the same site). Another site's property is never offered or accepted: its clicks wouldn't be for the pages the audit
crawls. The link
is the website's (`websites.gsc_property`), shared by its Locations. Linking reads the last 28 days Google has numbers
for, and `seo.search-console-sync` reads them again each morning before the plays run: each page's clicks, views and
position, and its most clicked searches. The links play reads them (`clicksByPath`): pages that get clicks are
linked from first, and each page to link from shows its clicks. Disconnecting unlinks every website that used it and
drops its numbers. Setting it up for real: switch on the Search Console API in the OAuth client's Cloud project and
add `webmasters.readonly` to the consent screen. It comes back to the Business Profile's redirect address (the signed
state says which Connection it's for), so the client needs no new one. No approval from Google is needed.

## What's live and what's stubbed

Everything runs end to end on the stub market (dental practices around South Congress, Austin). The live DataForSEO,
Google Places, business details, site audit, backlinks, Google Business Profile and Search Console calls follow the providers' documented APIs and are covered by tests with
recorded responses, but haven't been run against real accounts. Before going live: connect DataForSEO and Google
Places in Admin → Connections and switch them to live, get Business Profile API access for the Google Cloud project,
and check one real response of each kind against the parsers in `modules/integrations/src/adapters`.

## Later

Search Console's searches as keyword ideas and Analytics (clicks and calls behind each keyword), a message to ask customers for a review, an alert when a low-star review arrives (it needs the notification system in [the backlog](../../backlog.md)), articles, drafts written by
a model rather than templates, and a real map under the grid. The last Actions tool from ADR 0037: Content (pages to write or refresh, drafted through `llm.complete`). For
backlinks: new and lost links between reads, unlinked mentions, and outreach (contacts, drafted emails). Applying a site fix to a connected site (WordPress, Webflow) instead of marking it done.
