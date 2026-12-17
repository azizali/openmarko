# 0053. Backlinks: yours monthly, competitors picked and read on demand; what to do joins the To-do list

- Status: Accepted
- Date: 2026-11-25
- Affects: seo, integrations, shared, web

Written as 0039, before the plain names (0039), the sidebar by job (0041) and one file per play (0049) reached it on
another branch. Renumbered at the merge, with "suggestion" now a to-do made by the plays `backlink-gap` and
`broken-backlinks`, the Action plan now the To-do list, and the page its own sidebar row under Presence.

## Context

Backlinks were the next Actions tool after the Site audit and its Key pages (ADR 0037, 0038): links from other
websites to the Location's site, one of the main ways Google decides who to show on search and on the map. Unlike
key pages, the crawl can't see them: they live on other sites, so they need a provider with an index of the web.
DataForSEO's Backlinks API is one, and since 2026 it's pay as you go (no monthly minimum), at about $0.02 a request
plus a little per row. It answers at once, one task per request.

A list of every link pointing at a site is long and says nothing about what to do. What a local business can act on
is narrower: which websites link to the businesses that beat it and not to it (a directory to list on, the chamber,
the local paper, a supplier's "find a provider"), and which of its own pages other websites link to that are gone.

## Decision

1. **A check of its own** (`kind = 'backlinks'`) behind a new capability, `site.backlinks`, so it reuses the cycle,
   its Run and cost, and filing once. Its one task is answered as it's posted (like Perplexity), so nothing is
   collected later.
2. **Competitors are picked, and read on demand.** The Backlinks API is one request per business, so credits go only
   where someone chose. A member picks up to ten competitors (from the ones the rankings found, or a website typed);
   picking reads nothing. A read of yours (Check now, then monthly once someone has read by hand) reads your linking
   websites and links in full, your gone pages, and every picked competitor's totals in one request. **Read links** on
   a competitor is a backlinks check of that one alone: its linking websites and links. Nothing reads a competitor's
   links on a schedule.
3. **Lists, not intersections.** Each business read in full gets its strongest 1,000 linking websites (with the
   provider's spam score) and 1,000 links (three a website). Which websites link to competitors and not to you is
   worked out from the lists, so a competitor's list shows everything: the ones linking to you too, and the ones not.
4. **The provider reports facts; the module decides what to ask.** `seo/backlinks/logic.ts` (pure) picks the websites
   worth asking: spam left out; with two competitors read or more, one linking to two of them (one linking to a
   single competitor may be that business's friend), most competitors first, then the strongest; sites that link to
   everyone are left out, and directories are told apart (you list yourself there rather than ask). A gone page
   redirects to a key page sharing a word of its address, else the shallowest such page, else the home page.
5. **Two kinds of to-do, both done by hand**, source `backlinks`: `get_link` ("Get listed on yelp.com", "Ask
   austinchamber.com for a link"), the five best at once, naming the pages that link to the competitors; and
   `redirect` (one per gone page other websites link to). Marked done by a person, never by Auto-apply. An open ask
   expires once it's no longer in the gap (it links to you now, or its competitor was removed), as does a redirect
   whose page no longer answers with an error. A website already suggested as a listing isn't asked again.
6. **Its own page**, `/seo/backlinks`, under Presence: one table of you and each picked competitor (count, authority,
   its links read or a button to read them, and competitors to add); pick a row and every website linking to that
   business lists under it, each opening to its exact pages that link, whose pages they link to and with what words.
   Then the backlinks to-dos as cards. Nothing else: no history chart, no anchor-text report, no
   lost-links feed.

## Consequences

- A read of yours is six requests, about $0.12 plus up to $0.06 of rows; a competitor's is four, about $0.08 plus up
  to $0.06. Nobody spends credits on a competitor nobody asked about.
- People see one comparison, one business's list at a time, and at most five asks.
- A competitor's list goes stale until someone reads it again; its totals stay fresh with your reads.
- Your list is the strongest 1,000 websites: a business with more may have a website marked "not linking to you"
  that does. Rare for a local business.
- An admin cost estimate counts one read of yours a month for each Location with a website.
- Existing DataForSEO Connections keep the capabilities they were made with, so the migration adds `site.backlinks`.
- The live calls follow DataForSEO's typed client (`dataforseo-client`). Its own example groups links with
  `custom_mode.field = "domain"`, which the live API refuses ("Invalid Field"); links are asked with `domain_from`,
  and, refused, one a website (`one_per_domain`). A business's links are extras: a request the API refuses leaves
  them out and the read is still filed. Check one real response before going live.
- Later: new and lost links between reads, unlinked mentions (a site naming the business without a link), and
  outreach (contacts, drafted emails through `llm.complete`).
