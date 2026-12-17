# Plays

A **play** is a known way to rank a business better on Google. Each one is a file the app runs on a Location. A play
that finds something to do makes a **To-do** in the To-do list,
with the evidence it was based on, and applying it is a Task with Undo. Auto-apply applies it on its own where the
Organization allows that Action.

Each play is one file in [modules/seo/src/plays/](../../../modules/seo/src/plays/), named by its id, with three parts
([types.ts](../../../modules/seo/src/plays/types.ts)):

- `meta`: what the docs and the app say about it (title, summary, `needs`, `applies`, `watches`, `auto`, `idle`, `status`).
- `owns(kind, payload)`: which To-dos are its own, so the To-do list groups by play without storing it.
- `detect(ctx, context)`: what to suggest now, as drafts, from data the checks already gathered
  ([context.ts](../../../modules/seo/src/plays/context.ts) gathers it once per run).

Applying a To-do belongs to its kind, not its play (`todos/kinds.ts`, `todos/executors.ts`), because several plays make
the same kind: categories, services and the description are each a `profile_change`.
[index.ts](../../../modules/seo/src/plays/index.ts) lists them in the order they run;
[run.ts](../../../modules/seo/src/plays/run.ts) runs them after each check and once a day and stores what they suggest.
Only built (or partly built) plays are in the list; the rest are the roadmap below.
`GET /api/v1/organizations/:orgId/seo/plays` returns it. Tests check that every play has its own file and an idle line,
and that every kind of To-do belongs to exactly one play.

## On the To-do list

