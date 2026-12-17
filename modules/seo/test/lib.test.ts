// The pure pieces: where a grid's spots are, how a business did across them, and recognising businesses in text.
import { describe, expect, test } from "bun:test";
import { spotsOf, standingOf, standingsOf, zoomFor } from "../src/lib/grid";
import { excerptOf, mentionsIn, nameForms, normalizeQuestion, normalizeTerm } from "../src/lib/text";
import { baseline, weekly } from "../src/results/series";

describe("the grid", () => {
  test("spots spread evenly, north edge first, with the door in the middle", () => {
    const spots = spotsOf({ lat: 30, lng: -97 }, 3, 1000);
    expect(spots).toHaveLength(9);
    expect(spots[4]).toMatchObject({ idx: 4, row: 1, col: 1, lat: 30, lng: -97 });
    expect(spots[1]!.lat).toBeGreaterThan(30); // north
    expect(spots[5]!.lng).toBeGreaterThan(-97); // east
    expect((spots[1]!.lat - 30) * 111_320).toBeCloseTo(1000, 0);
  });

  test("closer spots need a closer zoom", () => {
    expect(zoomFor(7, 900)).toBe(17);
    expect(zoomFor(7, 3000)).toBe(15);
    expect(zoomFor(5, 25_000)).toBe(13);
  });

  test("a standing: spots in the top 3, average (21 where missing), door, best and worst side", () => {
    // 3 × 3: top-3 on the north row, missing on the south row.
    const s = standingOf(3, [1, 2, 3, 5, 4, 6, null, null, null]);
    expect(s).toEqual({ top3Spots: 3, avgPosition: 9.3, doorPosition: 4, bestSide: "north", worstSide: "south" });
    expect(standingOf(3, Array(9).fill(null))).toMatchObject({ top3Spots: 0, avgPosition: 21, bestSide: null });
  });

  test("standings for everyone seen, from the order at each spot", () => {
    const all = standingsOf(1, [["a", "b"]]);
    expect(all.get("a")?.top3Spots).toBe(1);
    expect(all.get("b")?.doorPosition).toBe(2);
  });
});

describe("words", () => {
  test("keywords and questions are kept one way", () => {
    expect(normalizeTerm("  Dentist   AUSTIN ")).toBe("dentist austin");
    expect(normalizeQuestion("who is the best dentist in austin")).toBe("Who is the best dentist in austin?");
    expect(normalizeQuestion("Best dentist.")).toBe("Best dentist?");
  });

  test("a business is recognised by its name, with or without its filler words, in the order named", () => {
    const named = mentionsIn("Try Zilker Dental, or Maple and Main Dental. Smile is a word.", [
      { name: "Maple & Main Dental" },
      { name: "Zilker Dental Co." },
      { name: "Smile" },
    ]);
    expect(named.map((n) => n.name)).toEqual(["Zilker Dental Co.", "Maple & Main Dental"]);
    expect(nameForms("Smile")).toEqual([]);
  });

  test("an excerpt ends at a sentence or a word", () => {
    expect(excerptOf("Short.")).toBe("Short.");
    const long = `${"word ".repeat(80)}end.`;
    expect(excerptOf(long, 50).endsWith("…")).toBe(true);
  });
});

describe("changes over 30 days", () => {
  test("a month ago counts what's new as unchanged, so adding a keyword isn't a gain", () => {
    const now = [
      { k: "a", v: 10 },
      { k: "b", v: 7 },
    ];
    expect(
      baseline(
        now,
        [{ k: "a", v: 4 }],
        (x) => x.k,
        (x) => x.v,
      ),
    ).toEqual([4, 7]);
    expect(
      baseline(
        now,
        [],
        (x) => x.k,
        (x) => x.v,
      ),
    ).toBeNull();
    expect(
      baseline(
        now,
        [{ k: "z", v: 1 }],
        (x) => x.k,
        (x) => x.v,
      ),
    ).toBeNull();
  });

  test("weekly series carry the last reading forward and start empty", () => {
    const now = Date.UTC(2026, 10, 20);
    const s = weekly([{ at: new Date(Date.UTC(2026, 10, 3)), key: "a", value: 5 }], (xs) => xs[0]!, now);
    expect(s.values).toHaveLength(13);
    expect(s.values.at(-1)).toBe(5);
    expect(s.values[0]).toBeNull();
  });
});

