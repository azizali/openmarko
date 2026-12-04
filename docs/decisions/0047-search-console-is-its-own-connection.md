# 0047. Search Console is its own Google Connection, linked per website, read as a 28-day window

- Status: Accepted
- Date: 2026-12-03
- Affects: seo, integrations, shared, web, worker, deploy

## Context

The links play (plays.md, play 7) says: find the pages of your site that get clicks from Google, and link from them
to the page that earns. The app picked those pages from the site crawl, by how many other pages link to them, which
says nothing about whether anyone reaches them. Search Console has the real numbers: clicks, views and average position
for each page, and the searches behind them. Other parts want the same data later (the content work, the emergency
play, "did it work").

The Organization already connects Google for its Business Profile (`google_business`, scope `business.manage`). Three
facts weigh against adding Search Console to that Connection:

- The Search Console property often belongs to a different Google account (whoever built the site) from the one that
  manages the profile.
- The Business Profile APIs need Google to approve the Cloud project by hand. The Search Console API doesn't, and its
  read-only scope (`webmasters.readonly`) never changes anything.
- One site can serve several Locations, and the property is the site's, not the Location's.

## Decision

1. **A provider of its own**, `google_search_console`, with the capability `site.searches` (`sites()`, `pages(site,
   range)`, `queries(site, range)`) and only the `webmasters.readonly` scope. It uses the same OAuth client
   (`GOOGLE_CLIENT_ID`) and is connected from Search settings, apart from the profile. Every Google Connection comes
   back to the redirect address the client already lists (Business Profile's); the signed state names the Connection.
   Without the client it connects a stub, which answers for the website's domain with the pages the stub site audit
   crawls, and can be linked like a real one.
2. **Linked on the website** (`websites.gsc_connection_id`, `gsc_property`), so every Location on the same site shares
   it. Linking picks the property that is the website's domain: the whole-domain property (`sc-domain:`) first, then
   the https address with and without `www`, then http. Only the website's own properties are offered or accepted:
   another site's clicks wouldn't be for the pages the audit crawls and the links play links on. The website is the
   Location's, the one its Google Business Profile names (the profile check flags a mismatch); changing it moves the
   Location to another website, which isn't linked until someone links it.
3. **A 28-day window, replaced whole.** A daily job (`seo.search-console-sync`, 06:30 UTC, before the plays run at
   07:30) reads the 28 days ending three days ago (Google's numbers settle after two or three): every page with its
   clicks, views and position (`site_search_pages`) and the 5,000 most clicked searches by page
   (`site_search_queries`). Linking reads it at once. Day-by-day history isn't kept yet.
4. **The links play ranks by clicks.** With clicks held, the pages to link from are ordered by their clicks, and a page
   that gets clicks counts when it names part of the keyword, not only all of it. The to-do lists each page's clicks
   and says so in its evidence. Without Search Console it works from the crawl as before.
5. **Disconnecting drops the numbers.** Revoking the Connection, from Search settings or Settings → Connections,
   unlinks every website that used it and deletes its rows: they would only go stale.

## Consequences

- An Organization may sign in to Google twice, once per Connection. That is the cost of letting a different account
  hold each.
- The OAuth consent screen lists the `webmasters.readonly` scope and the Cloud project needs the Search Console API
  switched on (docs/configuration.md). The live calls follow Google's documentation but haven't run against a real
  property yet.
- Searches too rare for Google to name are missing from `site_search_queries`, so a page's searches add up to less
  than its own row. Readers use `site_search_pages` for a page's totals.
- A whole-domain property covers the site's other subdomains; only the website's own host (with or without `www`)
  counts toward the links play.
- Trends ("did it work") need day-by-day rows, a table of their own when something reads them.
