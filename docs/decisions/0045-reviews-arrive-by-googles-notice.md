# 0045. New reviews arrive by Google's notice; profile numbers stay daily, searches monthly

- Status: Accepted
- Date: 2026-12-03
- Affects: seo, integrations, worker, deploy

## Context

One daily job (`seo.profile-sync`) read everything from a linked Google Business Profile: the daily calls, clicks and
views, last month's searches, and every review, then drafted replies. The Business Profile APIs are free (a
per-minute quota, no charge per call), so how often to read is about freshness, not cost. Each kind of data changes on
its own clock:

- Google gives calls, clicks and views two or three days late, and revises them for a while after. Reading more
  than daily brings nothing newer.
- Google gives the searches that showed a profile by month. Last month's never change once given.
- A review is visible the moment it is posted, and a quick reply is the point (ADR 0043). Once a day was up to a
  day late.

Google can say when a review comes in: the Business Profile Notifications API publishes `NEW_REVIEW` and
`UPDATED_REVIEW` to a Cloud Pub/Sub topic the app owns, set once per Google account.

## Decision

1. **Calls, clicks and views stay daily** (`seo.profile-sync`, 07:00 UTC), reading the last 35 days for Google's
   revisions. Nothing is read when a page opens: there is nothing newer to fetch. The dashboard says under its card
   that Google gives them two or three days late.
2. **Searches are read once a month**: last month's are asked for daily only until they are held.
3. **Reviews have their own jobs.** `seo.reviews-sync` (daily, 07:15 UTC) reads every review to the end for edits and
   deletions. `seo.reviews-new` reads the new ones for one Location (one call in the usual case), drafts or posts
   replies as ADR 0043 allows, and updates the reviews to-do.
4. **Google's notice queues `seo.reviews-new`.** With `GOOGLE_PUBSUB_TOPIC`, linking a profile (and each daily
   review sync) sets the account's notification setting to that topic. The topic's push subscription calls
   `POST /api/v1/seo/google/notices`, authenticated by a token in its address (`GOOGLE_PUBSUB_TOKEN`, compared in
   constant time). A notice names the profile; every active Location linked to it gets the job. The notice only says
   "look now": the sync reads Google as usual, so a lost, repeated or forged-but-valid notice costs one call.
5. **Without the topic, `seo.reviews-poll` runs `seo.reviews-new` for every linked Location each hour.** A fork with no
   Pub/Sub still answers within the hour, and development works without Google Cloud.

## Consequences

- With the topic, new reviews are read and answered within a minute or two of Google's notice.
- Google keeps one notification setting per account. Setting it replaces a topic another tool set for the same
  Google account.
- The token sits in the push address, so it reaches Pub/Sub's configuration and the server's access logs. Pub/Sub's
  signed OIDC tokens would avoid that, at the cost of checking Google's signing keys; this can move to that later.
- Without the topic, the hourly poll is one call per linked Location an hour, well inside Google's quota.
- Drafts now follow new reviews, not the day: the AI allowance is used as reviews arrive, still at most 10 a run per
  Location and only for reviews with no reply and no draft.
- The notifications call follows Google's documentation but, like the rest of the live adapter, has not yet run
  against an approved Cloud project.
