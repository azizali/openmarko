// Runs the plays for a Location and stores what they suggest, as To-dos. Each to-do has a fingerprint (its kind and
// subject), so one that was applied, dismissed or made pointless never comes back; one still found while open takes
// the latest counts. When the Organization's Auto-apply is On for a to-do's action, it's applied straight away, unless
// it's done by hand (a listing, a site fix: marking those done would claim work nobody did) or ticked by the owner.
// Runs after each check cycle and once a day (checks/jobs.ts); some plays also run alone when what they read changes.

import { and, desc, eq, notInArray, sql } from "drizzle-orm";
import { newId, type AppContext } from "@app/kernel";
import { autoApplyFor } from "@app/automation";
import { getLocation, type LocationRow } from "../locations/service";
import { readProfile } from "../profile/service";
import { activeKeywords } from "../results/latest";
import { takesEmergencies } from "../lib/emergency";
import { list } from "../profile/drafts";
import { placeFacts } from "../catalog/place-details";
import { places, todos } from "../schema";
import { kindInfo, payloadSchemas, toChoose } from "../todos/kinds";
import { applyTodo } from "../todos/service";
import { categoriesOf, gather, placeCategories } from "./context";
import { emergencyDrafts } from "./emergency-keywords";
import { allPlays } from "./index";
import { linkDrafts } from "./internal-links";
import { replyDrafts } from "./review-replies";
import { rivalServiceDrafts } from "./service-list";
import { categoryDrafts, MORE_CATEGORIES } from "./steal-categories";
import type { Context, Draft } from "./types";

/** Runs every play for a Location and stores what's new. Returns how many were added. */
export async function generateTodos(ctx: AppContext, orgId: string, locationId: string, runId: string | null = null): Promise<number> {
  const c = await gather(ctx, orgId, locationId, runId);
  const drafts: Draft[] = [];
  for (const p of allPlays) drafts.push(...(await p.detect(ctx, c)));
  await expireSuperseded(ctx, locationId, drafts);
  return store(ctx, orgId, locationId, drafts);
}

/**
 * A list to tick that a newer one replaces: the categories or services the competitors offer change as their profiles
 * do, and each set is its own to-do, so the open ones of an older set leave when a newer set is written. One asked for
 * on a competitor's page is kept.
 */
async function expireSuperseded(ctx: AppContext, locationId: string, drafts: Draft[]): Promise<void> {
  for (const field of ["categories", "services"] as const) {
    const now = drafts.filter(
      (d) =>
        d.kind === "profile_change" &&
        (d.payload as { field: string; from?: unknown }).field === field &&
        (d.payload as { from?: unknown }).from,
    );
    if (!now.length) continue;
    await ctx.db
      .update(todos)
      .set({ status: "expired", decidedAt: new Date() })
      .where(
        and(
          eq(todos.locationId, locationId),
          eq(todos.kind, "profile_change"),
          eq(todos.status, "open"),
          sql`${todos.payload}->>'field' = ${field}`,
          sql`${todos.payload} ? 'from'`,
          sql`not (${todos.evidence}::text like '%asked for on its page%')`,
          notInArray(
            todos.fingerprint,
            now.map((d) => d.fingerprint),
          ),
        ),
      );
  }
}

