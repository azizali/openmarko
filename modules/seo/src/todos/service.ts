// Acting on to-dos. Applying one proposes an automation Task and applies it at once (ADR 0005): the Task's
// executor (executors.ts) makes the change and keeps what Undo needs, and Activity records who did it. Undo reverts
// the Task and puts the to-do back in the list. A post's text can be edited before it's applied. The assistant
// only proposes the Task (ADR 0036); applying it from anywhere marks the to-do applied.

import { and, count, desc, eq, gte, sql } from "drizzle-orm";
import { conflict, invalid, notFound, type AppContext } from "@app/kernel";
import { applyTask, proposeTask, revertTask, type TaskActor } from "@app/automation";
import { FEATURE } from "../access";
import { getLocation } from "../locations/service";
import { todos } from "../schema";
import { latestAudits } from "../audit/results";
import { hasBacklinksRead } from "../backlinks/read";
import { lastCheckedAt, latestScans } from "../results/latest";
import { playOf, plays } from "../plays";
import { addedBy, kindInfo, payloadSchemas, toChoose, type Helps, type Source, type TodoKind } from "./kinds";
import { limits } from "../profile/details";
import { confirmedOf, historyFor, type Confirmed } from "./confirmed";

export type TodoView = {
  id: string;
  kind: TodoKind;
  /** The check it should move most. */
  helps: string;
  /** Every check it should move: one, or for a site fix each one the issue holds back. */
  helpsAll: Helps[];
  source: Source;
  /** Done by hand: applying it marks it done. */
  byHand: boolean;
  title: string;
  why: string;
  evidence: string[];
  payload: Record<string, unknown>;
  status: string;
  needsProfile: boolean;
  createdAt: Date;
  decidedAt: Date | null;
  /** The play that made it (plays.ts): what the To-do list groups by. */
  play: string | null;
  /** For a done to-do: whether the change landed, as far as the app can see (confirmed.ts). Null while open. */
  confirmed: Confirmed | null;
};

const view = (s: typeof todos.$inferSelect): TodoView => ({
  id: s.id,
  kind: s.kind as TodoKind,
  helps: s.helps,
  helpsAll: helpsOf(s),
  source: kindInfo[s.kind as TodoKind].source,
  byHand: kindInfo[s.kind as TodoKind].byHand,
  title: s.title,
  why: s.why,
  evidence: s.evidence,
  payload: s.payload,
  status: s.status,
  needsProfile: kindInfo[s.kind as TodoKind].needsProfile,
  createdAt: s.createdAt,
  decidedAt: s.decidedAt,
  play: playOf(s.kind, s.payload),
  confirmed: null,
});

/** Every check a to-do should move: a site fix and a link to get carry their own list. */
function helpsOf(s: { kind: string; helps: string; payload: Record<string, unknown> }): Helps[] {
  const own = (s.payload as { helps?: unknown }).helps;
  return (s.kind === "site_fix" || s.kind === "get_link") && Array.isArray(own) && own.length ? (own as Helps[]) : [s.helps as Helps];
}

/** Done to-dos with what can be confirmed of each, from one read of the Location's results. */
async function withConfirmed(ctx: AppContext, locationId: string, done: (typeof todos.$inferSelect)[]): Promise<TodoView[]> {
  const decided = done.filter((d) => d.decidedAt);
  if (!decided.length) return done.map(view);
  const oldest = new Date(Math.min(...decided.map((d) => d.decidedAt!.getTime())));
  const history = await historyFor(ctx.db, locationId, oldest, decided);
  return done.map((d) => {
    const v = view(d);
    return d.decidedAt ? { ...v, confirmed: confirmedOf({ kind: v.kind, payload: v.payload, decidedAt: d.decidedAt }, history) } : v;
  });
}

/** Open to-dos, best first, and those applied in the last 30 days (the Done list, with Undo and what can be confirmed of each). */
export async function listTodos(ctx: AppContext, orgId: string, locationId: string) {
  await getLocation(ctx, orgId, locationId);
  const open = await ctx.db
    .select()
    .from(todos)
    .where(and(eq(todos.locationId, locationId), eq(todos.status, "open")))
    .orderBy(desc(todos.score), desc(todos.createdAt));
  const done = await ctx.db
    .select()
    .from(todos)
    .where(and(eq(todos.locationId, locationId), eq(todos.status, "applied"), gte(todos.decidedAt, sql`now() - interval '30 days'`)))
    .orderBy(desc(todos.decidedAt));
  return { open: open.map(view), done: await withConfirmed(ctx, locationId, done) };
}

type Row = typeof todos.$inferSelect;

