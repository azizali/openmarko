// Reply to every review: one to-do while any of the newest reviews waits for a reply.

import { and, eq } from "drizzle-orm";
import type { AppContext } from "@app/kernel";
import type { LocationRow } from "../locations/service";
import { reviewFacts } from "../reviews/service";
import { syncReviews } from "../reviews/sync";
import { todos } from "../schema";
import type { Draft, Play } from "./types";

/**
 * Reviews with no reply, among those kept from the profile (reviews/sync.ts). One to-do per Location while any is left:
 * it takes the latest counts while open (its fingerprint stays), and once every one has a reply it expires, so the next
 * unanswered review starts a new one. A new to-do is named for the newest unanswered review, so dismissing it stays
 * dismissed until a review newer than that one comes in.
 *
 * Run after each check cycle, with the daily profile sync, and whenever the Reviews page has just read the reviews, so
 * it's there without waiting for the next cycle. Nothing changes when the reviews have never been read.
 */
export async function replyDrafts(ctx: AppContext, l: LocationRow): Promise<Draft<"review_replies">[]> {
  if (!l.profile) return [];
  await syncReviews(ctx, l, { maxAgeMs: 5 * 60_000 }).catch(() => undefined);
  const f = await reviewFacts(ctx, l.id);
  if (!f) return [];
  if (!f.unanswered || !f.newestId) {
    await ctx.db
      .update(todos)
      .set({ status: "expired", decidedAt: new Date() })
      .where(and(eq(todos.locationId, l.id), eq(todos.kind, "review_replies"), eq(todos.status, "open")));
    return [];
  }
  const [existing] = await ctx.db
    .select({ fingerprint: todos.fingerprint })
    .from(todos)
    .where(and(eq(todos.locationId, l.id), eq(todos.kind, "review_replies"), eq(todos.status, "open")));
  // One that left because every review was answered comes back when reviews wait again (a dismissed one stays dismissed).
  if (!existing)
    await ctx.db
      .update(todos)
      .set({ status: "open", decidedAt: null })
      .where(
        and(
          eq(todos.locationId, l.id),
          eq(todos.kind, "review_replies"),
          eq(todos.fingerprint, `review_replies:${f.newestId}`),
          eq(todos.status, "expired"),
        ),
      );
  const oldestDays = f.oldest ? Math.max(0, Math.floor((Date.now() - f.oldest.getTime()) / 86_400_000)) : 0;
  const n = f.unanswered;
  return [
    {
      kind: "review_replies",
      title: `Reply to ${n} Google ${n === 1 ? "review" : "reviews"}`,
      why: "A reply is the part of a review the business controls. People reading your reviews see whether you answer, and the unhappy ones most of all.",
      evidence: [
        `${n} of your ${f.total} reviews ${n === 1 ? "has" : "have"} no reply.`,
        ...(f.low ? [`${f.low} ${f.low === 1 ? "is" : "are"} 1 or 2 stars.`] : []),
        `The oldest has waited ${oldestDays === 0 ? "less than a day" : `${oldestDays} ${oldestDays === 1 ? "day" : "days"}`}.`,
      ],
      payload: { unanswered: n, shown: f.total, low: f.low, oldestDays },
      fingerprint: existing?.fingerprint ?? `review_replies:${f.newestId}`,
      score: 50 + Math.min(15, n * 2) + (f.low ? 10 : 0),
    },
  ];
}

export const play: Play = {
  meta: {
    id: "review-replies",
    title: "Reply to every review",
    summary:
      "Answer each review, the bad ones too: a to-do says how many are waiting, and the Reviews page drafts the replies for you to read and post, one at a time or all together. With Auto-apply, replies to 4 and 5 star reviews go out on their own.",
    helps: "maps",
    kind: "review_replies",
    status: "built",
    remaining: null,
    needs: "profile",
    applies: "google",
    watches: "Your newest reviews",
    auto: "seo.reply",
    idle: "Every one of your newest reviews has a reply.",
  },
  owns: (kind) => kind === "review_replies",
  detect: (ctx, c) => (c.profile ? replyDrafts(ctx, c.l) : []),
};
