# 0042. A done to-do shows its proof, and never claims it caused a result

- Status: Superseded by [0050](0050-confirmed-and-marked-days.md)
- Date: 2026-12-02
- Affects: seo, web

## Context

A done to-do showed its title and a date. Nothing said whether the change took, or whether anything moved, so the
app read as a checklist and the value of the work was left to the customer to guess.

The obvious fix, "you added 3 categories and went from #7 to #4", can't be said honestly. A ranking is one number
for many causes: several to-dos are applied in the same weeks, competitors change, Google changes, and Google takes
weeks to take a change in. Calls and clicks are one number for the whole Location and move with the season.

## Decision

1. **Every done to-do carries a proof** (`modules/seo/src/todos/proof.ts`), in up to three parts, each worded for how
   sure it is:
   - **Confirmed**: what can be known. A site fix by what the next audit found of its issue (gone, fewer, still
     there); a link by whether the next crawl saw it on the pages named; a profile change or post is live because
     the app made it; a listing or review replies marked done by hand say nothing can check them.
   - **Its own number**, only where the to-do names its target: the Google position of the keyword a link is for; a
     newly tracked keyword's or question's first reading.
   - **Since then**: the check it should move (the area in Google Maps' top 3, keywords on the first page, AI
     answers that name you), from the last reading before it was done to the newest after.
2. **Never "because".** A shared number says "since then" and counts the other changes made between the two
   readings that should move the same check ("with 2 other changes"). They share the result; credit is never split.
3. **Like is compared with like.** Only keywords and questions read on both sides count, so tracking a new keyword
   never shows as a gain. With nothing read before, nothing is compared.
4. **Too soon is said.** With no reading since, it shows the number before and waits for the next check; a reading
   within 7 days is marked early. A drop or no change is shown as plainly as a gain.
5. **Calls, clicks and directions stay on the dashboard**, beside the month's work, and are never put beside one
   to-do.
6. **Worked out when read, not stored.** It comes from the results already kept (`todos/proof-history.ts`, one read
   per Done list), so there is no new table and an Undo or a later check needs nothing kept in step.

## Consequences

- The proof shows wherever done to-dos do: the To-do list's Done list, a play's, a key page's, and in one line on
  the dashboard's Done this week (`apps/web/src/pages/seo/proof.tsx`).
- It covers the 30 days the Done list covers. A longer record ("what three months of work did") would need the
  Done list to reach further back, or a stored snapshot; not done here.
- A new to-do kind adds its case to `proofOf`; the compiler refuses a kind without one.
- A profile change is trusted as live because Google accepted it; nothing re-reads the profile later to see it is
  still there.
