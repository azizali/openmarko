// The proof beside a done to-do, without a database: what is confirmed, what is compared, and what is never claimed.
import { describe, expect, test } from "bun:test";
import { proofOf, type DoneTodo, type History } from "../src/todos/proof";

const at = (d: number) => new Date(Date.UTC(2026, 10, d));
const done = at(10);
const empty: History = {
  scans: [],
  serps: [],
  answers: [],
  audits: [],
  keywords: [],
  questions: [],
  applied: [],
};
const todo = (kind: DoneTodo["kind"], payload: Record<string, unknown>, helps: DoneTodo["helps"] = ["maps"]): DoneTodo => ({
  id: "t1",
  kind,
  payload,
  helps,
  decidedAt: done,
});
const categories = todo("profile_change", {
  field: "categories",
  before: [],
  after: ["Roofer"],
});
const scan = (keywordId: string, d: number, top3: number) => ({
  keywordId,
  at: at(d),
  top3,
  spots: 25,
});

describe("proof", () => {
  test("a profile change is live, and the map is compared before and since on the same keywords", () => {
    const p = proofOf(categories, {
      ...empty,
      // k3 was first scanned after the change: its 25 spots must not show as a gain.
      scans: [scan("k1", 3, 5), scan("k1", 8, 5), scan("k2", 8, 0), scan("k1", 20, 10), scan("k2", 20, 5), scan("k3", 20, 25)],
    });
    expect(p.confirmed.state).toBe("live");
    expect(p.measures).toHaveLength(1);
    expect(p.measures[0]).toMatchObject({
      scope: "shared",
      unit: "percent",
      before: 10,
      now: 30,
      state: "read",
      direction: "better",
      sharedWith: 0,
    });
  });

  test("other changes made between the two readings share the result", () => {
    const p = proofOf(categories, {
      ...empty,
      scans: [scan("k1", 8, 5), scan("k1", 20, 10)],
      applied: [
        { id: "t1", helps: ["maps"], at: done },
        { id: "t2", helps: ["maps"], at: at(12) },
        { id: "t3", helps: ["keywords"], at: at(12) },
        { id: "t4", helps: ["maps"], at: at(5) },
        { id: "t5", helps: ["maps"], at: at(25) },
      ],
    });
    expect(p.measures[0]!.sharedWith).toBe(1);
  });

  test("nothing read since: waiting; read within a week: early; a drop is said", () => {
    const waiting = proofOf(categories, {
      ...empty,
      scans: [scan("k1", 8, 5)],
    });
    expect(waiting.measures[0]).toMatchObject({
      state: "waiting",
      before: 20,
      now: null,
      direction: null,
    });
    const early = proofOf(categories, {
      ...empty,
      scans: [scan("k1", 8, 5), scan("k1", 12, 2)],
    });
    expect(early.measures[0]).toMatchObject({
      state: "early",
      before: 20,
      now: 8,
      direction: "worse",
    });
  });

  test("nothing read before: nothing is compared", () => {
    expect(proofOf(categories, { ...empty, scans: [scan("k1", 20, 10)] }).measures).toEqual([]);
  });

  test("a site fix is confirmed by the next audit, not by being marked done", () => {
    const fix = todo("site_fix", { code: "missing_title", count: 12 }, ["keywords"]);
    const audit = (d: number, n: number) => ({
      at: at(d),
      issues: (n ? { missing_title: n } : {}) as Record<string, number>,
      links: [],
    });
    expect(proofOf(fix, empty).confirmed.state).toBe("waiting");
    expect(proofOf(fix, { ...empty, audits: [audit(9, 12)] }).confirmed.state).toBe("waiting");
    expect(proofOf(fix, { ...empty, audits: [audit(15, 0)] }).confirmed.state).toBe("yes");
    expect(proofOf(fix, { ...empty, audits: [audit(15, 4)] }).confirmed).toMatchObject({ state: "partly" });
    // The newest audit decides.
    expect(proofOf(fix, { ...empty, audits: [audit(15, 0), audit(22, 12)] }).confirmed.state).toBe("no");
    const serps = [
      { keywordId: "k1", at: at(8), position: 14 },
      { keywordId: "k2", at: at(8), position: 9 },
      { keywordId: "k1", at: at(22), position: 7 },
      { keywordId: "k2", at: at(22), position: null },
    ];
    expect(proofOf(fix, { ...empty, serps }).measures[0]).toMatchObject({
      unit: "count",
      before: 1,
      now: 1,
      total: 2,
      direction: "same",
    });
  });

  test("a link is looked for in the next crawl, and its own keyword is the number shown", () => {
    const site = "https://smile.test/";
    const link = todo(
      "add_link",
      {
        keyword: "Teeth Whitening",
        to: `${site}services/whitening`,
        from: [{ url: `${site}blog/a` }, { url: `${site}blog/b/` }],
      },
      ["keywords"],
    );
    const crawl = (...from: string[]) => ({
      at: at(15),
      issues: {},
      links: from.map((f) => ({
        from: `${site}${f}`,
        to: `${site}services/whitening/`,
      })),
    });
    expect(proofOf(link, { ...empty, audits: [crawl()] }).confirmed.state).toBe("no");
    expect(proofOf(link, { ...empty, audits: [crawl("blog/a")] }).confirmed.state).toBe("partly");
    expect(proofOf(link, { ...empty, audits: [crawl("blog/a", "blog/b")] }).confirmed.state).toBe("yes");

    const h: History = {
      ...empty,
      keywords: [{ id: "k1", term: "teeth whitening" }],
      serps: [
        { keywordId: "k1", at: at(8), position: null },
        { keywordId: "k1", at: at(22), position: 8 },
        { keywordId: "k2", at: at(8), position: 3 },
      ],
    };
    const [own, ...rest] = proofOf(link, h).measures;
    expect(rest).toEqual([]);
    expect(own).toMatchObject({
      scope: "own",
      unit: "position",
      before: null,
      now: 8,
      state: "read",
      direction: "better",
    });
    // A keyword that isn't tracked: the check as a whole stands in.
    expect(proofOf(link, { ...h, keywords: [] }).measures[0]).toMatchObject({
      scope: "shared",
      unit: "count",
    });
  });

  test("a tracked keyword or question shows its first reading, with no before", () => {
    const kw = proofOf(todo("track_keyword", { term: "Roof repair" }, ["keywords"]), {
      ...empty,
      keywords: [{ id: "k1", term: "roof repair" }],
      serps: [{ keywordId: "k1", at: at(11), position: 14 }],
      scans: [scan("k1", 11, 5)],
    });
    expect(kw.measures.map((m) => [m.unit, m.now, m.state])).toEqual([
      ["percent", 20, "first"],
      ["position", 14, "first"],
    ]);
    const q = proofOf(todo("track_question", { text: "Who fixes roofs in Tulsa?" }, ["ai"]), {
      ...empty,
      questions: [{ id: "q1", text: "Who fixes roofs in Tulsa?" }],
      answers: [
        { questionId: "q1", engine: "chatgpt", at: at(11), named: true },
        { questionId: "q1", engine: "perplexity", at: at(11), named: false },
      ],
    });
    expect(q.measures[0]).toMatchObject({
      unit: "count",
      now: 1,
      total: 2,
      state: "first",
    });
    expect(proofOf(todo("track_keyword", { term: "x" }), empty).measures).toEqual([]);
  });

  test("what nothing can check says so", () => {
    expect(proofOf(todo("listing", { domain: "yelp.com" }, ["ai"]), empty).confirmed.state).toBe("unchecked");
  });
});
