// Search Console: reading Google's names for sites, and picking the one that is a Location's website.
import { describe, expect, test } from "bun:test";
import { readProperty } from "../../integrations/src/adapters/google/search-console";
import { bestMatch, propertiesFor } from "../src/search-console/service";

describe("Search Console properties", () => {
  test("Google's names read as a domain and a kind; an unverified site can't be read", () => {
    expect(readProperty("sc-domain:Maple.test", "siteOwner")).toEqual({
      site: "sc-domain:Maple.test",
      domain: "maple.test",
      kind: "domain",
      access: "owner",
    });
    expect(readProperty("https://www.maple.test/", "siteRestrictedUser")).toMatchObject({
      domain: "maple.test",
      kind: "prefix",
      access: "restricted",
    });
    expect(readProperty("https://maple.test/", "siteUnverifiedUser")).toBeNull();
  });

  test("the website's own property: the whole domain first, then https with and without www, never another site", () => {
    const p = (site: string) => readProperty(site, "siteFullUser")!;
    const all = [p("http://maple.test/"), p("https://www.maple.test/"), p("sc-domain:other.test"), p("https://maple.test/")];
    expect(bestMatch(all, "www.maple.test")?.site).toBe("https://maple.test/");
    expect(bestMatch([...all, p("sc-domain:maple.test")], "maple.test")?.site).toBe("sc-domain:maple.test");
    expect(bestMatch([p("sc-domain:other.test")], "maple.test")).toBeNull();
    // Only the website's own are offered: another site's clicks aren't for the pages the audit crawls.
    expect(propertiesFor([...all, p("https://maple.test/blog/")], "maple.test").map((x) => x.site)).toEqual([
      "https://maple.test/",
      "https://www.maple.test/",
      "http://maple.test/",
      "https://maple.test/blog/",
    ]);
  });
});
