# SEO: data model

Status: **built** (`modules/seo/src/schema.ts`, in the one migration `0000_initial`, ADR 0048). Q1 to Q12 refer to the planning questions; every one
is decided below. ADR 0033 records the decisions.

What changed while building (2026-11-22):

- Locations are checked on **automation's schedule** (one `automation.schedules` row per Location, job `seo.check`), so there
  is no `next_check_at`. Each cycle of checks is one automation Run; its cost is the sum of its provider calls.
- `locations.takes_emergencies` (nullable boolean) is the owner's answer to whether the business takes emergency or same-day
  work: null until answered, and only true lets emergency searches, services and categories be suggested (ADR 0046).
- `websites.gsc_connection_id` and `gsc_property` link a website to its Search Console property, shared by every
  Location on it; `search_synced_at` is when its numbers last came in. `site_search_pages` (clicks, views and position
  per page) and `site_search_queries` (the most clicked searches per page) hold the last 28 days Google has numbers
  for, replaced whole each day (ADR 0047).
- `locations` also keeps `city`, `country_code`, `services` (keyword and question ideas come from them) and `engines` (the
  AI assistants its questions are asked of). `check_every` is `daily`, `weekly` or `monthly`.
- `keyword_metrics` is keyed by `country_code` (two letters) rather than a provider location code.
- `checks` also keeps `queue`, `calls` and `error`; its status is `running`, `filing` (claimed by the one collection that
  files it), `done` or `failed`. `provider_tasks.raw` holds the normalised result and `error` why a task failed.
- `todos.score` orders the list (higher first). The table was `suggestions` until ADR 0048.
- A Location's Google Business Profile link is its own row, `profile_links` (ADR 0048): reviews and drafts cascade
  from it, so unlinking or linking another profile forgets them.
- A business is set up once per Organization: a partial unique index on `locations (organization_id, place_id)` for
  Locations that aren't archived.
- "Checking" and a cycle's "finished" follow its automation Run, which finishes after the to-dos are written.

Decided (2026-11-21):

- Q1: an Organization has several Locations; the SEO pages show a Location switcher only when there's more than one.
- Q2: Websites are their own table.
- Q3: the public catalog is shared across Organizations.
- Q5: DataForSEO is the app's own account; customers pay through Plan limits, real spend is tracked per Organization.
- Q6: scheduled checks use the standard queue with postback (polling as fallback); the first check at Launch uses priority.
- Q7: v1 uses Google Business Profile and Places; Search Console and Analytics come later.
- Q8: engines are ChatGPT, Google AI Overviews and Perplexity.
- Q9: grid size and how often a Location is checked are limited by the Plan (`limit.seo_grid_size`, `limit.seo_checks_per_month`).
- Q10: API costs becomes an App admin page with real spend per Organization.
- Q11: onboarding starts after creating an Organization when SEO is on, and from the SEO page with no Location; customers see Plan usage, not dollars.

- Q4: applying a to-do goes through an automation Task executor (Apply, Undo, Activity, Auto-apply); the `seo`
  module depends on `automation`.
- Q12: v1 includes competitor facts from Maps results, the results card (Business Profile performance), and three
  more to-do kinds: get listed, question ideas from "People also ask", and profile gaps. Review replies are not
  in v1, so there is no `reviews` table yet.
- Google Business Profile API access is not approved yet; the Google adapter is built and tested in stub mode until
  it is.

All tables live in the Postgres schema `seo`. Ids are UUIDv7 made in the app. Timestamps are `timestamptz`.

## The three layers

1. **Public catalog.** Facts about the outside world that are the same for everyone: Google businesses, their
   ratings over time, monthly searches for a term. No `organization_id`. A row says nothing about who tracks it (Q3).
2. **What an Organization tracks.** Its Locations, Websites, keywords, questions, competitor exceptions and
   to-dos. Every row has `organization_id` and cascades when the Organization is deleted.
3. **Results.** What each check found, over time. Summaries are worked out once, when results arrive, so pages
   read small tables and never add up raw data on request.