/** Stores new to-dos, refreshes ones still open, and applies the new ones Auto-apply is On for. Returns how many were added. */
async function store(ctx: AppContext, orgId: string, locationId: string, drafts: Draft[]): Promise<number> {
  let added = 0;
  for (const d of drafts) {
    const payload = payloadSchemas[d.kind].parse(d.payload) as Record<string, unknown>;
    const id = newId();
    const [row] = await ctx.db
      .insert(todos)
      .values({
        id,
        organizationId: orgId,
        locationId,
        kind: d.kind,
        helps: d.helps ?? kindInfo[d.kind].helps,
        title: d.title,
        why: d.why,
        evidence: d.evidence,
        payload,
        fingerprint: d.fingerprint,
        status: "open",
        score: d.score,
        checkId: d.checkId ?? null,
      })
      .onConflictDoNothing()
      .returning({ id: todos.id });
    if (!row) {
      // Still found: an open site fix takes the latest counts, pages and fix; a link to add, the latest pages; reviews to reply to, the latest counts; a link to get or a redirect, the latest backlinks read.
      if (["site_fix", "add_link", "review_replies", "get_link", "redirect"].includes(d.kind))
        await ctx.db
          .update(todos)
          .set({ title: d.title, evidence: d.evidence, payload, score: d.score, checkId: d.checkId ?? null })
          .where(and(eq(todos.locationId, locationId), eq(todos.fingerprint, d.fingerprint), eq(todos.status, "open")));
      continue;
    }
    added++;
    if (
      !kindInfo[d.kind].byHand &&
      !toChoose(d.kind, payload) &&
      (await autoApplyFor(ctx, orgId, `seo.${kindInfo[d.kind].action}`)) === "on"
    )
      await applyTodo(ctx, { organizationId: orgId, userId: null, actorType: "assistant" }, row.id).catch(() => undefined);
  }
  return added;
}

/**
 * Writes the emergency play's to-dos now, for a Location whose owner just said it takes emergency work (ADR 0046). Only
 * that play runs, over what the checks already stored (searches that showed the profile, tracked keywords and their
 * latest positions) and the profile as Google has it now, so it asks no paid search and no model. The other plays wait
 * for the next check. Returns how many were added; none when the answer isn't a yes.
 */
export async function refreshEmergency(ctx: AppContext, orgId: string, locationId: string): Promise<number> {
  const l = await getLocation(ctx, orgId, locationId);
  if (!takesEmergencies(l)) return 0;
  const profile = await readProfile(ctx, l).catch(() => null);
  const trackedTerms = new Set((await activeKeywords(ctx.db, l.id)).map((k) => k.term));
  const yourCategories = categoriesOf(profile, await placeCategories(ctx, l.placeId));
  return store(ctx, orgId, locationId, await emergencyDrafts(ctx, { l, profile, yourCategories, trackedTerms }));
}

/** Refreshes the links to add after the key pages change, without the other plays (some of which ask the providers). */
export async function refreshLinksToAdd(ctx: AppContext, orgId: string, locationId: string): Promise<number> {
  const l = await getLocation(ctx, orgId, locationId);
  return store(ctx, orgId, locationId, await linkDrafts(ctx, l));
}

/** Refreshes the reviews to-do alone: after a review sync, so it's there without waiting for the next check. */
export async function refreshReviewReplies(ctx: AppContext, l: LocationRow): Promise<number> {
  return store(ctx, l.organizationId, l.id, await replyDrafts(ctx, l));
}

/**
 * To-dos from one competitor, asked for on its page: the categories it lists that you don't, and the services its
 * customers mention that your profile doesn't list, each to tick (ADR 0044). What it adds joins the open to-do of the
 * same field when there is one (one list of categories to tick, not one per competitor); otherwise it's a new to-do,
 * and one dismissed before opens again, since it's asked for. Returns each one's id, so the page can open it.
 */
