// What was done for a Location in the last 30 days, counted by kind: the dashboard says it beside the map, so the
// work that moves the rankings is seen with the result. Replies are every reply Google holds from the period (one
// written on Google itself counts too); the rest are to-dos applied, by a member or by Auto-apply.

import { and, count, eq, gte, sql } from "drizzle-orm";
import type { AppContext } from "@app/kernel";
import { reviews, todos } from "../schema";
import type { TodoKind } from "../todos/kinds";

/** The days the counts cover: the same month the dashboard's changes are measured over. */
export const WORK_DAYS = 30;
const since = sql`now() - interval '${sql.raw(String(WORK_DAYS))} days'`;

export type WorkDone = { replies: number; posts: number; profile: number; website: number };

export async function workDone(ctx: AppContext, locationId: string): Promise<WorkDone> {
  const [applied, [replied]] = await Promise.all([
    ctx.db
      .select({ kind: todos.kind, n: count() })
      .from(todos)
      .where(and(eq(todos.locationId, locationId), eq(todos.status, "applied"), gte(todos.decidedAt, since)))
      .groupBy(todos.kind),
    ctx.db
      .select({ n: count() })
      .from(reviews)
      .where(and(eq(reviews.locationId, locationId), gte(reviews.replyUpdatedAt, since))),
  ]);
  const of = (...kinds: TodoKind[]) => applied.filter((a) => kinds.includes(a.kind as TodoKind)).reduce((n, a) => n + a.n, 0);
  return {
    replies: replied?.n ?? 0,
    posts: of("post"),
    profile: of("profile_change"),
    // Fixes and links are made by hand on the website, then marked done.
    website: of("site_fix", "add_link"),
  };
}
