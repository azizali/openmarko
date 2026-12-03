# 0043. Replies to reviews can go out on their own, but only to happy reviews

- Status: Accepted (when it runs: amended by [0045](0045-reviews-arrive-by-googles-notice.md))
- Date: 2026-12-02
- Affects: seo, web, automation

## Context

Every reply to a Google review needed a person to press Post. A business that gets reviews every day falls behind,
and "reply to every review" is one of the few plays whose whole value is in being done every time. The risk is the
other way: a reply is public, under the business's name, and a model's answer to an angry customer, sent unread, is
the kind of mistake that is screenshotted.

## Decision

1. **One more Auto-apply action, `seo.reply`**, with the three levels every action has. Off: nothing. Ask me first
   (the default, as for any action never set): the daily sync drafts a reply to each new review and keeps it under
   Drafts ready. Auto-apply: it also posts some of them.
2. **Only happy reviews are answered unread.** A reply goes out alone only when all of these hold: the review has 4
   or 5 stars (`AUTO_STARS`), a model wrote the reply (plain wording answering every review the same way never goes
   out alone), and the reply points nowhere else (no link or email address). Anything else is a draft for a person.
   The star rule is not a setting: nobody should be able to switch on unread replies to 1 star reviews.
3. **New reviews only, a few at a time.** Reviews of the last 30 days with no reply and no draft, at most 10 a run
   per Location, newest first. Switching it on never answers a year of old reviews at once; the Reviews page's
   Draft replies is there for a backlog. A review that already has a draft is left: a draft is someone's to read.
4. **It runs with the daily profile sync** (`seo.profile-sync`, after every review is read again), not when a page is
   opened, so nothing goes out because someone looked.
5. **It is not a Task.** Replies by people already go straight to Google and to Activity; a Task per reply would fill
   Automation's Changes. An automatic reply is marked on the review (`reviews.reply_auto`), shown as "posted
   automatically", logged once per run in Activity as the system's, and changed or removed on the Reviews page like
   any reply. A person changing it makes it theirs.
6. **`seo.reply` is an Auto-apply key, not a permission.** People still need `seo.publish` to reply by hand.

## Consequences

- With no model set up, Auto-apply for replies only ever drafts.
- Drafting once a day uses the AI allowance for an Organization that never chose anything (Ask me first is the
  default): at most 10 drafts a Location a day, and none once the allowance is used up (plain wording stands in).
- A reply can take until the next daily sync (07:00 UTC). Answering within minutes would need Google's review notifications.
- The Reviews page no longer says "nothing is posted until you press Post" while Auto-apply is on.