async function load(ctx: AppContext, orgId: string, id: string): Promise<Row> {
  const [s] = await ctx.db
    .select()
    .from(todos)
    .where(and(eq(todos.id, id), eq(todos.organizationId, orgId)));
  if (!s) throw notFound("Todo");
  return s;
}

/** The action applying a to-do needs (`track` or `publish`): routes check it before calling apply. */
export async function actionFor(ctx: AppContext, orgId: string, id: string) {
  return kindInfo[(await load(ctx, orgId, id)).kind as TodoKind].action;
}

const shown = (v: unknown) =>
  Array.isArray(v) ? v.map((x) => (typeof x === "object" && x ? (x as { label: string }).label : String(x))).join(", ") : String(v);
const fieldLabel = { categories: "Categories", services: "Services", description: "Description" } as Record<string, string>;

/** Proposes the Task that applies a to-do. An open Task for it already is returned, not made twice. */
async function proposeFor(ctx: AppContext, actor: TaskActor, s: Row, payload: Record<string, unknown>) {
  const info = kindInfo[s.kind as TodoKind];
  if (info.needsProfile) {
    const l = await getLocation(ctx, actor.organizationId, s.locationId);
    if (!l.profile) throw conflict("Connect this location's Google Business Profile to apply this.", { needs: "profile.manage" });
  }
  const change = s.kind === "profile_change" ? (payload as { field: string; before: unknown; after: unknown }) : null;
  return proposeTask(ctx, {
    organizationId: actor.organizationId,
    kind: info.task,
    featureId: FEATURE,
    action: `seo.${info.action}`,
    title: s.title,
    why: s.why,
    targetType: "seo_location",
    targetId: s.locationId,
    sourceType: "seo_suggestion",
    sourceId: s.id,
    preview: change ? { label: fieldLabel[change.field] ?? "Description", before: shown(change.before), after: shown(change.after) } : null,
    payload: { ...payload, locationId: s.locationId, todoId: s.id },
    createdByType: actor.actorType,
    createdBy: actor.userId,
  });
}

/**
 * What a to-do to choose from becomes once the owner has chosen: `after` keeps what was there and only the chosen
 * additions. Refused without a choice, or with a name it didn't offer.
 */
export function chosen(payload: Record<string, unknown>, keep: string[] | undefined): Record<string, unknown> {
  if (!keep?.length) throw invalid("Choose which to add first: only you know what you offer.");
  const offered = new Set(addedBy(payload as { before: unknown; after: unknown }).map((n) => n.toLowerCase()));
  const wanted = new Set(keep.map((k) => k.trim().toLowerCase()));
  for (const k of wanted) if (!offered.has(k)) throw invalid(`“${k}” isn't one this to-do offers.`);
  // Google allows a main category and 9 more.
  const room = 1 + limits.moreCategories - (payload.before as unknown[]).length;
  if (payload.field === "categories" && wanted.size > room)
    throw invalid(
      room > 0
        ? `Google allows ${1 + limits.moreCategories} categories in all, so you can add ${room} more. Untick ${wanted.size - room}.`
        : `Your profile already has the ${1 + limits.moreCategories} categories Google allows.`,
    );
  const name = (x: unknown) => (typeof x === "string" ? x : (x as { label: string }).label).toLowerCase();
  const after = (payload.after as unknown[]).filter((x) => !offered.has(name(x)) || wanted.has(name(x)));
  return payloadSchemas.profile_change.parse({ ...payload, after, kept: undefined }) as Record<string, unknown>;
}

/** Applies a to-do through an automation Task. `text` replaces a post's draft; `keep` is what the owner chose to add. */
export async function applyTodo(ctx: AppContext, actor: TaskActor, id: string, edit?: { text?: string; keep?: string[] }): Promise<void> {
  const s = await load(ctx, actor.organizationId, id);
  if (s.status !== "open") throw conflict(`This todo is ${s.status}.`);
  let payload = s.payload;
  if (edit?.text !== undefined) {
    if (s.kind !== "post") throw invalid("Only a post's text can be edited.");
    payload = payloadSchemas.post.parse({ text: edit.text.trim() });
    await ctx.db.update(todos).set({ payload }).where(eq(todos.id, s.id));
  }
  if (toChoose(s.kind, payload)) {
    // The Task gets only what was ticked; the to-do keeps the whole list, and which were ticked, for Undo.
    const send = chosen(payload, edit?.keep);
    const added = addedBy(send as { before: unknown; after: unknown });
    payload = { ...payload, kept: added };
    await ctx.db.update(todos).set({ payload }).where(eq(todos.id, s.id));
    payload = send;
  } else if (edit?.keep) throw invalid("There is nothing to choose in this to-do.");
  // One the assistant proposed already is that Task, applied now.
  const task = await proposeFor(ctx, actor, s, payload);
  if (!task.applied) await applyTask(ctx, actor, task.id);
  await ctx.db
    .update(todos)
    .set({ status: "applied", taskId: task.id, decidedBy: actor.userId, decidedAt: new Date() })
    .where(eq(todos.id, s.id));
}