describe("plays", () => {
  test("each play is its own file, says what it found when idle, and a partial one names what is left", async () => {
    const { allPlays } = await import("../src/plays");
    expect(new Set(allPlays.map((p) => p.meta.id)).size).toBe(allPlays.length);
    for (const { meta } of allPlays) {
      expect(await Bun.file(new URL(`../src/plays/${meta.id}.ts`, import.meta.url)).exists()).toBe(true);
      if (meta.status !== "built") expect(meta.remaining).toBeTruthy();
      expect(meta.idle).toBeTruthy();
    }
  });

  test("every To-do belongs to exactly one play", async () => {
    const { allPlays } = await import("../src/plays");
    const cases: [string, object, string][] = [
      ["track_keyword", { term: "plumber" }, "track-searches"],
      ["track_keyword", { term: "emergency plumber", for: "emergency" }, "emergency-keywords"],
      ["profile_change", { field: "services", for: "emergency" }, "emergency-keywords"],
      ["profile_change", { field: "services" }, "service-list"],
      ["profile_change", { field: "categories" }, "steal-categories"],
      ["profile_change", { field: "description" }, "profile-description"],
      ["track_question", { text: "who is best?" }, "track-questions"],
      ["listing", { domain: "yelp.com" }, "get-listed"],
      ["site_fix", { code: "title_missing" }, "fix-website"],
      ["post", { text: "hi" }, "google-posts"],
      ["review_replies", { unanswered: 2 }, "review-replies"],
      ["add_link", { keyword: "x" }, "internal-links"],
      ["get_link", { domain: "x.com" }, "backlink-gap"],
      ["redirect", { path: "/a" }, "broken-backlinks"],
    ];
    for (const [kind, payload, id] of cases) expect(allPlays.filter((p) => p.owns(kind, payload)).map((p) => p.meta.id)).toEqual([id]);
  });
});

describe("categories to tick", () => {
  test("no more than Google allows: a main category and 9 more", async () => {
    const { chosen } = await import("../src/todos/service");
    const have = Array.from({ length: 8 }, (_, i) => `Category ${i + 1}`);
    const payload = { field: "categories", before: have, after: [...have, "A", "B", "C"], from: { name: "Them", placeId: "p" } };
    expect(() => chosen(payload, ["A", "B", "C"])).toThrow("you can add 2 more");
    expect((chosen(payload, ["A", "B"]).after as string[]).slice(8)).toEqual(["A", "B"]);
    const full = { ...payload, before: [...have, "X", "Y"], after: [...have, "X", "Y", "A"] };
    expect(() => chosen(full, ["A"])).toThrow("already has the 10 categories");
  });
});

describe("emergency searches", () => {
  test("what reads as needing it now, and what doesn't", async () => {
    const { EMERGENCY } = await import("../src/lib/emergency");
    for (const t of [
      "emergency dentist",
      "urgent care near me",
      "24/7 plumber",
      "24 hour locksmith",
      "same day crown",
      "after hours vet",
      "dentist open now",
      "plumber tonight",
    ])
      expect(EMERGENCY.test(t)).toBe(true);
    for (const t of ["dentist austin", "teeth whitening", "dentist open saturday", "hourly rate"]) expect(EMERGENCY.test(t)).toBe(false);
  });

  test("only a yes from the owner lets emergency searches and services through", async () => {
    const { takesEmergencies, unlessEmergency } = await import("../src/lib/emergency");
    const terms = ["dentist austin", "emergency dentist austin", "same day crown"];
    const yes = { takesEmergencies: true };
    expect(takesEmergencies(yes)).toBe(true);
    expect(unlessEmergency(yes, terms, (t) => t)).toEqual(terms);
    // No, and not answered yet, are the same to every suggestion.
    for (const l of [{ takesEmergencies: false }, { takesEmergencies: null }]) {
      expect(takesEmergencies(l)).toBe(false);
      expect(unlessEmergency(l, terms, (t) => t)).toEqual(["dentist austin"]);
    }
  });

  test("setup's keyword seeds start with the emergency search only when the business takes that work", async () => {
    const { keywordSeeds } = await import("../src/onboarding/ideas");
    const focus = { categories: ["dentist"], cities: ["austin"], services: [] };
    expect(keywordSeeds(focus, 16, true)[0]).toBe("emergency dentist austin");
    expect(keywordSeeds(focus).some((s) => s.includes("emergency"))).toBe(false);
  });
});

describe("reference lists made up by a stub", () => {
  test("a stored stub list is fetched again, a stored live one is kept for the month", async () => {
    const { refreshStale } = await import("../src/catalog/fresh");
    const now = new Date();
    const get = async (stub: boolean) => {
      let saved = null as { rows: string[]; stub: boolean } | null;
      await refreshStale(
        { n: 3, newest: now, stub },
        async () => ({ rows: ["a"], stub: false }),
        async (rows, s) => void (saved = { rows, stub: s }),
      );
      return saved;
    };
    expect(await get(true)).toEqual({ rows: ["a"], stub: false });
    expect(await get(false)).toBeNull();
  });
});
