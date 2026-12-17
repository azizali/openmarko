// What can be confirmed about a done to-do: whether the change landed, from what the app can see (ADR 0050). A site
// fix by what the next audit found of its issue; a link by whether the next crawl saw it; a profile change or post is
// live because the app made it on Google; a tracked keyword or question by whether it has been read since. A listing,
// review replies, a link asked for or a redirect marked done by hand say nothing can check them (an open one leaves
// once the next backlinks read finds it taken). Nothing here says what a change did to rankings,
// calls or clicks: those are one number for many causes, so the Dashboard's charts mark the days changes went out and
// leave the reading to the owner.

import { and, eq, gte, inArray, max, sql } from "drizzle-orm";
import type { Db } from "@app/kernel";
import { issueOf } from "../audit/issues";
import { pathOf } from "../key-pages/logic";
import { aiAnswers, auditIssues, auditLinks, keywords, mapScans, questions, serpResults, siteAudits } from "../schema";
import type { TodoKind } from "./kinds";

export type DoneTodo = {
  kind: TodoKind;
  payload: Record<string, unknown>;
  decidedAt: Date;
};

export type Confirmed = {
  /** `yes`, `partly`, `no`: what a later audit found. `live`: the app made it on Google. `waiting`: nothing read since. `unchecked`: nothing can look. */
  state: "yes" | "partly" | "no" | "live" | "waiting" | "unchecked";
  text: string;
};

export type History = {
  /** Site audits after the oldest done to-do, with the count of each kind of issue and the links found to the pages links were asked for. */
  audits: { at: Date; issues: Record<string, number>; links: { from: string; to: string }[] }[];
  /** When each keyword (`k:term`) and question (`q:text`), lowercased, was last read. */
  lastRead: Map<string, Date>;
};

const day = (d: Date) => d.toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
const latestAfter = (h: History, when: Date) =>
  h.audits.filter((a) => a.at > when).reduce<History["audits"][number] | null>((n, a) => (!n || a.at > n.at ? a : n), null);

const live = (text: string): Confirmed => ({ state: "live", text });
const unchecked: Confirmed = { state: "unchecked", text: "Marked done by hand. Nothing can check this one from here." };

/** What the latest audit after the fix found of its issue. */
function fixConfirmed(todo: DoneTodo, h: History): Confirmed {
  const audit = latestAfter(h, todo.decidedAt);
  if (!audit) return { state: "waiting", text: "Marked done. The next site audit checks it." };
  const { code, count: was } = todo.payload as { code: string; count: number };
  const left = audit.issues[code] ?? 0;
  const unit = issueOf(code)?.per === "page" ? (n: number) => `${n} ${n === 1 ? "page" : "pages"}` : (n: number) => String(n);
  if (!left) return { state: "yes", text: `Fixed: the audit of ${day(audit.at)} no longer finds it (it was ${unit(was)}).` };
  if (left < was)
    return { state: "partly", text: `Partly fixed: the audit of ${day(audit.at)} still finds ${unit(left)}, down from ${was}.` };
  return { state: "no", text: `Not fixed yet: the audit of ${day(audit.at)} still finds ${unit(left)}.` };
}

/** Whether the latest crawl after the links were added found them. */
function linkConfirmed(todo: DoneTodo, h: History): Confirmed {
  const audit = latestAfter(h, todo.decidedAt);
  if (!audit) return { state: "waiting", text: "Marked done. The next site audit looks for the links." };
  const { to, from } = todo.payload as { to: string; from: { url: string }[] };
  const linking = new Set(audit.links.filter((l) => pathOf(l.to) === pathOf(to)).map((l) => pathOf(l.from)));
  const found = from.filter((f) => linking.has(pathOf(f.url))).length;
  const pages = `${from.length} ${from.length === 1 ? "page" : "pages"}`;
  if (found === from.length)
    return {
      state: "yes",
      text: `Found: the crawl of ${day(audit.at)} sees the link on ${from.length === 1 ? "the page" : `all ${pages}`}.`,
    };
  if (found) return { state: "partly", text: `The crawl of ${day(audit.at)} sees the link on ${found} of ${pages}.` };
  return { state: "no", text: `Not found yet: the crawl of ${day(audit.at)} doesn't see the link.` };
}

