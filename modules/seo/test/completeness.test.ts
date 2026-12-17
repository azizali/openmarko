// What a complete Google Business Profile has, as plain rules over the profile Google returns.

import { describe, expect, test } from "bun:test";
import type { Profile } from "@app/integrations";
import { DESCRIPTION_MIN, profileChecks } from "../src/profile/completeness";

const full: Profile = {
  title: "Maple & Main Dental",
  primaryCategory: "Dentist",
  additionalCategories: ["Cosmetic dentist"],
  description: "x".repeat(DESCRIPTION_MIN),
  services: [{ label: "Whitening", description: "In one visit." }],
  website: "https://www.maple.test/",
  phone: "(512) 555-0100",
  hours: [{ day: "MONDAY", open: "09:00", close: "17:00", closeDay: "MONDAY" }],
  specialHours: [],
  pendingEdits: false,
};
const failing = (p: Profile, site: string | null = "maple.test") =>
  profileChecks(p, site)
    .filter((c) => !c.ok)
    .map((c) => c.id);

describe("profile checks", () => {
  test("a complete profile passes every check", () => {
    expect(failing(full)).toEqual([]);
  });

  test("an empty profile fails every check, each saying what is missing", () => {
    const empty: Profile = {
      ...full,
      primaryCategory: null,
      additionalCategories: [],
      description: null,
      services: [],
      website: null,
      phone: null,
      hours: [],
    };
    const checks = profileChecks(empty, "maple.test");
    expect(checks.every((c) => !c.ok)).toBe(true);
    expect(checks.map((c) => c.found)).toContain("There's no description.");
    expect(checks.map((c) => c.found)).toContain("No opening hours are set.");
  });

  test("a description one character short of the minimum fails", () => {
    expect(failing({ ...full, description: "x".repeat(DESCRIPTION_MIN - 1) })).toEqual(["description"]);
  });

  test("a website that isn't the Location's own fails, and www and case don't matter", () => {
    expect(failing({ ...full, website: "https://other.test/" })).toEqual(["website"]);
    expect(failing({ ...full, website: "https://WWW.Maple.test/contact" })).toEqual([]);
    expect(profileChecks({ ...full, website: "https://other.test/" }, "maple.test").find((c) => c.id === "website")!.found).toBe(
      "It links to other.test, not maple.test.",
    );
  });

  test("with no website of its own to compare, any link passes", () => {
    expect(failing({ ...full, website: "https://other.test/" }, null)).toEqual([]);
  });

  test("each failing thing says where it's fixed", () => {
    const where = Object.fromEntries(profileChecks(full, null).map((c) => [c.id, c.fix]));
    expect(where).toEqual({
      category: "google",
      more_categories: "todo",
      description: "todo",
      services: "todo",
      website: "google",
      phone: "google",
      hours: "hours",
    });
  });
});
