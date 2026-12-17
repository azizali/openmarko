// How each kind of to-do is applied and undone, as automation Task executors (ADR 0005). `apply` makes the
// change and returns what `revert` needs; the Task keeps it. Task payloads carry the to-do's payload plus its
// Location and to-do ids; a keyword or question the assistant proposes tracking (ADR 0036) has no to-do.
// Whichever way a to-do's Task is applied or undone (the To-do list, the Automation page, the chat), the
// to-do follows: applied, or back in the list.

import { and, eq, inArray } from "drizzle-orm";
import { invalid } from "@app/kernel";
import type { ServiceItem } from "@app/integrations";
import { registerExecutor as register, type Executor } from "@app/automation";
import { getLocation } from "../locations/service";
import { changeProfile, deletePost, publishPost, readProfile } from "../profile/service";
import { removeReply, replyToReview, reviewOf } from "../reviews/service";
import { keywords, questions, todos } from "../schema";
import { addKeywords, addQuestions } from "../tracking/service";
import { queueScopedCheck } from "../checks/jobs";
import { addedBy, payloadSchemas } from "./kinds";

const common = (p: Record<string, unknown>): { locationId: string } => {
  if (typeof p.locationId !== "string") throw invalid("The task names no location.");
  return { locationId: p.locationId };
};

/** Registers a Task kind whose Task keeps its to-do, when it has one, in step with it. */
function registerExecutor(kind: string, ex: Executor): void {
  const follow = (task: Parameters<Executor["apply"]>[1]) => {
    const id = task.payload.todoId;
    return typeof id === "string" ? and(eq(todos.id, id), eq(todos.organizationId, task.organizationId)) : null;
  };
  register(kind, {
    apply: async (ctx, task) => {
      const revert = await ex.apply(ctx, task);
      const where = follow(task);
      if (where) await ctx.db.update(todos).set({ status: "applied", taskId: task.id, decidedAt: new Date() }).where(where);
      return revert;
    },
    revert: async (ctx, task) => {
      await ex.revert(ctx, task);
      const where = follow(task);
      if (where) await ctx.db.update(todos).set({ status: "open", taskId: null, decidedBy: null, decidedAt: null }).where(where);
    },
  });
}

