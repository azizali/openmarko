# 0051. One To-do list, grouped by play; no Plays page

- Status: Accepted
- Date: 2026-12-04
- Affects: seo, web
- Amends: [0041](0041-sidebar-by-job.md) (tabs under To-do), [0046](0046-emergency-work-is-the-owners-to-say.md) (where the emergency play's state shows)

## Context

The same to-dos were shown three ways: the To-do list most useful first, the To-do list "By play", and the Plays tab,
which also held each play's open and done to-dos, its state (All clear, Needs setup, Off) and who makes its changes.
Owners had to learn which view answered what, and the code kept two lists of cards in step, and a sidebar entry that
stood for two pages.

## Decision

1. **The To-do list is grouped by play.** Each play with open to-dos is a heading, the play with the most useful to-do
   first, saying who makes its changes (on its own, one click, you tick, you on your website) and what it does; its
   to-dos follow. The ranked view and its toggle (`?view=plays`) are gone.
2. **The plays with nothing to do follow, in one card**, a line each: what it looked at and when (All clear), that
   it's off, or what it needs with the button to get it (Needs setup). While a source filter (`?from=`) narrows the
   list, that card is left out, so the other plays don't read as having nothing.
3. **No Plays page** (`/seo/plays`), no tabs under To-do, and no sidebar entry standing for more than one page.
4. `GET .../locations/:id/plays` returns each play's state and counts only; the to-dos come from the To-do list, each
   carrying its `play`.

## Consequences

- What was done in the last 30 days is one Done list beside the To-do list, not one per play.
- An old link to `/seo/plays` lands on the Dashboard, as any unknown Search page does; nothing redirects it to the
  To-do list (no compatibility shims before launch).
- The emergency play's state (unanswered: Needs setup; no: Off) shows in the quiet card instead of on the Plays page.