/**
 * The assistant's way to apply a to-do (ADR 0036): it proposes the Task, and Auto-apply for its action, or a
 * person, applies it. One done by hand isn't proposed: nobody has done the work yet.
 */
export async function proposeTodo(ctx: AppContext, actor: TaskActor, id: string): Promise<{ id: string; applied: boolean; title: string }> {
  const s = await load(ctx, actor.organizationId, id);
  if (s.status !== "open") throw conflict(`This todo is ${s.status}.`);
  if (kindInfo[s.kind as TodoKind].byHand)
    throw conflict("This one is done by hand, on the website or the other site. Once it's done, mark it done on the To-do list.");
  if (toChoose(s.kind, s.payload))
    throw conflict("Only the owner knows which of these they offer: they tick them on the To-do list, then apply it.");
  return { ...(await proposeFor(ctx, actor, s, s.payload)), title: s.title };
}

/** "Not now": it leaves the list and doesn't come back. */
export async function dismissTodo(ctx: AppContext, orgId: string, by: string | null, id: string): Promise<void> {
  const s = await load(ctx, orgId, id);
  if (s.status !== "open") throw conflict(`This todo is ${s.status}.`);
  await ctx.db.update(todos).set({ status: "dismissed", decidedBy: by, decidedAt: new Date() }).where(eq(todos.id, s.id));
}

/** Undo: reverts the change and puts the to-do back in the list. */
export async function undoTodo(ctx: AppContext, actor: TaskActor, id: string): Promise<void> {
  const s = await load(ctx, actor.organizationId, id);
  if (s.status !== "applied" || !s.taskId) throw conflict("Only an applied to-do can be undone.");
  await revertTask(ctx, actor, s.taskId);
  // A to-do to choose from offers its whole list again.
  const { kept: _kept, ...payload } = s.payload;
  await ctx.db.update(todos).set({ status: "open", taskId: null, decidedBy: null, decidedAt: null, payload }).where(eq(todos.id, s.id));
}

/** How many to-dos are open: the number beside To-do in the sidebar. */
export async function openTotal(ctx: AppContext, locationId: string): Promise<number> {
  const [r] = await ctx.db
    .select({ n: count() })
    .from(todos)
    .where(and(eq(todos.locationId, locationId), eq(todos.status, "open")));
  return r?.n ?? 0;
}

/** Open to-dos per check they'd move (a site fix counts for each), for the overview and the pages' headers. */
export async function openCounts(ctx: AppContext, locationId: string): Promise<Record<string, number>> {
  const rows = await ctx.db
    .select()
    .from(todos)
    .where(and(eq(todos.locationId, locationId), eq(todos.status, "open")));
  const counts: Record<string, number> = {};
  for (const s of rows) for (const h of helpsOf(s)) counts[h] = (counts[h] ?? 0) + 1;
  return counts;
}

/**
 * The plays for a Location: each with how many to-dos it has open and how many it did in the last 30 days, and
 * whether it can look yet (the To-do list groups the to-dos themselves by `play`). `blocked` names what is missing (the linked profile, a map check, a site audit, a backlinks read); `checkedAt`
 * is when the last check finished, so "nothing to do" says when it was last looked at.
 */
export async function playsFor(ctx: AppContext, orgId: string, locationId: string) {
  const l = await getLocation(ctx, orgId, locationId);
  const { open, done } = await listTodos(ctx, orgId, locationId);
  const [scans, audits, read, checkedAt] = await Promise.all([
    latestScans(ctx.db, locationId),
    latestAudits(ctx.db, locationId, 1),
    hasBacklinksRead(ctx.db, locationId),
    lastCheckedAt(ctx.db, locationId),
  ]);
  const have = {
    profile: !!l.profile,
    map_scan: scans.length > 0,
    site_audit: audits.length > 0,
    backlinks: read,
    emergency: l.takesEmergencies !== null,
  };
  const of = (rows: TodoView[], id: string) => rows.filter((r) => r.play === id).length;
  return plays.map((p) => {
    return {
      ...p,
      open: of(open, p.id),
      done: of(done, p.id),
      blocked: p.needs && !have[p.needs] ? p.needs : null,
      // Answered no: the play is switched off, and says so in place of what it looked at.
      off: p.needs === "emergency" && l.takesEmergencies === false,
      ...(p.needs === "emergency" && l.takesEmergencies === false
        ? { idle: "You said you don't take emergency work, so nothing about it is suggested. Change that in Settings." }
        : {}),
      checkedAt,
    };
  });
}
