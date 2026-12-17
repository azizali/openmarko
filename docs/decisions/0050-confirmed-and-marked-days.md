# 0050. A done to-do says only what is confirmed; the charts mark the days changes went out

- Status: Accepted
- Date: 2026-12-04
- Affects: seo, web
- Supersedes: [0042](0042-proof-beside-a-done-to-do.md)

## Context

ADR 0042 gave every done to-do a proof in up to three parts: what was confirmed, a number the to-do names itself (a
keyword's position, a first reading), and the check it should move "since then", with how many other changes share
it. The numbers were honest but hard to read: "Area in Google Maps' top 3: 18% → 22% since then, with 2 other
changes (early: Google takes a few weeks)" asks the owner to weigh caveats beside every line, and to-dos done the same
week showed the same shared number again and again. It also took a 350-line module and a read of every check's
results for each Done list.

The owner's question is "is the work paying off?", and that is asked of calls and clicks over months, not of one
to-do.

## Decision

1. **A done to-do shows only what is confirmed** (`modules/seo/src/todos/confirmed.ts`): a site fix by what the latest
   audit since found of its issue; a link by whether the latest crawl since sees it; a profile change or post is live
   because the app made it; a tracked keyword or question by whether it has been read since; a listing or review
   replies marked done by hand say nothing can check them. No numbers, no "since then".
2. **The Dashboard's charts mark the days changes went out.** Every chart under "From your Google profile" draws a
   faint dashed line on each day (or week) a to-do was applied, in the Location's time zone; pointing at it names
   the changes. The overview's profile results carry them (`changes`: day and titles).
3. **Still never "because".** The marks sit beside the numbers; the app doesn't say one moved the other.

## Consequences

- The API's to-do field is `confirmed` (state and text), not `proof`. The web's `confirmed.tsx` shows it in one line.
- Confirming reads only audits since the oldest done to-do and when each keyword and question was last read.
- The rankings (map share, first-page keywords, AI answers) have no marks: their figures on the Dashboard are a
  number and a 30-day change, not a line over time. Marks go there if they become charts.
- A profile change is still trusted as live because Google accepted it; nothing re-reads the profile later.
