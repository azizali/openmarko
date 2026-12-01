// Backlinks logic (backlinks/logic.ts): which websites are worth asking for a link, and where a gone page redirects.
import { describe, expect, test } from "bun:test";
import { asksFrom, isDirectory, redirectTo } from "../src/backlinks/logic";

describe("websites worth asking for a link", () => {
  const gap = [
    { domain: "kxan.com", rank: 81, linksTo: ["a.com"] },
    { domain: "austinchamber.com", rank: 62, linksTo: ["a.com", "b.com", "c.com"] },
    { domain: "yelp.com", rank: 94, linksTo: ["a.com", "b.com"] },
    { domain: "google.com", rank: 100, linksTo: ["a.com", "b.com", "c.com"] },
    { domain: "soco-austin.com", rank: 41, linksTo: ["b.com", "c.com"] },
  ];

  test("with two competitors or more, one must link to two of them; most competitors first, then the strongest", () => {
    expect(asksFrom(gap, 3).map((g) => g.domain)).toEqual(["austinchamber.com", "yelp.com", "soco-austin.com"]);
  });

  test("with one competitor, linking to it is enough", () => {
    expect(asksFrom(gap, 1).map((g) => g.domain)).toContain("kxan.com");
  });

  test("websites that link to everyone, or already suggested another way, are left out", () => {
    expect(asksFrom(gap, 3).map((g) => g.domain)).not.toContain("google.com");
    expect(asksFrom(gap, 3, new Set(["yelp.com"])).map((g) => g.domain)).not.toContain("yelp.com");
  });

  test("directories are told apart from sites to ask", () => {
    expect(isDirectory("yelp.com")).toBe(true);
    expect(isDirectory("www.bbb.org")).toBe(true);
    expect(isDirectory("austinlocaldirectory.com")).toBe(true);
    expect(isDirectory("kxan.com")).toBe(false);
  });
});

describe("where a gone page redirects", () => {
  const live = [
    { url: "https://x.com/", title: "Home", depth: 0 },
    { url: "https://x.com/services/whitening", title: "Whitening in Austin", depth: 2 },
    { url: "https://x.com/blog/post-3", title: "Teeth whitening: what to know", depth: 3 },
    { url: "https://x.com/services", title: "Services", depth: 1 },
  ];

  test("to the shallowest live page sharing a word of its address, not a deeper one sharing more", () => {
    expect(redirectTo("https://x.com/teeth-whitening-offer", live)).toBe("/services/whitening");
  });

  test("a key page comes first", () => {
    expect(redirectTo("https://x.com/teeth-whitening-offer", live, new Set(["/blog/post-3"]))).toBe("/blog/post-3");
  });

  test("with nothing alike, the home page", () => {
    expect(redirectTo("https://x.com/specials-2024", live)).toBe("/");
  });
});
