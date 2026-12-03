// The readings a done to-do's proof is worked out from (proof.ts): every check's results for a Location from a
// while before its oldest done to-do, read once for the whole Done list.

import { and, eq, gte, inArray, sql } from "drizzle-orm";
import type { Db } from "@app/kernel";
import { aiAnswers, auditIssues, auditLinks, keywords, mapScans, questions, serpResults, siteAudits, todos } from "../schema";
import type { Helps } from "./kinds";
import type { History } from "./proof";

/** How far before the oldest done to-do readings are kept: enough to hold the last reading before it. */
const BEFORE_DAYS = 60;

type AppliedRow = {
  id: string;
  kind: string;
  helps: string;
  payload: Record<string, unknown>;
  decidedAt: Date | null;
};

/** Every check a to-do should move: a site fix carries its own list. */
export function helpsOf(s: { kind: string; helps: string; payload: Record<string, unknown> }): Helps[] {
  const own = (s.payload as { helps?: unknown }).helps;
  return s.kind === "site_fix" && Array.isArray(own) && own.length ? (own as Helps[]) : [s.helps as Helps];
}

/** The readings for a Location's done to-dos, the oldest of which was done at `oldest`. */
export async function historyFor(db: Db, locationId: string, oldest: Date, done: AppliedRow[]): Promise<History> {
  const since = new Date(oldest.getTime() - BEFORE_DAYS * 86_400_000);
  // The pages links were asked for: only links to them are read, of the many a crawl keeps.
  const targets = done.filter((d) => d.kind === "add_link").map((d) => String((d.payload as { to?: unknown }).to ?? ""));
  const [scans, serps, answers, audits, kws, qs, applied] = await Promise.all([
    db
      .select({
        keywordId: mapScans.keywordId,
        at: mapScans.checkedAt,
        top3: mapScans.yourTop3Spots,
        size: mapScans.gridSize,
      })
      .from(mapScans)
      .innerJoin(keywords, and(eq(keywords.id, mapScans.keywordId), eq(keywords.active, true), eq(keywords.maps, true)))
      .where(and(eq(mapScans.locationId, locationId), gte(mapScans.checkedAt, since))),
    db
      .select({
        keywordId: serpResults.keywordId,
        at: serpResults.checkedAt,
        position: serpResults.yourPosition,
      })
      .from(serpResults)
      .innerJoin(keywords, and(eq(keywords.id, serpResults.keywordId), eq(keywords.active, true), eq(keywords.organic, true)))
      .where(and(eq(serpResults.locationId, locationId), gte(serpResults.checkedAt, since))),
    db
      .select({
        questionId: aiAnswers.questionId,
        engine: aiAnswers.engine,
        at: aiAnswers.checkedAt,
        named: aiAnswers.namedYou,
      })
      .from(aiAnswers)
      .innerJoin(questions, and(eq(questions.id, aiAnswers.questionId), eq(questions.active, true)))
      .where(and(eq(aiAnswers.locationId, locationId), gte(aiAnswers.checkedAt, since))),
    // Only audits after the oldest done to-do can confirm anything.
    db
      .select({ checkId: siteAudits.checkId, at: siteAudits.checkedAt })
      .from(siteAudits)
      .where(and(eq(siteAudits.locationId, locationId), gte(siteAudits.checkedAt, oldest))),
    db.select({ id: keywords.id, term: keywords.term }).from(keywords).where(eq(keywords.locationId, locationId)),
    db.select({ id: questions.id, text: questions.text }).from(questions).where(eq(questions.locationId, locationId)),
    db
      .select({
        id: todos.id,
        kind: todos.kind,
        helps: todos.helps,
        payload: todos.payload,
        decidedAt: todos.decidedAt,
      })
      .from(todos)
      .where(and(eq(todos.locationId, locationId), eq(todos.status, "applied"), gte(todos.decidedAt, since))),
  ]);
  const checkIds = audits.map((a) => a.checkId);
  const strip = (url: string) => url.replace(/\/+$/, "");
  const [found, links] = await Promise.all([
    checkIds.length ? db.select().from(auditIssues).where(inArray(auditIssues.checkId, checkIds)) : [],
    checkIds.length && targets.length
      ? db
          .select({
            checkId: auditLinks.checkId,
            from: auditLinks.fromUrl,
            to: auditLinks.toUrl,
          })
          .from(auditLinks)
          .where(and(inArray(auditLinks.checkId, checkIds), inArray(sql<string>`rtrim(${auditLinks.toUrl}, '/')`, targets.map(strip))))
      : [],
  ]);
  return {
    scans: scans.map((s) => ({
      keywordId: s.keywordId,
      at: s.at,
      top3: s.top3,
      spots: s.size * s.size,
    })),
    serps,
    answers,
    audits: audits.map((a) => ({
      at: a.at,
      issues: Object.fromEntries(found.filter((f) => f.checkId === a.checkId).map((f) => [f.code, f.count])),
      links: links.filter((l) => l.checkId === a.checkId),
    })),
    keywords: kws,
    questions: qs,
    applied: applied.filter((a) => a.decidedAt).map((a) => ({ id: a.id, helps: helpsOf(a), at: a.decidedAt! })),
  };
}
