# Plays

A **play** is a known way to rank a business better on Google. Each one is a rule the app runs on a Location, a step it
walks the customer through, or help text. A rule that finds something to do makes a **To-do** in the To-do list,
with the evidence it was based on, and applying it is a Task with Undo. Auto-apply applies it on its own where the
Organization allows that Action.

The list lives in code, in [plays.ts](../../../modules/seo/src/plays.ts), so the docs, the app and the marketing site
read one source. `GET /api/v1/organizations/:orgId/seo/plays` returns it. A test checks that every play with a rule
names a function that exists in [generate.ts](../../../modules/seo/src/to-dos/generate.ts).

## The Plays page

[Plays](../../../apps/web/src/pages/seo/Plays.tsx) shows, at a glance, what the app does for a Location and where
each play stands. The header says how many plays are working on the Location (built, and not waiting on setup).

The built and partial plays follow, grouped by what they move, one line each: what it `watches`, the play, and who
makes the change: **Runs on its own** when the Organization's Auto-apply level for the play's `auto` action is on,
**One click** when it asks first, **You add it to your site** for `applies: website`. A play with changes has a
button that opens them under it: its summary, its open To-dos as the same cards the To-do list uses (apply, edit a
post, `Not now`, Details with before and after, Undo), and what it did in the last 30 days. A play without any shows a
badge (`All clear`, `Done`); one that can't look yet says what it needs (`needs`: the linked profile, a map check or a
site audit) with a button to get it. Planned plays close the page under **Coming next**, by title.
`GET .../locations/:locationId/plays` returns all of this: `openTodos`, `doneTodos`, `blocked` and `checkedAt` beside
the counts, and `step` (`{ done }`) for a setup play. A setup play still to do shows `To do` and opens its steps.

`applies` says who makes the change. `google`: the app does, when the button is pressed, through the profile, and Undo
puts it back. `website`: the customer does, because the app has no way to edit their site; the To-do lists the pages
and what to paste, and marking it done lets the next site audit check it. Internal links are the one play like this
today. Editing a site for the customer needs a site connection (a CMS or a code host), which is a decision of its own.

Every Location gets every play. A play isn't switched on per Organization or per Location.

## Adding a play

1. Write the rule in `todos/generate.ts`: it reads data the checks already gathered and returns drafts with
   `evidence` and a `fingerprint` (so a done or dismissed one never returns). Add it to `generateTodos`.
2. A new kind of To-do needs a payload in `todos/kinds.ts`, a Task executor in `todos/executors.ts`,
   and a label in `apps/web/src/pages/seo/actions.tsx`. A new field on an existing kind (as `services` was for
   `profile_change`) needs only the payload variant, the apply and undo, and how the web app shows it.
3. Add the entry to `plays.ts` and set its `status`, `needs`, `applies`, `watches`, `auto` and `idle`. Update the table below.

## The plays

Status: **built** works end to end, **partial** works but leaves out part of it, **planned** isn't built.

| Play | Moves | Status | What it does, and what's left |
|---|---|---|---|
| Use the categories your competitors use | Maps | built | `categoriesRule`: from the full profiles of the top three map competitors (not the one category a map result shows), the categories the first lists or two of the three list and you don't, up to 5 and Google's 9, each saying who lists it; you tick the ones that describe your business (ADR 0044). |
| List every service, with a description | Maps | built | `servicesRule`: services you entered that the profile's Services lacks, each with a description naming the service and city. `rivalServicesRule`: what customers of the competitor first on your map mention in its reviews, as services to tick, named and described by a model when one is set up (ADR 0044). |
| Say what you offer in the profile description | Maps | built | `descriptionRule`. |
| Post on your profile | Maps | partial | `postRule`: a post when none went out in 28 days. Left: a photo from a real job, one named area, case-study posts. |
| Reply to every review | Maps | built | `refreshReviewReplies`: one to-do while any of the newest reviews has no reply, which opens the Reviews page. There a reply is drafted (by AI when a model is set up) and posted by a person, or drafts are written for every waiting review, read under **Drafts ready**, and posted together (`draftMany`, `sendDrafts`). With Auto-apply for `seo.reply`, new reviews are drafted as they come in (ADR 0045) and 4 and 5 star ones answered on their own (ADR 0043). It leaves when none is left. |
| Ask every customer for a review | Maps | planned | The Reviews page has the review link and a QR code to print. Left: sending the link by email or text from the app, and counting who was asked and who left a review. Deferred until notifications: both need a sender in the business's name and opt-outs (root plays.md). |
| Show up for emergency searches | Google search | built | Runs only when the owner said the business takes emergency or same-day work (asked at Setup, changed in Settings → Business; ADR 0046): unanswered shows "Needs setup", no shows Off, and either way no emergency search, service or category is suggested by any play. `emergencyRule`: emergency searches (emergency, urgent, 24/7, same day, after hours, open now, tonight) that showed the profile in three months and aren't tracked get tracked; while a tracked one is past Google's first page or one isn't tracked, and the profile's description, services and categories don't mention emergency or same-day work, emergency services named after the searches (and "Same-day appointments") to tick. |
| Link pages that get visitors to the pages that earn | Google search | built | `linkRule` from the Key pages and the crawl. With Search Console linked (Search settings), the pages to link from are the most clicked in its last 28 days, and a page with clicks counts when it names part of the keyword; each shows its clicks (ADR 0047). Without it, the pages most linked to come first. |
| Fill the gaps your competitors left | Google search | planned | An assistant Tool that compares the top three pages with yours, then interviews the owner for what they missed. |
| Get the links your competitors have | Google search | planned | Needs a backlinks provider. A by-hand To-do per link, with a check that it isn't nofollow. |
| Link Google Analytics to your profile | Maps | built | A setup step, not a To-do: it doesn't move calls, so it doesn't compete with those that do. Once the profile is linked, the Dashboard shows a row with the clicks to make in Analytics (Admin, Product links, Google Business Profile links), and Plays opens the same steps. Google offers no way to make or see the link, so the owner closes it ("I've linked it" or "I don't use Analytics", `locations.analytics_linked_at`). |
| How Google ranks you: anchors, body, clicks | Google search | planned | Help text. |

The rules that were already here, for tracking and fixing rather than from a play, are in the table in the
[SEO README](README.md): `listing`, `keyword`, `question` and `site`.

## Where the plays came from

The first plays are from short videos on Google Business Profile optimisation, kept in [plays.md](../../../plays.md)
at the repo root as the author's notes. This page is the maintained list.