export async function todosFromPlace(
  ctx: AppContext,
  orgId: string,
  locationId: string,
  placeId: string,
): Promise<{ categories: string | null; services: string | null }> {
  const c = await gather(ctx, orgId, locationId);
  const facts = (await placeFacts(ctx, c.l, [placeId], 1)).get(placeId);
  if (!facts) return { categories: null, services: null };
  const [p] = await ctx.db.select({ name: places.name, domain: places.domain }).from(places).where(eq(places.id, placeId));
  const one: Context = {
    ...c,
    rivals: [
      {
        placeId,
        name: p!.name,
        domain: p!.domain,
        categories: facts.categories,
        primaryCategory: facts.primaryCategory,
        topics: facts.topics,
        spots: 0,
      },
    ],
  };
  const asked = `From ${p!.name}'s Google profile, asked for on its page.`;
  // Every category the page shows it has, so whichever is ticked there is one the to-do offers.
  const drafts = [...categoryDrafts(one, MORE_CATEGORIES), ...(await rivalServiceDrafts(ctx, one))].map((d) => ({
    ...d,
    evidence: [asked, ...d.evidence.slice(1)],
  }));
  const out = { categories: null as string | null, services: null as string | null };
  for (const d of drafts as Draft<"profile_change">[]) {
    const field = d.payload.field as "categories" | "services";
    out[field] = (await joinOpen(ctx, locationId, d, p!.name)) ?? (await storeOrReopen(ctx, orgId, locationId, d));
  }
  // The play makes no new services to-do for topics it has offered before; asked for again, that one comes back.
  if (!out.services) {
    const [before] = await ctx.db
      .select({ id: todos.id, status: todos.status })
      .from(todos)
      .where(and(eq(todos.locationId, locationId), sql`${todos.fingerprint} like ${`profile_change:services:from:${placeId}:%`}`))
      .orderBy(desc(todos.createdAt))
      .limit(1);
    if (before && before.status !== "applied") {
      if (before.status !== "open")
        await ctx.db.update(todos).set({ status: "open", decidedBy: null, decidedAt: null }).where(eq(todos.id, before.id));
      out.services = before.id;
    }
  }
  return out;
}

/** Adds a draft's additions to the open to-do of its field that's chosen from, if there is one; returns its id. */
async function joinOpen(ctx: AppContext, locationId: string, d: Draft<"profile_change">, from: string): Promise<string | null> {
  const field = d.payload.field;
  const [open] = await ctx.db
    .select()
    .from(todos)
    .where(
      and(
        eq(todos.locationId, locationId),
        eq(todos.kind, "profile_change"),
        eq(todos.status, "open"),
        sql`${todos.payload}->>'field' = ${field}`,
        sql`${todos.payload} ? 'from'`,
      ),
    )
    .orderBy(desc(todos.createdAt))
    .limit(1);
  if (!open) return null;
  const name = (x: unknown) => (typeof x === "string" ? x : (x as { label: string }).label).toLowerCase();
  const have = new Set((open.payload.after as unknown[]).map(name));
  const more = (d.payload.after as unknown[]).filter((x) => !have.has(name(x)));
  if (more.length) {
    const notes: Record<string, string> = { ...(open.payload.notes as Record<string, string> | undefined) };
    for (const x of more) if (typeof x === "string") notes[x] = `Listed by ${from}`;
    const payload = payloadSchemas.profile_change.parse({
      ...open.payload,
      after: [...(open.payload.after as unknown[]), ...more],
      ...(field === "categories" && { notes }),
    }) as Record<string, unknown>;
    // A list of more than one competitor's services no longer names one of them.
    const mixed = field === "services" && (open.payload.from as { name?: string } | undefined)?.name !== from;
    await ctx.db
      .update(todos)
      .set({
        ...(mixed && {
          title: "Add the services your competitors are known for, that you offer",
          why: "Customers of the businesses you compete with name these services in their reviews, and your profile doesn't list them. Tick the ones you offer: each goes on your profile with a description that names the service and your city.",
        }),
        payload,
        evidence: [
          ...open.evidence,
          `${from} adds ${list(more.map((x) => `“${typeof x === "string" ? x : (x as { label: string }).label}”`))}, asked for on its page.`,
        ],
      })
      .where(eq(todos.id, open.id));
  }
  return open.id;
}

/** Stores a draft, or finds the to-do it already is, opening it again if it was dismissed or expired. */
async function storeOrReopen(ctx: AppContext, orgId: string, locationId: string, d: Draft): Promise<string | null> {
  await store(ctx, orgId, locationId, [d]);
  const [row] = await ctx.db
    .select({ id: todos.id, status: todos.status })
    .from(todos)
    .where(and(eq(todos.locationId, locationId), eq(todos.fingerprint, d.fingerprint)));
  if (!row) return null;
  if (row.status === "dismissed" || row.status === "expired")
    await ctx.db.update(todos).set({ status: "open", decidedBy: null, decidedAt: null }).where(eq(todos.id, row.id));
  return row.id;
}
