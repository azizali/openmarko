# 0052. The Dashboard ends with what competitors have that you don't

- Status: Accepted
- Date: 2026-12-04
- Affects: seo, web

## Context

The Dashboard ended with "Needs your attention", the To-do list's first three as one-line rows, beside "Done this
week". With To-do in the sidebar, counted, and grouped by play (ADR 0051), the three rows repeated it. What the
Dashboard didn't say is why the business is behind: the Competitors page compares each competitor's Google profile
with yours, one competitor at a time.

## Decision

1. **The section is "What competitors have that you don't".** A row per thing compared (reviews, new reviews a
   month, rating, categories, a website, a claimed profile) that a competitor on the short list beats you on, naming
   the one most often ahead of you that does and how many more of the short list do, theirs beside yours as bars.
   Things nobody beats you on are left out. `GET …/results/competitors/gaps` (`gapsAcross` in `results/gaps.ts`)
   reads what the Competitors page already gathers; it calls no provider.
2. **Each row opens its to-do** on the To-do list when a play made one: the categories to add, or for a rating, the
   reviews waiting for a reply. Without one it says what to do (a website gap links to Search settings). More
   reviews have no to-do: asking customers for reviews is a play not built yet (plays.md).
3. **Two rows come from to-dos the plays took from competitors**: the services the leader's customers mention
   (service-list) and the directories AI answers cite (get-listed), each opening its to-do, or the list of them.
4. "Done this week" stays beside it. "Needs your attention" and its one-line row (`TodoRow`) are gone.
5. The shared gap pieces (what to do, the icon, the bars, the to-do that fixes it) are in `pages/seo/gaps.tsx`, used by
   the Competitors page and the Dashboard.

## Consequences

- Applying a to-do from the Dashboard in one click is gone; the row opens it on the To-do list, where its details are.
- The section is empty, saying why, until the first checks find competitors and the business is matched to its place.
- A category gap shows every category the competitor lists that you don't, emergency ones included; the to-do it opens
  offers only what the categories play would (none about emergencies unless the owner said they take that work).
