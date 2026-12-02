# 0039. Plain names for the SEO flow: plays, to-dos, auto-apply

- Status: Accepted
- Date: 2026-12-01
- Affects: seo, automation, web, site

## Context

One flow had five names: a rule found a **suggestion**, which people saw as an **action** in the **Action plan**, and
applying it made a **Task**, which **Autopilot** could apply. Two of them clashed with Role Actions (permissions), and
Autopilot's three levels read as a mode of the whole app rather than a choice per kind of change.

## Decision

| Was | Now | Where |
|---|---|---|
| Suggestion, "an action" | **To-do** | UI, code (`Todo`, `todos/`), docs |
| Action plan | **To-do list** | UI, docs |
| Actions (sidebar group) | **Improve** | UI |
| Autopilot, Draft for me | **Auto-apply**: On, Ask me first, Off | UI, code (`autoApply`), docs |
| Task | **Changes** on the Automation page | UI only; `Task` stays in code |
| (new) | **Play**: a rule that makes to-dos (see `docs/features/seo/plays.md`) | UI, code, docs |

An Action is only a Role's permission now.

## What was not renamed

Names that are stored, or that a migration would be needed for, keep their first name: the table and indexes
`suggestions`, the setting key and Role resource `autopilot`, the column `tasks.autopilot`, the keyword source value
`suggestion`, the Task `sourceType` `seo_suggestion` and the Activity event field `autopilot`. The glossary says so.
`bun run db:generate` reports no schema change.

The older ADRs and `apps/mock` keep the old words: they record what was decided then.
