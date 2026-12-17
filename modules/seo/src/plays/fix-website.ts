// Fix what holds your website back: the latest site audit's errors and warnings, one to-do per kind of issue.
// A site fix's fingerprint names the audit where its issue's current streak began. While the issue keeps being found
// it's the same to-do (refreshed with the latest counts while open); once an audit no longer finds it, an open one
// expires, and if the issue comes back later that's a new to-do, even if the old one was marked done.

import { and, eq, inArray, notInArray, sql } from "drizzle-orm";
import type { AppContext } from "@app/kernel";
import { auditIssues, auditPages, todos } from "../schema";
import { fixFor } from "../audit/fixes";
import { issueOf, issues, sortFindings, type IssueCode } from "../audit/issues";
import { fixFactsFor, latestAudits } from "../audit/results";
import { list } from "../profile/drafts";
import { fmt } from "./context";
import type { Context, Draft, Play } from "./types";

/** The latest site audit's errors and warnings, one to-do per kind of issue. Notices stay on the audit page. */
async function siteRule(ctx: AppContext, c: Context): Promise<Draft<"site_fix">[]> {
  const audits = await latestAudits(ctx.db, c.l.id);
  const now = audits[0];
  if (!now) return [];
  const all = await ctx.db
    .select()
    .from(auditIssues)
    .where(
      inArray(
        auditIssues.checkId,
        audits.map((a) => a.checkId),
      ),
    );
  const found = sortFindings(
    all
      .filter((f) => f.checkId === now.checkId && issueOf(f.code)?.severity !== "notice")
      .map((f) => ({ ...f, code: f.code as IssueCode })),
  );
  if (!found.length) return [];
  const facts = await fixFactsFor(ctx.db, c.l, now.homeUrl);
  const when = now.checkedAt.toLocaleDateString("en-US", { month: "short", day: "numeric" });
  const drafts: Draft<"site_fix">[] = [];
  for (const f of found) {
    const info = issues[f.code];
    // Where this issue's streak began: the oldest audit in the unbroken run of audits that found it.
    let start = now.checkId;
    for (const a of audits) {
      if (!all.some((x) => x.checkId === a.checkId && x.code === f.code)) break;
      start = a.checkId;
    }
    const sample =
      info.per === "page"
        ? (
            await ctx.db
              .select({ url: auditPages.url })
              .from(auditPages)
              .where(and(eq(auditPages.checkId, now.checkId), sql`${f.code} = any(${auditPages.issues})`))
              .orderBy(auditPages.url)
              .limit(5)
          ).map((r) => r.url)
        : f.items.slice(0, 5);
    const fix = fixFor(f.code, f.items, facts);
    drafts.push({
      kind: "site_fix",
      title: info.todo(f.count),
      why: info.why,
      evidence: [
        info.per === "page"
          ? `Found on ${fmt(f.count)} ${f.count === 1 ? "page" : "pages"} of ${now.domain} in the audit of ${when}.`
          : `Found in the audit of ${now.domain} on ${when}.`,
        ...(info.per === "page" ? sample.slice(0, 3) : f.items.length ? [list(f.items.slice(0, 6))] : []),
      ],
      payload: { code: f.code, count: f.count, items: f.items, sample, helps: info.helps, steps: fix.steps, snippet: fix.snippet },
      fingerprint: `site_fix:${f.code}:${start}`,
      score: (info.severity === "error" ? 80 : 40) + Math.min(10, f.count),
      helps: info.helps[0],
      checkId: now.checkId,
    });
  }
  return drafts;
}

/** Open site fixes for issues the latest audit no longer found: fixed, so they leave the plan. */
async function expireFixed(ctx: AppContext, locationId: string): Promise<void> {
  const [now] = await latestAudits(ctx.db, locationId, 1);
  if (!now) return;
  const found = (await ctx.db.select({ code: auditIssues.code }).from(auditIssues).where(eq(auditIssues.checkId, now.checkId))).map(
    (r) => r.code,
  );
  await ctx.db
    .update(todos)
    .set({ status: "expired", decidedAt: new Date() })
    .where(
      and(
        eq(todos.locationId, locationId),
        eq(todos.kind, "site_fix"),
        eq(todos.status, "open"),
        found.length ? notInArray(sql<string>`${todos.payload}->>'code'`, found) : undefined,
      ),
    );
}

export const play: Play = {
  meta: {
    id: "fix-website",
    title: "Fix what holds your website back",
    summary: "Fix the errors and warnings the site audit finds, one kind of issue at a time, with the steps and what to paste.",
    helps: "keywords",
    kind: "site_fix",
    status: "built",
    remaining: null,
    needs: "site_audit",
    applies: "website",
    watches: "Every page of your website, at each site audit",
    auto: null,
    idle: "The latest site audit found no errors or warnings.",
  },
  owns: (kind) => kind === "site_fix",
  detect: async (ctx, c) => {
    await expireFixed(ctx, c.l.id);
    return siteRule(ctx, c);
  },
};