/** Whether something tracked has been read since it was added. */
const readSince = (h: History, key: string, when: Date) => (h.lastRead.get(key.trim().toLowerCase())?.getTime() ?? 0) > when.getTime();

/** What can be confirmed about one done to-do. */
export function confirmedOf(todo: DoneTodo, h: History): Confirmed {
  switch (todo.kind) {
    case "track_keyword":
      return live(
        readSince(h, `k:${(todo.payload as { term: string }).term}`, todo.decidedAt)
          ? "Being tracked."
          : "Being tracked. Its first reading comes with the next check.",
      );
    case "track_question":
      return live(
        readSince(h, `q:${(todo.payload as { text: string }).text}`, todo.decidedAt)
          ? "Being asked."
          : "Being asked. Its first answers come with the next check.",
      );
    case "profile_change":
      return live("Live on your Google profile.");
    case "post":
      return live("Posted on your Google profile.");
    case "site_fix":
      return fixConfirmed(todo, h);
    case "add_link":
      return linkConfirmed(todo, h);
    case "listing":
    case "get_link":
    case "redirect":
    case "review_replies":
      return unchecked;
  }
}

/** What confirming a Location's done to-dos needs, the oldest of which was done at `oldest`: one read for the whole Done list. */
export async function historyFor(
  db: Db,
  locationId: string,
  oldest: Date,
  done: { kind: string; payload: Record<string, unknown> }[],
): Promise<History> {
  // The pages links were asked for: only links to them are read, of the many a crawl keeps.
  const targets = done.filter((d) => d.kind === "add_link").map((d) => String((d.payload as { to?: unknown }).to ?? ""));
  const [audits, serps, scans, answers] = await Promise.all([
    db
      .select({ checkId: siteAudits.checkId, at: siteAudits.checkedAt })
      .from(siteAudits)
      .where(and(eq(siteAudits.locationId, locationId), gte(siteAudits.checkedAt, oldest))),
    db
      .select({ key: keywords.term, at: max(serpResults.checkedAt) })
      .from(serpResults)
      .innerJoin(keywords, eq(keywords.id, serpResults.keywordId))
      .where(and(eq(serpResults.locationId, locationId), gte(serpResults.checkedAt, oldest)))
      .groupBy(keywords.term),
    db
      .select({ key: keywords.term, at: max(mapScans.checkedAt) })
      .from(mapScans)
      .innerJoin(keywords, eq(keywords.id, mapScans.keywordId))
      .where(and(eq(mapScans.locationId, locationId), gte(mapScans.checkedAt, oldest)))
      .groupBy(keywords.term),
    db
      .select({ key: questions.text, at: max(aiAnswers.checkedAt) })
      .from(aiAnswers)
      .innerJoin(questions, eq(questions.id, aiAnswers.questionId))
      .where(and(eq(aiAnswers.locationId, locationId), gte(aiAnswers.checkedAt, oldest)))
      .groupBy(questions.text),
  ]);
  const checkIds = audits.map((a) => a.checkId);
  const strip = (url: string) => url.replace(/\/+$/, "");
  const [found, links] = await Promise.all([
    checkIds.length ? db.select().from(auditIssues).where(inArray(auditIssues.checkId, checkIds)) : [],
    checkIds.length && targets.length
      ? db
          .select({ checkId: auditLinks.checkId, from: auditLinks.fromUrl, to: auditLinks.toUrl })
          .from(auditLinks)
          .where(and(inArray(auditLinks.checkId, checkIds), inArray(sql<string>`rtrim(${auditLinks.toUrl}, '/')`, targets.map(strip))))
      : [],
  ]);
  const lastRead = new Map<string, Date>();
  const note = (prefix: string, rows: { key: string; at: Date | null }[]) => {
    for (const r of rows) {
      if (!r.at) continue;
      const key = `${prefix}:${r.key.trim().toLowerCase()}`;
      const held = lastRead.get(key);
      if (!held || held < r.at) lastRead.set(key, r.at);
    }
  };
  note("k", serps);
  note("k", scans);
  note("q", answers);
  return {
    audits: audits.map((a) => ({
      at: a.at,
      issues: Object.fromEntries(found.filter((f) => f.checkId === a.checkId).map((f) => [f.code, f.count])),
      links: links.filter((l) => l.checkId === a.checkId),
    })),
    lastRead,
  };
}
