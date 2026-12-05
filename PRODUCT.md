# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Confirmed 2026-12-04. All three are served by the same pages:

- **A local business owner** who is not technical, does not know SEO and will not do much work in the app. They check in for a minute or two, often on a phone, and want more phone calls and customers.
- **The same owner at a desk**, reading results or approving drafts.
- **A Partner's team** (an agency) working for several Clients, who want more detail and control.

## Product Purpose

Local SEO done for the business by AI. The app gets a local business more phone calls, direction requests and website visits from Google Maps, Google search and AI answers. It does the research and the work in the background and shows the owner what it did and what came of it. Success is an owner who sees calls go up and can say what the app did to cause it, without learning SEO.

## Positioning

The work is done, not listed. The app starts from a few facts about the business (name, address and phone, services, service areas, keywords, competitors) and runs about twenty playbooks on a schedule. A playbook is a recipe of steps stored as data (JSON): research this, check whether that exists, and if not write it, ask the owner, publish it, then measure. What a playbook finds decides what is scheduled next.

## Operating Context

- Setup takes the business's website or Google name and fills in the rest for the owner to correct.
- The owner connects the Google Business Profile and their existing website (WordPress, Wix, Squarespace and similar). Publish posts a drafted page or article to that website. Where a site can't be connected, the page is handed over to paste.
- At setup the owner sees a switch per kind of work: done on its own, or waits for a click. The defaults are the safe ones (tracking, Google posts, replies to 4 and 5 star reviews and small fixes on their own; new pages, articles and profile changes wait). The same switches are in settings.
- Results are shown as graphs of calls, clicks and rankings with the days work went out marked, and as a report.

## Capabilities and Constraints

- Built today (`modules/seo`): rank checks on Google Maps, Google search and AI answers, the site audit, the Google Business Profile editor, reviews and replies, eleven plays that write to-dos, Auto-apply per action.
- Not built: publishing to the owner's website, drafting service pages and articles, playbooks as JSON recipes with steps and branches, a run log per playbook. The mock in `apps/mock` proposes these.
- A done piece of work says only what can be confirmed; the app never claims a change caused a result (ADR 0050).
- End-user text never names the app or the assistant: a Partner may whitelabel it.

## Brand Commitments

The look of the product app is kept (`apps/web/DESIGN.md`, "The Drafting Table"): black ink on faint graph paper, a serif for page titles and headline figures, one accent color a Partner can replace. Voice: plain words, short sentences, say what something does.

## Evidence on Hand

No customer data, testimonials or benchmarks. Everything in `apps/mock` is made up and must not be presented as real results.

## Product Principles

1. Lead with what the owner got (calls, customers), then what was done to get it.
2. The app does the work. The owner's job is a yes or a no.
3. Show the work: every change traces back to what was found and which playbook acted on it.
4. No SEO words without a plain reason beside them.
5. Never claim more than can be confirmed.
