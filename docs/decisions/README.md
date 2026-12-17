# Decisions

Architecture decision records. One decision per file, numbered in order: `NNNN-short-title.md`. Never renumber; mark a replaced ADR `Superseded by NNNN`.

The first ones (from 0002) were written on 2026-10-31 to record decisions already made in an earlier mock. Up to 0021 they come from the product this boilerplate was carved out of; 0022 is the turn to a boilerplate. ADRs about the old hosted platform (0001, 0016 to 0019, 0021) were deleted once 0022 replaced them, so those numbers are gaps.

| # | Decision | Status |
|---|---|---|
| [0002](0002-capabilities-not-providers.md) | Features depend on Capabilities, never on a Provider | Accepted |
| [0003](0003-roles-compile-to-better-auth.md) | Roles are levels that compile to Better Auth permissions; no per-person exceptions | Accepted |
| [0004](0004-whitelabel-per-partner.md) | Whitelabel is per Partner and belongs to the session | Partly superseded by 0024 |
| [0005](0005-one-task-store.md) | The assistant, To-do and Autopilot share one task model | Accepted |
| [0006](0006-three-separate-checks.md) | Feature switches, permissions and connections are separate checks | Accepted |
| [0007](0007-backend-stack.md) | Backend stack: Bun, Elysia, Drizzle, Neon, Better Auth, pg-boss | Accepted |
| [0008](0008-modules-by-feature.md) | The backend is a modular monolith, one folder per module | Accepted |
| [0009](0009-events-through-an-outbox.md) | Modules announce events through an outbox table | Accepted |
| [0010](0010-envelope-encrypted-credentials.md) | Provider credentials are envelope-encrypted, apart from Connections | Accepted |
| [0011](0011-partner-is-an-organization-row.md) | A Partner is an Organization; access is only member rows | Accepted |
| [0012](0012-billing-module-and-plans-as-data.md) | Billing is our own module; Plans and Entitlements are data | Accepted |
| [0013](0013-stub-or-live-providers.md) | Every provider adapter has a stub, chosen by config | Accepted |
| [0014](0014-llms-are-integrations-with-an-app-default.md) | LLMs are an integration; the app provides a default | Accepted |
| [0015](0015-build-decisions-for-the-backend.md) | Build decisions made while implementing the backend | Accepted |
| [0020](0020-production-deploy-with-kamal-from-ci.md) | Production deploys run Kamal from CI, migrating from the deploy machine | Accepted, amended by 0048 |
| [0022](0022-a-boilerplate-not-a-platform.md) | A boilerplate to fork, not a platform to host | Accepted |
| [0023](0023-a-partner-creates-its-clients.md) | A Partner creates its Clients | Accepted |
| [0024](0024-partners-have-no-hosts-of-their-own.md) | Partners have no hosts of their own | Accepted |
| [0025](0025-one-chat-widget-for-members-and-visitors.md) | One chat widget for members and visitors | Accepted |
| [0026](0026-forms-open-in-a-side-panel.md) | Forms open in a side panel | Accepted |
| [0027](0027-one-settings-page-in-groups.md) | One Settings page in groups | Accepted |
| [0028](0028-the-widget-loads-from-the-api.md) | The chat widget loads from the API, on no server of its own | Accepted |
| [0029](0029-stub-or-live-is-set-on-the-connection.md) | Stub or live is set on the Connection | Accepted |
| [0030](0030-feedback-beside-the-action.md) | Feedback appears beside the action | Accepted |
| [0031](0031-the-chat-button-uses-a-chosen-widget.md) | The chat button in the app uses a widget someone chooses | Accepted |
| [0032](0032-setup-and-deploy-commands.md) | A fork is set up and deployed by two commands | Accepted |
| [0033](0033-seo-module.md) | SEO is an optional module on shared search data, sold by limits | Accepted |
| [0034](0034-list-pages-then-deep-pages.md) | A section is one table; detail is a deep page with breadcrumbs | Accepted |
| [0035](0035-keep-provider-responses-as-files.md) | Keep providers' untrimmed responses as files | Accepted |
| [0036](0036-modules-offer-tools-to-the-assistant.md) | Modules offer tools to the assistant; changes it makes are Tasks | Proposed |
| [0037](0037-rankings-and-actions.md) | SEO is Rankings and Actions; the site audit is a check whose fixes are suggestions | Partly superseded by 0041 |
| [0038](0038-key-pages-from-the-audit-crawl.md) | Key pages, chosen by a member, get the links to add; both come from the site audit's crawl | Accepted |
| [0039](0039-plain-names-for-the-seo-flow.md) | Plain names for the SEO flow: plays, to-dos, auto-apply | Accepted |
| [0040](0040-email-is-the-apps-own.md) | Email is the app's own; Organizations connect only what they can use | Accepted |
| [0041](0041-sidebar-by-job.md) | The sidebar is grouped by what people come to do, one row per page, with what waits counted | Accepted, amended by 0051 |
| [0042](0042-proof-beside-a-done-to-do.md) | A done to-do shows its proof, and never claims it caused a result | Superseded by 0050 |
| [0043](0043-replies-to-reviews-on-their-own.md) | Replies to reviews can go out on their own, but only to happy reviews | Accepted |
| [0044](0044-competitor-additions-are-ticked.md) | What a to-do takes from a competitor is ticked by the owner before it goes to Google | Accepted |
| [0045](0045-reviews-arrive-by-googles-notice.md) | New reviews arrive by Google's notice; profile numbers stay daily, searches monthly | Accepted |

## Template

```markdown
# NNNN. Title

- Status: Proposed | Accepted | Superseded by NNNN
- Date: YYYY-MM-DD
- Affects: <module ids>, web, api, worker, deploy…

## Context
## Decision
## Consequences
```
| [0046](0046-emergency-work-is-the-owners-to-say.md) | Emergency work is the owner's to say: asked at Setup, changeable in Settings, and the play runs only on a yes | Accepted |
| [0047](0047-search-console-is-its-own-connection.md) | Search Console is its own Google Connection, linked per website, read as a 28-day window; the links play ranks by its clicks | Accepted |
| [0048](0048-one-migration-and-profile-links.md) | The migrations start again as one; a Location's Google profile is its own row, and reviews hang off it | Accepted |
| [0049](0049-one-file-per-play.md) | A play is one file: what it says, which To-dos are its own, and what it detects | Accepted |
| [0050](0050-confirmed-and-marked-days.md) | A done to-do says only what is confirmed; the charts mark the days changes went out | Accepted |
| [0051](0051-one-todo-list-by-play.md) | One To-do list, grouped by play; no Plays page | Accepted |
| [0052](0052-dashboard-shows-competitor-gaps.md) | The Dashboard ends with what competitors have that you don't | Accepted |
| [0053](0053-backlinks-a-monthly-check-beside-competitors.md) | Backlinks: yours monthly, competitors picked and read on demand; what to do joins the To-do list | Accepted |
