# 0046. Emergency work is the owner's to say

- Status: Accepted
- Date: 2026-12-03
- Affects: seo, web

## Context

The emergency play (plays.md, "Show up for emergency searches") tracks emergency and same-day searches and offers
emergency services to put on the Google Business Profile. Nothing in the app records whether a business takes that work:
the rule only saw that people searched for it and that the profile's text didn't mention it. A business that doesn't
take emergencies was still told to track "emergency dentist" and to say it on its profile, and the competitor and
search-term rules could suggest emergency searches, services and categories the same way.

## Decision

1. **The owner says it, once, and can change it.** A Location keeps `takes_emergencies` (yes, no, or null until
   answered). Setup asks "Do you take emergency or same-day work?" on the review screen, with no default, and **Looks
   right** waits for an answer. Settings → Business shows it and changes it. Nothing is guessed from the profile.
2. **Only a yes switches it on.** The emergency play runs only on a yes. No and unanswered are the same to every
   suggestion.
3. **No and unanswered leave emergency out everywhere.** An emergency-worded search, service or category is dropped
   from the keyword rule (search terms and a competitor's rankings), the description and services rules, the
   competitor-services rule, the categories rule, and Setup's keyword ideas. A yes adds an emergency search to Setup's
   seeds and a line to a drafted description ("We take emergency and same-day appointments.").
4. **A no clears what was suggested.** Saying no expires the open emergency to-dos at once, so the list never keeps
   work the owner said isn't theirs. Saying yes deletes those expired to-dos (their fingerprints would otherwise block the same suggestions for
   good) and writes the emergency play's to-dos at once (`refreshEmergency`). Only that rule runs, over what the checks
   already stored and the profile as Google has it now, so it asks no paid search and no model; the other rules wait for
   the next check.
5. **The Plays page says which state it's in.** Unanswered: "Needs to know whether you take emergency work", with a
   button to Settings. No: the play is Off and says why. The words that count as emergency are in one place
   (`lib/emergency.ts`).

## Consequences

- Existing Locations start unanswered, so the emergency play is quiet for them until someone answers in Settings.
  Emergency-worded services they entered by hand stop being offered to the profile until then.
- A business whose profile already says it takes emergencies still needs the answer: the profile's text is not read as
  the owner's word.
- A search that was tracked before the answer stays tracked; only suggestions change.
