// What a member may set on the profile besides its hours: checked before it goes out under the business's name.

import { describe, expect, test } from "bun:test";
import { checkDescription, checkDetails, checkPhone, checkServices, checkWebsite, limits } from "../src/profile/details";

describe("website and phone", () => {
  test("a website is an address with a host; a missing scheme is added", () => {
    expect(checkWebsite("example.com")).toBe("https://example.com/");
    expect(checkWebsite(" http://example.com/book ")).toBe("http://example.com/book");
    expect(() => checkWebsite("not a url")).toThrow(/web address/);
    expect(() => checkWebsite("localhost")).toThrow(/web address/);
  });

  test("a phone number has 7 to 15 digits and only the usual punctuation", () => {
    expect(checkPhone("(512) 555-0100")).toBe("(512) 555-0100");
    expect(checkPhone("+44 20 7946 0958")).toBe("+44 20 7946 0958");
    expect(() => checkPhone("555")).toThrow(/phone number/);
    expect(() => checkPhone("call us")).toThrow(/phone number/);
    expect(() => checkPhone("1".repeat(16))).toThrow(/phone number/);
  });
});

describe("description", () => {
  test("is trimmed, at most 750 characters, and has no links", () => {
    expect(checkDescription("  We are a dentist.  ")).toBe("We are a dentist.");
    expect(() => checkDescription("x".repeat(limits.description + 1))).toThrow(/750/);
    expect(() => checkDescription("Visit https://example.com today")).toThrow(/links/);
    expect(() => checkDescription("Visit www.example.com today")).toThrow(/links/);
  });
});

describe("services", () => {
  test("names are cleaned, and need 2 to 140 characters, each service once", () => {
    expect(checkServices([{ label: "  Teeth   whitening ", description: " One visit. " }])).toEqual([
      { label: "Teeth whitening", description: "One visit." },
    ]);
    expect(() => checkServices([{ label: "x", description: "" }])).toThrow(/2 to 140/);
    expect(() =>
      checkServices([
        { label: "Whitening", description: "" },
        { label: "whitening", description: "" },
      ]),
    ).toThrow(/twice/);
    expect(() => checkServices([{ label: "Whitening", description: "x".repeat(301) }])).toThrow(/300/);
  });
});

describe("categories", () => {
  test("the main category can't also be a more category, changed or not", () => {
    expect(() => checkDetails({ additionalCategories: ["Dentist"] }, "dentist")).toThrow(/can't also/);
    expect(() => checkDetails({ primaryCategory: "Orthodontist", additionalCategories: ["orthodontist"] }, "Dentist")).toThrow(
      /can't also/,
    );
    expect(checkDetails({ primaryCategory: "Orthodontist", additionalCategories: ["Dentist"] }, "Dentist")).toEqual({
      primaryCategory: "Orthodontist",
      additionalCategories: ["Dentist"],
    });
  });

  test("more categories are cleaned, each once, up to nine", () => {
    expect(checkDetails({ additionalCategories: [" Cosmetic  dentist", "cosmetic dentist"] }, "Dentist").additionalCategories).toEqual([
      "Cosmetic dentist",
    ]);
    const ten = Array.from({ length: 10 }, (_, i) => `Category ${i}`);
    expect(() => checkDetails({ additionalCategories: ten }, "Dentist")).toThrow(/9/);
  });

  test("only what was asked for comes back", () => {
    expect(checkDetails({ phone: "(512) 555-0100" }, "Dentist")).toEqual({ phone: "(512) 555-0100" });
  });
});
