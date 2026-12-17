# 0041. The sidebar is grouped by what people come to do, one row per page, with what waits counted

- Status: Accepted
- Date: 2026-12-02
- Affects: web, seo
- Amends: [0037](0037-rankings-and-actions.md) (decision 1: Rankings and Actions as one sidebar row each, their pages as tabs)

## Context

ADR 0037 put SEO in the sidebar as two rows, Rankings and Improve, each standing for several pages shown as tabs (and,
later, listed under the row). It grouped pages by how the module works: measure, then act. Two kinds of people use
the app, and neither thinks that way:

- A **local business owner** wants to know, fast, whether things are working and what needs them. Under Improve,
  Reviews (a daily inbox) sat beside the Site audit (a report) and Plays (a catalogue), with nothing saying anything
  was waiting.
- A **marketing agency** works across many clients and wants depth one click away, not behind a group and a tab.

The page's heading said the group ("Improve") rather than the page, and the sidebar and the tabs were two ways to the
same place.

## Decision

1. **One row per page, grouped by job.** Top, with no heading: Dashboard, **To-do** and **Reviews**, where what needs
   someone is. Then **Presence** (Google profile, **Website**: the site audit and its Key pages) and **Rankings** (Google
   Maps, Google search, AI answers, Competitors). Search settings moves to the foot, beside Settings. Optional modules
   keep adding their own rows (Automation, the AI group).
2. **What waits is counted.** To-do and Reviews show how many open to-dos and reviews without a reply the Location being
   looked at has (`GET /seo/locations/:id/counts`, from kept data only, so it never waits on Google). The sidebar reads
   them again on every move between pages and when a page announces a change (`announceCountsChanged`). `NavItem.badge`
   names the count; with SEO out of the build the counting hook folds away.
3. **A page's heading is its own name.** Tabs stay only where pages are views of one thing: the To-do list and Plays
   ("By play") under To-do. A deep page keeps "Google Maps ›" above its name as the way back.
4. **A section's title sits above its card, not inside it.** The card holds only content; titles line up on one edge
   and read as the page's outline. A section's controls (a period switch, "All 21 ›") sit on the title's line. Chosen
   over titles inside after comparing both on the Dashboard and the To-do list: inside, every card gains a header row
   and a page of them reads as a wall of boxes. The exception is a card whose label is part of its figure (the
   Dashboard's Google Maps card).

## Consequences

- The sidebar is about fourteen rows with SEO on, which 0037 found too busy as a flat list. Group headings and counts
  are meant to carry it; the narrow sidebar still fits.
- Next steps from the same review, not done here: the Dashboard led by what needs someone, one approval queue (To-do,
  Automation's Changes, Plays), and a Clients view across every client for Partners.
- New SEO pages add a sidebar row in the group they belong to, not a tab.