Rule for `organization_id`: a table that routes query directly carries it (for scoping and cascade). A pure child
row (a grid spot, a SERP item, an AI mention) cascades from its parent and does not repeat it.

## Overview

```mermaid
erDiagram
    auth_organization ||--o{ websites : owns
    auth_organization ||--o{ locations : owns
    websites |o--o{ locations : "serves"
    places |o--o{ locations : "is (Google Business Profile)"
    integrations_connections |o--o{ locations : "Google Business Profile"

    locations ||--o{ keywords : tracks
    locations ||--o{ questions : tracks
    locations ||--o{ competitor_overrides : "adds or hides"
    places ||--o{ competitor_overrides : ""
    keyword_metrics |o--o{ keywords : "searches a month"

    locations ||--o{ checks : "is checked"
    checks ||--o{ provider_tasks : "sent to DataForSEO"
    automation_runs |o--o{ checks : "cost and log"

    checks ||--o{ map_scans : "Maps check"
    checks ||--o{ serp_results : "Keywords check"
    checks ||--o{ ai_answers : "AI answers check"

    places ||--o{ place_snapshots : "rating over time"
    locations ||--o{ todos : "what to do next"
    automation_tasks |o--o| todos : "Apply / Undo"
```

Outside the `seo` schema: `auth.organization` (Better Auth), `integrations.connections` (the Google Connection),
`automation.runs` and `automation.tasks` (Q4). Usage and cost per DataForSEO call are recorded by
`integrations.invoke()` as for any metered provider.

## 1. Public catalog

```mermaid
erDiagram
    places ||--o{ place_snapshots : ""

    places {
        uuid id PK
        text google_place_id UK "ChIJ..."
        text cid "Google's numeric id, from Maps results"
        text name
        text primary_category
        text_array categories
        text address
        float lat
        float lng
        text domain "null when none"
        text phone
        text_array topics "what its customers mention in reviews"
        timestamptz details_at "full profile last read; monthly"
        timestamptz first_seen_at
        timestamptz updated_at
    }
    place_snapshots {
        uuid place_id PK,FK
        date observed_on PK
        numeric rating
        int review_count
        int photo_count "null when the source doesn't say"
        bool is_claimed
        text source "maps | business_data | gbp"
    }
    keyword_metrics {
        uuid id PK
        text term
        text country_code "two letters"
        text language_code
        int monthly_searches
        numeric cpc
        numeric competition
        int_array trend "last 12 months"
        timestamptz refreshed_at
    }
```

- `places` gets one row per business seen in any result, upserted by `google_place_id`. Competitors are rows here,
  not a list somebody types.
- `place_snapshots` keeps at most one row per place per day. Maps results already carry rating, review count,
  categories and claimed, so most snapshots cost nothing. New reviews a month is the change between two snapshots.
- `keyword_metrics` is unique on `(term, country_code, language_code)` and refreshed monthly, once, however many
  Organizations track the term.

## 2. What an Organization tracks

