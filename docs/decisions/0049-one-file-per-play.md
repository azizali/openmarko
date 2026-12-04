# 0049. A play is one file: what it says, which To-dos are its own, and what it detects

- Status: Accepted
- Date: 2026-12-04
- Affects: seo

## Context

A play was described in `plays.ts` and made in `todos/generate.ts`, a 985-line file of rules joined by name (`rule:
"categoriesRule"`, checked by a test that read the source). Which play made a To-do was a separate `playOf` switch
over kinds and fields. Adding or changing a play meant editing three places, and reading one meant finding it in all
three.

## Decision

1. Each play is `modules/seo/src/plays/<id>.ts`, exporting `play` with `meta` (what the docs and the app read),
   `owns(kind, payload)` (which To-dos are its own) and `detect(ctx, context)` (the drafts it suggests now).
2. `plays/index.ts` lists them in the order they run; `playOf` asks each play's `owns`. `plays/context.ts` gathers
   what they all read, once per run. `plays/run.ts` runs them and stores the drafts (fingerprints, refreshing open
   ones, Auto-apply) and holds the partial runs (emergency, links, reviews, one competitor's additions).
3. Applying stays with the To-do's kind (`todos/kinds.ts`, the Task executors), since several plays share a kind.
4. To-dos still don't store their play: `owns` reads it from kind and payload, so a play can change hands without a
   migration. A test checks that each kind of To-do belongs to exactly one play.

## Consequences

- Adding a play is one file and one line in `index.ts`, plus a payload and executor only for a new kind.
- Order matters where two plays can suggest the same fingerprint: the emergency play runs before "track searches", so
  an emergency search keeps the emergency play's reason.