There is no page of its own for the plays: the [To-do list](../../../apps/web/src/pages/seo/Plan.tsx) is grouped by
them (ADR 0051). Each play with open To-dos is a heading, the play with the most useful To-do first, saying who makes
its changes and what it does: **Runs on its own** when the Organization's Auto-apply level for the play's `auto`
action is on, **One click** when it asks first, **You tick what applies** for a play that `picks`, **You add it to
your site** for `applies: website`. Its To-dos follow as cards (apply, edit a post, `Not now`, Details with before and
after). The plays with nothing open come after, in one card, a line each: what it looked at and when (`idle`,
`checkedAt`) with `All clear`; `Off` (emergency work, answered no); or what it needs (`needs`: the linked profile, a
map check, a site audit, a backlinks read, the owner's answer) with `Needs setup` and the button to get it.
`GET .../locations/:locationId/plays` returns the plays with `open` and `done` counts, `blocked`, `off` and
`checkedAt`; the To-dos themselves come from `GET .../todos`, each carrying its `play`.

`applies` says who makes the change. `google`: the app does, when the button is pressed, through the profile, and Undo
puts it back. `website`: the customer does, because the app has no way to edit their site; the To-do lists the pages
and what to paste, and marking it done lets the next site audit check it. Internal links, website fixes and redirects of
gone pages are done this way. Editing a site for the customer needs a site connection (a CMS or a code host), which is a decision of its own.

Every Location gets every play. A play isn't switched on per Organization or per Location.

## Adding a play

1. Add `plays/<id>.ts` exporting `play`: its `meta`, `owns` and `detect`. `detect` returns drafts with `evidence` and a
   `fingerprint` (so a done or dismissed one never returns). Add it to the list in `plays/index.ts`.
2. A new kind of To-do needs a payload in `todos/kinds.ts`, a Task executor in `todos/executors.ts`,
   and a label in `apps/web/src/pages/seo/actions.tsx`. A new field on an existing kind (as `services` was for
   `profile_change`) needs only the payload variant, the apply and undo, and how the web app shows it.
3. Update the table below, and the case in the "every To-do belongs to exactly one play" test.

## The plays

Status: **built** works end to end, **partial** works but leaves out part of it.

| Play | Moves | Status | What it does, and what's left |
|---|---|---|---|
| Use the categories your competitors use | Maps | built | `steal-categories.ts`: from the full profiles of the top three map competitors (not the one category a map result shows), the categories the first lists or two of the three list and you don't, up to 5 and Google's 9, each saying who lists it; you tick the ones that describe your business (ADR 0044). |
| List every service, with a description | Maps | built | `service-list.ts`: services you entered that the profile's Services lacks, each with a description naming the service and city. `rivalServiceDrafts`: what customers of the competitor first on your map mention in its reviews, as services to tick, named and described by a model when one is set up (ADR 0044). |
| Say what you offer in the profile description | Maps | built | `profile-description.ts`: a description naming the services you offer and where, when it's short or misses them. |
| Post on your profile | Maps | partial | `google-posts.ts`: a post when none went out in 28 days. Left: a photo from a real job, one named area, case-study posts. |
| Reply to every review | Maps | built | `review-replies.ts`: one to-do while any of the newest reviews has no reply, which opens the Reviews page. There a reply is drafted (by AI when a model is set up) and posted by a person, or drafts are written for every waiting review, read under **Drafts ready**, and posted together (`draftMany`, `sendDrafts`). With Auto-apply for `seo.reply`, new reviews are drafted as they come in (ADR 0045) and 4 and 5 star ones answered on their own (ADR 0043). It leaves when none is left. |
| Show up for emergency searches | Google search | built | Runs only when the owner said the business takes emergency or same-day work (asked at Setup, changed in Settings → Business; ADR 0046): unanswered shows "Needs setup", no shows Off, and either way no emergency search, service or category is suggested by any play. `emergency-keywords.ts`: emergency searches (emergency, urgent, 24/7, same day, after hours, open now, tonight) that showed the profile in three months and aren't tracked get tracked; while a tracked one is past Google's first page or one isn't tracked, and the profile's description, services and categories don't mention emergency or same-day work, emergency services named after the searches (and "Same-day appointments") to tick. |
| Link pages that get visitors to the pages that earn | Google search | built | `internal-links.ts`, from the Key pages and the crawl. With Search Console linked (Search settings), the pages to link from are the most clicked in its last 28 days, and a page with clicks counts when it names part of the keyword; each shows its clicks (ADR 0047). Without it, the pages most linked to come first. |

| Track what people search to find you | Google search | built | `track-searches.ts`: the searches that showed the profile last month, and once a month what the strongest competitor's site ranks for. |
| Track what people ask AI assistants | AI answers | built | `track-questions.ts`: Google's "People also ask" for your keywords. |
| Get listed where AI assistants look | AI answers | built | `get-listed.ts`: a directory cited in at least two AI answers you're not listed on. |
| Get the links your competitors have | Google search | built | `backlink-gap.ts`: the websites linking to the competitors whose links were read and not to you, five at most, each a by-hand to-do (ADR 0053). |
| Keep the links to pages that are gone | Google search | built | `broken-backlinks.ts`: a redirect for each page of your site that other websites link to and that no longer loads (ADR 0053). |
| Fix what holds your website back | Google search | built | `fix-website.ts`: the latest site audit's errors and warnings, one to-do per kind of issue; one the next audit doesn't find leaves. |

## Not built yet

Each becomes a file in `plays/` once it's built.

| Play | Moves | What it needs |
|---|---|---|
| Ask every customer for a review | Maps | The Reviews page already has the review link and a QR code to print. Left: sending the link by email or text from the app, and counting who was asked and who left a review. Deferred until notifications: both need a sender in the business's name and opt-outs (root plays.md). |
| Fill the gaps your competitors left | Google search | An assistant Tool that compares the top three pages with yours, then interviews the owner for what they missed. |
| How Google ranks you: anchors, body, clicks | Google search | Help text. |

Linking Google Analytics to the profile was a setup step on the Dashboard until 2026-12-03. It was removed because the
app can neither make that link nor see it, and it doesn't move calls.

## Where the plays came from

The first plays are from short videos on Google Business Profile optimisation, kept in [plays.md](../../../plays.md)
at the repo root as the author's notes. This page is the maintained list.
