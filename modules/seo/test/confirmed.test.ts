// What can be confirmed about a done to-do, without a database: only what the app can see for itself.
import { describe, expect, test } from "bun:test";
import { confirmedOf, type DoneTodo, type History } from "../src/todos/confirmed";

const at = (d: number) => new Date(Date.UTC(2026, 10, d));
const empty: History = { audits: [], lastRead: new Map() };
const todo = (kind: DoneTodo["kind"], payload: Record<string, unknown>): DoneTodo => ({ kind, payload, decidedAt: at(10) });

describe("confirmed", () => {
  test("a profile change or post is live, because the app made it", () => {
    expect(confirmedOf(todo("profile_change", { field: "categories", before: [], after: ["Roofer"] }), empty).state).toBe("live");
    expect(confirmedOf(todo("post", { text: "hi" }), empty).state).toBe("live");
  });

  test("a site fix is confirmed by the next audit, not by being marked done", () => {
    const fix = todo("site_fix", { code: "missing_title", count: 12 });
    const audit = (d: number, n: number) => ({ at: at(d), issues: (n ? { missing_title: n } : {}) as Record<string, number>, links: [] });
    expect(confirmedOf(fix, empty).state).toBe("waiting");
    expect(confirmedOf(fix, { ...empty, audits: [audit(9, 12)] }).state).toBe("waiting");
    expect(confirmedOf(fix, { ...empty, audits: [audit(15, 0)] }).state).toBe("yes");
    expect(confirmedOf(fix, { ...empty, audits: [audit(15, 4)] }).state).toBe("partly");
    // The newest audit decides.
    expect(confirmedOf(fix, { ...empty, audits: [audit(15, 0), audit(22, 12)] }).state).toBe("no");
  });

  test("a link is looked for in the next crawl", () => {
    const site = "https://smile.test/";
    const link = todo("add_link", {
      keyword: "Teeth Whitening",
      to: `${site}services/whitening`,
      from: [{ url: `${site}blog/a` }, { url: `${site}blog/b/` }],
    });
    const crawl = (...from: string[]) => ({
      at: at(15),
      issues: {},
      links: from.map((f) => ({ from: `${site}${f}`, to: `${site}services/whitening/` })),
    });
    expect(confirmedOf(link, empty).state).toBe("waiting");
    expect(confirmedOf(link, { ...empty, audits: [crawl()] }).state).toBe("no");
    expect(confirmedOf(link, { ...empty, audits: [crawl("blog/a")] }).state).toBe("partly");
    expect(confirmedOf(link, { ...empty, audits: [crawl("blog/a", "blog/b")] }).state).toBe("yes");
  });

  test("a tracked keyword or question says whether it has been read since", () => {
    const kw = todo("track_keyword", { term: "Roof repair" });
    expect(confirmedOf(kw, empty).text).toContain("first reading comes with the next check");
    expect(confirmedOf(kw, { ...empty, lastRead: new Map([["k:roof repair", at(9)]]) }).text).toContain("next check");
    expect(confirmedOf(kw, { ...empty, lastRead: new Map([["k:roof repair", at(11)]]) }).text).toBe("Being tracked.");
    const q = todo("track_question", { text: "Who fixes roofs in Tulsa?" });
    expect(confirmedOf(q, { ...empty, lastRead: new Map([["q:who fixes roofs in tulsa?", at(11)]]) }).text).toBe("Being asked.");
  });

  test("what nothing can check says so", () => {
    expect(confirmedOf(todo("listing", { domain: "yelp.com" }), empty).state).toBe("unchecked");
    expect(confirmedOf(todo("review_replies", { unanswered: 2 }), empty).state).toBe("unchecked");
  });
});
