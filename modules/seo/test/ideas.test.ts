import { describe, expect, test } from "bun:test";
import {
  brandWords,
  isBranded,
  isRelevant,
  keywordSeeds,
  mapsTerms,
  meaningless,
  organicTerms,
  questionsFor,
  withoutPlace,
} from "../src/onboarding/ideas";

const pest = {
  categories: ["pest control service", "exterminator"],
  cities: ["austin", "round rock"],
  services: ["mice removal", "bee removal"],
};

describe("what Setup suggests", () => {
  test("seeds go beyond category + city: services, the bare words, near me", () => {
    const seeds = keywordSeeds(pest);
    expect(seeds).toContain("pest control service austin");
    expect(seeds).toContain("mice removal austin");
    expect(seeds).toContain("exterminator");
    expect(seeds).toContain("bee removal near me");
    expect(seeds).toContain("exterminator round rock");
    expect(new Set(seeds).size).toBe(seeds.length);
    expect(seeds.length).toBeLessThanOrEqual(16);
  });

  test("a cap cuts the least useful: every category keeps its first city", () => {
    const seeds = keywordSeeds(pest, 4);
    expect(seeds.slice(0, 2)).toEqual(["pest control service austin", "exterminator austin"]);
  });

  test("terms are kept when about the business, with or without a place", () => {
    expect(isRelevant("mice in attic", pest)).toBe(true);
    expect(isRelevant("bee hive removal", pest)).toBe(true);
    expect(isRelevant("plumber austin", pest)).toBe(true);
    expect(isRelevant("best pizza", pest)).toBe(false);
  });

  test("questions cover services, prices and the other places", () => {
    const q = questionsFor(pest, "Austin");
    expect(q[0]).toBe("Who is the best pest control service in Austin?");
    expect(q).toContain("How much does mice removal cost in Austin?");
    expect(q).toContain("Who is the best pest control service in round rock?");
  });

  test("Maps terms say what, not where: the grid already says where", () => {
    const geo = new Set(["austin", "tx", "round", "rock"]);
    expect(withoutPlace("exterminator austin tx", geo)).toBe("exterminator");
    const maps = mapsTerms(pest, ["mice exterminator austin", "how to get rid of bees in walls round rock tx"], geo);
    expect(maps).toContain("exterminator");
    expect(maps).toContain("mice removal near me");
    expect(maps).toContain("mice exterminator");
    expect(maps.filter((t) => /austin|round rock/.test(t))).toEqual([]);
    // A long question isn't how people search a map.
    expect(maps.some((t) => t.startsWith("how to get rid"))).toBe(false);
  });

  test("Google search terms name the place, in every city, plus the provider's long tail", () => {
    const organic = organicTerms(pest, ["how to get rid of mice in walls"]);
    expect(organic).toContain("mice removal round rock");
    expect(organic).toContain("best exterminator in austin");
    expect(organic).toContain("how to get rid of mice in walls");
  });

  test("terms that name nothing are never suggested: 'services', 'service near me', 'best company'", () => {
    expect(meaningless("services")).toBe(true);
    expect(meaningless("service near me")).toBe(true);
    expect(meaningless("best company")).toBe(true);
    expect(meaningless("pest control services")).toBe(false);
    const geo = new Set(["austin", "tx"]);
    const withVague = { ...pest, services: ["services", ...pest.services] };
    expect(mapsTerms(withVague, ["services austin tx", "services near me"], geo)).not.toContain("services");
    expect(organicTerms(withVague, ["services austin"]).filter((t) => /^services( |$)/.test(t))).toEqual([]);
  });

  test("searches for the business's own name are not keywords, typos of it included", () => {
    const fish = { categories: ["fish and chips restaurant"], cities: ["bolingbrook"], services: ["chicken wings"] };
    const brand = brandWords(["JJ Fish & Chicken", "", "jjfish.com"], fish);
    expect(brand.has("jj")).toBe(true);
    expect(brand.has("chicken")).toBe(false);
    for (const t of ["jj fish", "jnj", "jjs", "jjs chicken bolingbrook"]) expect(isBranded(t, brand)).toBe(true);
    for (const t of ["fish and chips bolingbrook", "wings near me", "chicken wings"]) expect(isBranded(t, brand)).toBe(false);
  });

  test("Google search keeps provider ideas that name a place or are a full question, not bare generic terms", () => {
    const fish = { categories: ["fish restaurant"], cities: ["bolingbrook"], services: [] };
    const organic = organicTerms(fish, ["chicken wings", "fried fish bolingbrook", "where to get fried fish near me", "wings"]);
    expect(organic).toContain("fried fish bolingbrook");
    expect(organic).toContain("where to get fried fish near me");
    expect(organic).not.toContain("chicken wings");
    expect(organic).not.toContain("wings");
  });
});