```mermaid
erDiagram
    websites |o--o{ locations : ""
    locations ||--o{ keywords : ""
    locations ||--o{ questions : ""
    locations ||--o{ competitor_overrides : ""
    locations ||--o{ key_pages : ""
    key_pages ||--o{ key_page_keywords : ""
    keywords ||--o| key_page_keywords : "for one key page at most"

    websites {
        uuid id PK
        text organization_id FK
        text domain "unique per Organization"
        uuid gsc_connection_id FK "integrations.connections"
        text gsc_property "sc-domain:example.com"
        timestamptz search_synced_at
        timestamptz created_at
    }
    locations {
        uuid id PK
        text organization_id FK
        uuid website_id FK "null: no website"
        uuid place_id FK "null until matched"
        text name
        text address
        float lat
        float lng
        text timezone
        text city
        text country_code
        text language_code
        text_array services
        text_array categories "Google's categories picked to track"
        text_array cities "Google's places picked to track, like Springfield, IL"
        text_array engines
        text status "draft | active | paused | archived"
        smallint grid_size "5, 7 or 9"
        int grid_radius_m
        text check_every "daily | weekly | monthly"
        text created_by
        timestamptz created_at
    }
    keywords {
        uuid id PK
        text organization_id FK
        uuid location_id FK
        text term "unique per Location"
        uuid metric_id FK "keyword_metrics"
        bool active
        bool maps "searched on Google Maps from every grid spot"
        bool organic "searched on Google search"
        text source "onboarding | suggestion | manual"
        text created_by
        timestamptz created_at
    }
    questions {
        uuid id PK
        text organization_id FK
        uuid location_id FK
        text text "unique per Location"
        bool active
        text source "onboarding | suggestion | manual"
        text created_by
        timestamptz created_at
    }
    competitor_overrides {
        uuid id PK
        text organization_id FK
        uuid location_id FK
        uuid place_id FK
        text action "added | hidden"
        text created_by
        timestamptz created_at
    }
    key_pages {
        uuid id PK
        text organization_id FK
        uuid location_id FK
        text path "unique per Location: /services/whitening"
        text status "key | declined"
        text created_by
        timestamptz created_at
    }
    key_page_keywords {
        uuid keyword_id PK "FK keywords"
        uuid key_page_id FK
    }
```

- A Location is the business being tracked (Q1: several per Organization). Its status is `draft` through
  onboarding and becomes `active` at Launch.
- A Website can serve several Locations (Q2). Google search positions are read for the Website's domain.
- Competitors found in results are never stored as tracked rows. `competitor_overrides` holds only the exceptions:
  added by hand (shown as **Added by you** until the next check) or hidden.
- `key_pages` are the pages a Member chose as the Website's key pages, by path so a crawl over http or www still finds
  them, and `key_page_keywords` the tracked keywords each is for (ADR 0038). A page suggested and turned down is kept
  as `declined`, so it isn't suggested again.
- Plan limits count rows here: `limit.seo_locations`, `limit.seo_keywords` (active keywords per Location),
  `limit.seo_questions`.

## 3. Checks and the calls behind them

```mermaid
erDiagram
    locations ||--o{ checks : ""
    checks ||--o{ provider_tasks : ""

    checks {
        uuid id PK
        text organization_id FK
        uuid location_id FK
        text kind "maps | organic | ai | audit | backlinks"
        text status "running | filing | done | failed"
        text queue "standard | priority"
        int calls
        text error
        uuid run_id FK "automation.runs, Q4"
        int calls
        bigint cost_micros
        timestamptz queued_at
        timestamptz finished_at
    }
    provider_tasks {
        uuid id PK
        uuid check_id FK
        text external_task_id UK "DataForSEO task id"
        text endpoint
        jsonb target "keyword or question id, grid spot, engine"
        text status "posted | received | failed"
        bigint cost_micros
        jsonb raw "kept 30 days, to re-read after a parser fix"
        timestamptz posted_at
        timestamptz received_at
    }
```

- One `checks` row per Location per kind per cycle. "Checked Monday" on the overview is the latest finished check.
- `provider_tasks` exists because DataForSEO's standard queue is asynchronous (Q6): we post tasks, DataForSEO
  calls back (postback) or we poll, and this table matches each result to its keyword, spot or question. A check is
  done when all its tasks are received; then the summaries below are written in one transaction.

## 4. Results

### Maps check

```mermaid
erDiagram
    map_scans ||--|{ map_points : "one per spot"
    map_scans ||--|{ map_standings : "one per business"
    places ||--o{ map_standings : ""

    map_scans {
        uuid id PK
        text organization_id FK
        uuid location_id FK
        uuid check_id FK
        uuid keyword_id FK
        timestamptz checked_at
        smallint grid_size
        int radius_m
        float center_lat
        float center_lng
        smallint your_top3_spots
        numeric your_avg_position "21 where not found"
        smallint your_door_position
    }
    map_points {
        uuid scan_id PK,FK
        smallint idx PK "row * size + col"
        float lat
        float lng
        smallint your_rank "null: not in the top 20"
        uuid_array ranking "place ids, in order, top 20"
    }
    map_standings {
        uuid scan_id PK,FK
        uuid place_id PK,FK
        smallint top3_spots
        numeric avg_position
        smallint door_position
        text best_side "north | south | east | west"
        text worst_side
    }
```

