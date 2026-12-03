# 0044. What a to-do takes from a competitor is ticked by the owner before it goes to Google

- Status: Accepted
- Date: 2026-12-02
- Affects: seo, web

## Context

The "copy the #1 competitor's services" play (plays.md, play 1) asks for the services a competitor lists on its
Google Business Profile. Google shows a profile's own Services list only to its owner: neither the Places API nor the
search-data provider returns it for anyone else. What the provider does return for any business is its full profile
(every category, where a map result shows one or two) and the topics its customers mention in reviews, which for a
local business are mostly services ("invisalign", "veneers") with some qualities mixed in ("gentle", "saturday").

Either way, a competitor offering something is no proof the business offers it, and a service listed that the
business doesn't do sends the wrong customers.

## Decision

1. **A competitor's full profile is read and kept on its place** (`places.topics`, `places.details_at`), for the top
   three businesses ahead on the map, at most once a month each (`catalog/place-details.ts`, one `places.details`
   request). The rules compare against every category they list, not the one the map shows.
2. **Services come from the #1 competitor's review topics** (`rivalServicesRule`). Praise, filler, days and feelings
   are dropped; what's already on the profile or entered by the business is left out. With a model, it keeps only real
   services, names them as people search ("whitening" → "Teeth whitening") and writes each a description naming the
   service and the city; without one, each topic is a service with the plain blurb.
3. **The owner ticks what they offer.** A profile change with `from` (the competitor) is a to-do to choose from:
   applying it needs `keep`, the names ticked, and sends only those. Auto-apply and the assistant never apply it
   whole. The to-do keeps the whole list and records what was ticked (`kept`), so Undo offers every one again.
4. **A profile change adds; it never replaces.** Applying a categories or services change puts what it adds on top of
   what the profile has at that moment, so two changes applied one after the other both stay.
5. **Categories are ticked too** (`categoriesRule`): from the top three's full lists, those the first lists or two of
   the three do, up to 5 and within Google's 9 more, each with who lists it (`notes`). A category that doesn't describe
   the business shows it to people looking for something else, so it is the owner's call like a service.
6. **A new to-do only when the competitor or its topics change** (the fingerprint names the place and the topics), so
   the model isn't asked every cycle.

## Consequences

- Reading three competitors' profiles costs about $0.016 a Location a month on DataForSEO's price.
- Without a model the service names are the customers' own words ("Cosmetic"), which the owner can untick; the
  descriptions are the plain blurb.
- Every competitor's page offers the same: its categories and topics join the open list to tick (or start one), so
  acting on what a competitor page shows never means a second list.
- Review topics miss services nobody mentions. A competitor's website, crawled, would find more; not done here.
