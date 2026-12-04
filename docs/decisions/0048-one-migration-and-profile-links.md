# 0048. The migrations start again as one; a Location's Google profile is its own row, and reviews hang off it

- Status: Accepted
- Date: 2026-12-04
- Affects: seo, kernel, web, deploy
- Amends: [0020](0020-production-deploy-with-kamal-from-ci.md) (migrations frozen after the first deploy)

## Context

Production holds only test data, and the migration history had grown to 26 files, several of them fixing the ones
before (dropped tables, renamed columns, data fixes for rows that existed then). The schema also kept things only
for the history's sake: the to-dos table still had its first name, `suggestions`, so renaming needed no migration;
the phone and computer split of profile views was nullable for days stored before it was kept.

A Location's link to its Google Business Profile was two columns on `locations` (`gbp_connection_id`,
`gbp_location_name`), and what came from the profile hung off `locations` too. Linking another profile, or Google
being disconnected, had to delete the old profile's reviews, drafts and sync state by hand (`forgetReviews`), and a
missed case once left another business's reviews on a Location (fixed in 27ea3a0).

## Decision

1. **One migration.** The 26 migrations are replaced by one, `0000_initial`, generated from the schema, plus the two
   lines Drizzle can't write (the `vector` extension and the HNSW indexes on `knowledge.chunks`). Production is reset
   to empty, accounts included, once, by hand. From then on migrations are frozen again, as ADR 0020 says.
2. **`profile_links`**, one row per linked Location (its primary key is `location_id`): the Google Connection that
   reaches it, Google's name for it, when its reviews were last read and the profile's average and total (what
   `review_sync` held, which is gone).
3. **Reviews and drafts reference `profile_links`** and cascade from it. Unlinking deletes the row; linking another
   profile replaces it; linking the same profile again updates its Connection and keeps it. No clean-up code.
4. **Calls, clicks and searches stay on the Location** (`profile_metrics`, `profile_search_terms`). They are the
   business's history, read by the Dashboard's charts, and outlive a Google disconnect.
5. **No names or nulls kept for history.** The table is `todos` (indexes `todos_fingerprint`, `todos_open`);
   `impressions_maps_mobile` and `impressions_search_mobile` are required.
6. In code, `getLocation` returns the Location with its link (`l.profile`, null when not linked).
   `selectLocations` and `withProfile` do the same for other queries.

## Consequences

- A fork that has deployed with real data must not take this migration as it is: it would try to create tables that
  exist. Such a fork keeps its history and adds a migration for the `profile_links` change instead.
- The production reset loses every account; the app admin is made again with `bun run admin:create`.
- A per-play state table (an owner's answer, a step done by hand) is left out until a play needs one.