- `map_points.ranking` keeps the whole order at a spot in one row: 49 rows per scan rather than about 980. Anyone's
  map (yours or a competitor's) is rebuilt from it, and tapping a spot shows its top 3.
- `map_standings` is the summary the pages read: who holds how many spots, who leads, **Compare profiles**, and the
  90-day chart (one row per business per weekly scan). Your own Location's place has a row too.

### Keywords check (Google search)

```mermaid
erDiagram
    serp_results ||--|{ serp_items : "first page"
    places |o--o{ serp_items : ""

    serp_results {
        uuid id PK
        text organization_id FK
        uuid location_id FK
        uuid check_id FK
        uuid keyword_id FK
        timestamptz checked_at
        smallint your_position "null: not in the depth read"
        text your_url
        bool has_map_pack
        bool has_ai_overview
        bool ai_overview_cites_you
        text_array people_also_ask "ideas for AI questions"
    }
    serp_items {
        uuid result_id PK,FK
        smallint position PK
        text domain
        text url
        text title
        text item_type "organic | directory"
        uuid place_id FK "when the domain is a known business"
    }
```

### AI answers check

```mermaid
erDiagram
    ai_answers ||--o{ ai_mentions : "names"
    ai_answers ||--o{ ai_citations : "cites"
    places |o--o{ ai_mentions : ""

    ai_answers {
        uuid id PK
        text organization_id FK
        uuid location_id FK
        uuid check_id FK
        uuid question_id FK
        text engine "chatgpt | google_ai | perplexity, Q8"
        timestamptz checked_at
        bool named_you
        smallint your_position "place in its list"
        text excerpt "the opening, as a person reads it"
    }
    ai_mentions {
        uuid answer_id PK,FK
        smallint position PK
        text name "as the answer wrote it"
        uuid place_id FK "null when not matched"
    }
    ai_citations {
        uuid answer_id PK,FK
        smallint position PK
        text domain
        text url
    }
```

- Answers name businesses as free text; `place_id` is filled when the name matches a place nearby. Unmatched
  names still count in **Competitors** under the AI answers channel.
- `ai_citations` feeds the "Get listed on Healthgrades" kind of to-do (Q12).

### Site audit

```mermaid
erDiagram
    checks ||--o| site_audits : "an audit check is the audit"
    site_audits ||--o{ audit_pages : "crawled"
    site_audits ||--o{ audit_issues : "found"
    site_audits ||--o{ audit_links : "links between pages"

    site_audits {
        uuid check_id PK,FK
        text organization_id FK
        uuid location_id FK
        text domain
        timestamptz checked_at
        int pages_crawled
        smallint health "0 to 100"
        text home_url
        text_array schema_types "on the home page"
        text_array phones "on the home page"
        text_array blocked_bots "AI crawlers robots.txt shuts out"
        bool llms_txt
    }
    audit_pages {
        uuid check_id PK,FK
        text url PK
        smallint status_code
        smallint depth "clicks from home"
        text title
        text h1 "main heading"
        int word_count
        int load_ms
        text_array issues "codes, audit/issues.ts"
    }
    audit_issues {
        uuid check_id PK,FK
        text code PK
        int count "pages, or items for a site-wide issue"
        text_array items "the services, crawlers or phones it's about"
    }
    audit_links {
        uuid check_id PK,FK
        text from_url PK
        text to_url PK
        text anchor "the link's words, first found"
    }
```

- The crawl's facts are kept per page; what counts as an issue is decided when it's filed (`audit/issues.ts`), so the
  rules can change without a new crawl. A site-wide issue is listed on the home page's row.
- `audit_issues` is the summary the Site audit page reads, and what the `site` to-do rule compares between audits.
- `audit_links` holds the links between the site's own pages (5,000 at most per crawl): how many pages link to each
  key page, and what the `link` rule checks before suggesting a link that's already there. A page's `title`, `h1` and
  address say what it's about (`key-pages/logic.ts`).

### Backlinks

```mermaid
erDiagram
    locations ||--o{ backlink_rivals : "competitors picked"
    checks ||--o{ backlink_reads : "one row per business read"
    backlink_reads ||--o{ backlink_sites : "websites linking to it (full reads)"
    backlink_reads ||--o{ backlink_links : "its links, page to page (full reads)"
    checks ||--o{ backlink_broken : "your gone pages linked to"

    backlink_rivals {
        uuid location_id PK,FK
        text domain PK
        text organization_id FK
        text name
        timestamptz added_at
    }
    backlink_reads {
        uuid check_id PK,FK
        text target PK "the business's domain"
        text organization_id FK
        uuid location_id FK
        bool you
        bool full "its lists were read"
        timestamptz checked_at
        smallint rank "authority, 0 to 100"
        int referring_domains "websites linking to it"
        int backlinks "yours only"
        int broken_backlinks "yours only"
    }
    backlink_sites {
        uuid check_id PK,FK
        text target PK,FK
        text domain PK
        smallint rank
        int backlinks
        timestamptz first_seen
        smallint spam_score "0 to 100"
    }
    backlink_links {
        uuid check_id PK,FK
        text target PK,FK
        text from_url PK
        text to_url PK
        text domain "the linking website"
        text title "the linking page's"
        text anchor
        bool dofollow
        smallint rank "the linking page's authority"
        timestamptz first_seen
    }
    backlink_broken {
        uuid check_id PK,FK
        text url PK
        smallint status_code
        jsonb from "a few links to it: url, domain, anchor"
        int sites "websites linking to it"
    }
```

- Credits go on what someone chose (ADR 0053). A check of yours writes your row in full and a counted row (totals
  only) for each picked competitor; Read links writes one competitor's row in full. The page takes each business's
  latest counted row and latest full row, so a competitor read months ago still lists while its totals stay fresh.
- `backlink_sites` and `backlink_links` hold up to 1,000 websites and 1,000 links (three a website) per business read
  in full. Which websites link to competitors and not to you is worked out from them, not stored.
- Removing a competitor deletes its `backlink_rivals` row only: its reads stay, unseen, and come back if it's picked
  again.

### Competitors check

No table of its own. It reads `map_standings`, `serp_items` and `ai_mentions` for the Location's latest checks,
minus `competitor_overrides` hidden, plus those added, and the newest `place_snapshots` for profile facts.

## 5. To-dos

```mermaid
erDiagram
    locations ||--o{ todos : ""
    checks |o--o{ todos : "written after"
    automation_tasks |o--o| todos : "Apply / Undo"

    todos {
        uuid id PK
        text organization_id FK
        uuid location_id FK
        text kind "track_keyword | track_question | profile_change | post | listing | site_fix | add_link | review_replies | get_link | redirect"
        text helps "maps | keywords | ai: the check it moves most"
        text title
        text why
        jsonb evidence "list of sentences"
        jsonb payload "typed per kind"
        text fingerprint "unique per Location"
        float score
        text status "open | applied | dismissed | expired"
        uuid check_id FK
        uuid task_id FK "automation.tasks, Q4"
        text decided_by
        timestamptz decided_at
        timestamptz created_at
    }
```

- `payload` is a union checked by a zod schema per `kind`: a term to track; a profile field before and after; a
  post's text; a directory to get listed on; a site audit issue with its count, sample pages, every check it holds
  back (`helps`), the steps and what to paste; links to add: a key page's URL, the words to link with and the pages to link from; reviews to reply to: how many of the newest have none, how many are 1 or 2 stars and how long the oldest has waited; a link to get: the website,
  whether it's a directory, the competitors it links to and the checks it moves (`helps`); a redirect: the gone
  page, the websites linking to it and where it should go.
- `fingerprint` (kind plus its subject, such as `track_keyword:emergency dentist austin`) stops a dismissed or
  applied to-do coming back each week. A site fix's is `site_fix:<code>:<audit check id>`, the audit where the
  issue's current run began, so an issue that's fixed and then comes back is a new to-do. A link to add's is
  `add_link:<key page's path>:<words to link with>`. The reviews to-do's is `review_replies:<id of the newest unanswered review>`, kept while it's open and so
  refreshed with the latest counts. A link to get's is `get_link:<website>`, a redirect's `redirect:<path>`.
- Apply and Undo go through an automation Task executor, which keeps the revert data, writes Activity and lets
  Auto-apply act (Q4). `listing` and profile gaps (a `profile_change` with an empty before) come from the
  improvements (Q12); question ideas from "People also ask" are `track_question` to-dos.

## 6. With Google Business Profile connected (Q12)

```mermaid
erDiagram
    locations ||--o{ profile_metrics : "daily"
    locations ||--o{ profile_search_terms : "monthly"
    locations ||--o| profile_links : "linked profile"
    profile_links ||--o{ review_drafts : "one per review"
    profile_links ||--o{ reviews : "kept from Google"

    profile_links {
        uuid location_id PK,FK
        text organization_id FK
        uuid connection_id "integrations.connections"
        text name "accounts/1/locations/2"
        timestamptz linked_at
        timestamptz reviews_synced_at
        timestamptz reviews_full_at
        float average
        int total
    }

    profile_metrics {
        uuid location_id PK,FK
        date day PK
        text organization_id FK
        int calls
        int website_clicks
        int direction_requests
        int messages
        int bookings
        int impressions_maps
        int impressions_search
        int impressions_maps_mobile
        int impressions_search_mobile
    }
    profile_search_terms {
        uuid location_id PK,FK
        date month PK
        text term PK
        text organization_id FK
        int impressions
    }
    reviews {
        uuid location_id PK,FK
        text review_id PK
        text organization_id FK
        text name
        text reviewer
        bool anonymous
        smallint stars
        text comment
        timestamptz created_at
        timestamptz updated_at
        text reply_comment
        timestamptz reply_updated_at
        bool reply_auto
        timestamptz seen_at
    }
    review_drafts {
        uuid location_id PK,FK
        text review_id PK
        text organization_id FK
        text body
        text by
        timestamptz created_at
    }
```

From the Business Profile APIs, only for a connected Location. `profile_metrics` is the dashboard's Google
Business Profile charts (are rankings turning into calls?), a row a day; the daily sync reads the last 35 days, and
the last 370 while a Location holds less than ten months of them, so the charts start with history;
`profile_search_terms` are real searches that showed the profile and seed keyword suggestions, a month at a time
(asked for until last month's are held); both stay on the Location as its history when the profile is unlinked.
`profile_links` is the link itself, with when the reviews were last read and Google's own average and total. `reviews`
keeps the profile's Google reviews, so the Reviews page pages and filters in the database (`reviews/sync.ts` brings
them up to date); they cascade from the link, so unlinking the profile or linking another forgets them. `review_drafts` keeps a drafted reply (`by` is `model` or `template`) until it is posted or
discarded, one per review.

## Volume and growth

One Location with 20 keywords, a 7 × 7 grid, 5 questions on 3 engines, checked weekly, writes about 8,000 rows a
month (4,200 `map_points`, 2,000 `map_standings`, 860 `serp_items`, 65 `ai_answers` and their children). A thousand
Locations is about 8 million rows a month.

- Every results table is indexed on `(location_id, checked_at)` or reached through its parent's primary key.
- Summaries (`map_scans`, `map_standings`, `serp_results`, `ai_answers`) are kept indefinitely; spot-level rows
  (`map_points`) and `provider_tasks.raw` can be pruned on a schedule (13 months and 30 days).
- If tables grow past what indexes handle, the results tables split by month on `checked_at` (children would then
  carry `checked_at` too). No query changes.