export function registerExecutors(): void {
  registerExecutor("seo.track_keyword", {
    apply: async (ctx, task) => {
      const { locationId } = common(task.payload);
      const { term } = payloadSchemas.track_keyword.parse(task.payload);
      const ids = await addKeywords(ctx, task.organizationId, task.createdBy, locationId, [term], "suggestion");
      await queueScopedCheck(ctx, task.organizationId, locationId, { keywordIds: ids });
      return { keywordIds: ids };
    },
    revert: async (ctx, task) => {
      const ids = (task.revert?.keywordIds as string[] | undefined) ?? [];
      if (ids.length) await ctx.db.update(keywords).set({ active: false }).where(inArray(keywords.id, ids));
    },
  });

  registerExecutor("seo.track_question", {
    apply: async (ctx, task) => {
      const { locationId } = common(task.payload);
      const { text } = payloadSchemas.track_question.parse(task.payload);
      const ids = await addQuestions(ctx, task.organizationId, task.createdBy, locationId, [text], "suggestion");
      await queueScopedCheck(ctx, task.organizationId, locationId, { questionIds: ids });
      return { questionIds: ids };
    },
    revert: async (ctx, task) => {
      const ids = (task.revert?.questionIds as string[] | undefined) ?? [];
      if (ids.length) await ctx.db.update(questions).set({ active: false }).where(inArray(questions.id, ids));
    },
  });

  registerExecutor("seo.profile_change", {
    apply: async (ctx, task) => {
      const { locationId } = common(task.payload);
      const change = payloadSchemas.profile_change.parse(task.payload);
      const l = await getLocation(ctx, task.organizationId, locationId);
      // What Google has now, not what the to-do saw: Undo puts back exactly that.
      const now = await readProfile(ctx, l);
      if (!now) throw invalid("Link this location's Google Business Profile first.");
      // Only what the to-do adds goes on top of what the profile has now: `before` may be stale, and replacing the
      // whole list with `after` would drop what was added since (another to-do, the profile editor).
      const adds = new Set(addedBy(change).map((n) => n.toLowerCase()));
      if (change.field === "categories") {
        const have = new Set([now.primaryCategory, ...now.additionalCategories].map((c) => (c ?? "").toLowerCase()));
        const more = change.after.filter((c) => adds.has(c.toLowerCase()) && !have.has(c.toLowerCase()));
        await changeProfile(ctx, l, { additionalCategories: [...now.additionalCategories, ...more] });
        return { additionalCategories: now.additionalCategories };
      }
      if (change.field === "services") {
        const have = new Set(now.services.map((s) => s.label.toLowerCase()));
        const more = change.after.filter((s) => adds.has(s.label.toLowerCase()) && !have.has(s.label.toLowerCase()));
        await changeProfile(ctx, l, { services: [...now.services, ...more] });
        return { services: now.services };
      }
      await changeProfile(ctx, l, { description: change.after });
      return { description: now.description ?? "" };
    },
    revert: async (ctx, task) => {
      const { locationId } = common(task.payload);
      const l = await getLocation(ctx, task.organizationId, locationId);
      const before = task.revert ?? {};
      if (Array.isArray(before.additionalCategories))
        await changeProfile(ctx, l, { additionalCategories: before.additionalCategories as string[] });
      else if (Array.isArray(before.services)) await changeProfile(ctx, l, { services: before.services as ServiceItem[] });
      else if (typeof before.description === "string") await changeProfile(ctx, l, { description: before.description });
    },
  });

  registerExecutor("seo.post", {
    apply: async (ctx, task) => {
      const { locationId } = common(task.payload);
      const { text } = payloadSchemas.post.parse(task.payload);
      const l = await getLocation(ctx, task.organizationId, locationId);
      return { post: await publishPost(ctx, l, text) };
    },
    revert: async (ctx, task) => {
      const { locationId } = common(task.payload);
      const post = task.revert?.post;
      if (typeof post !== "string") return;
      await deletePost(ctx, await getLocation(ctx, task.organizationId, locationId), post);
    },
  });

  // A reply to a Google review the assistant wrote in chat (tools.ts): it has no to-do. Undo puts back the reply the
  // review had, or takes this one down.
  registerExecutor("seo.review_reply", {
    apply: async (ctx, task) => {
      const { locationId } = common(task.payload);
      const { reviewId, comment } = task.payload as { reviewId?: unknown; comment?: unknown };
      if (typeof reviewId !== "string" || typeof comment !== "string") throw invalid("The task names no review or reply.");
      const l = await getLocation(ctx, task.organizationId, locationId);
      const was = await reviewOf(ctx, l, reviewId);
      await replyToReview(ctx, l, task.createdBy, reviewId, comment);
      return { reviewId, before: was.replyComment, beforeAuto: was.replyAuto };
    },
    revert: async (ctx, task) => {
      const { locationId } = common(task.payload);
      const { reviewId, before, beforeAuto } = (task.revert ?? {}) as { reviewId?: string; before?: string | null; beforeAuto?: boolean };
      if (!reviewId) return;
      const l = await getLocation(ctx, task.organizationId, locationId);
      if (before) await replyToReview(ctx, l, task.createdBy, reviewId, before, !!beforeAuto);
      else await removeReply(ctx, l, task.createdBy, reviewId);
    },
  });

  // Getting listed on a directory, fixing the website, adding links to it, getting links from other websites and
  // redirecting a gone page are done by hand: applying marks it done, Undo marks it not done. The next audit (or
  // backlinks read) says whether it took.
  for (const kind of ["seo.listing", "seo.site_fix", "seo.add_link", "seo.review_replies", "seo.get_link", "seo.redirect"])
    registerExecutor(kind, {
      apply: async () => ({}),
      revert: async () => undefined,
    });
}
