// Search data (DataForSEO), finding a business (Google Places) and the Google Business Profile: the stubs answer
// from the stub market, live calls send what the providers expect and read what they return, and connecting
// Google goes through OAuth (or a stub when the app has no OAuth client).
import { afterAll, afterEach, beforeAll, describe, expect, test } from "bun:test";
import { createTestDb, ownerSession, type Session, type TestDb } from "@app/testkit";
import { assignPlanManually, upsertPlan, usageEvents } from "@app/billing";
import { eq } from "drizzle-orm";
import {
  adapterFor,
  connect,
  disconnect,
  searchPriceUsd,
  finishOAuth,
  invoke,
  listConnections,
  readState,
  signState,
  startOAuth,
  type CollectOutput,
  type MapsQuery,
  type MapsResult,
  type PostOutput,
} from "../src";
import type { CallContext } from "../src/adapters/types";
import { retryDelay } from "../src/adapters/google/business-profile";

let t: TestDb;
let owner: Session;

beforeAll(async () => {
  t = await createTestDb();
  owner = await ownerSession(t.ctx);
  // A Plan that sells no SEO meter: search data is cost-only, so it must still go through.
  await upsertPlan(t.ctx, { id: "basic", name: "Basic", entitlements: {}, meters: [] });
  await assignPlanManually(t.ctx, owner.orgId, "basic");
  await connect(t.ctx, {
    organizationId: null,
    providerId: "dataforseo",
    target: { type: "app", id: null },
    label: "DataForSEO",
    settings: { login: "me@app.test" },
    secrets: { password: "x" },
  });
});
afterAll(() => t.teardown());

const query: MapsQuery = { keyword: "dentist austin", at: { lat: 30.2509, lng: -97.7497 }, zoom: 15, languageCode: "en", depth: 20 };

describe("search data through invoke, stub mode", () => {
  test("posting is billed to the app (recorded, never blocked by the Plan); collecting is free", async () => {
    const posted = await invoke<PostOutput<MapsResult>>(t.ctx, owner.orgId, "search.maps", {
      op: "post",
      queue: "standard",
      pingbackUrl: null,
      queries: [{ tag: "a", query }],
    });
    expect(posted.output.posted).toHaveLength(1);
    expect(posted.output.posted[0]!.costMicros).toBe(600);

    const collected = await invoke<CollectOutput<MapsResult>>(t.ctx, owner.orgId, "search.maps", {
      op: "collect",
      tasks: [{ externalId: posted.output.posted[0]!.externalId, query }],
    });
    const first = collected.output.collected[0]!;
    expect(first.status).toBe("ready");
    if (first.status !== "ready") return;
    expect(first.result.items.length).toBe(12);
    expect(first.result.items[0]).toMatchObject({ position: 1, placeId: expect.stringMatching(/^stub_place_/) });

    const usage = await t.ctx.db.select().from(usageEvents).where(eq(usageEvents.organizationId, owner.orgId));
    expect(usage).toHaveLength(1);
    expect(usage[0]).toMatchObject({ meter: "seo.requests", quantity: 1, costMicros: 600 });
  });

  test("the same question gives the same answer within a week", async () => {
    const a = adapterFor("dataforseo")!;
    const c = stubCtx();
    const run = async () =>
      ((await a.call("search.maps", { op: "collect", tasks: [{ externalId: "x", query }] }, c)).output as CollectOutput<MapsResult>)
        .collected[0];
    expect(await run()).toEqual(await run());
  });

  test("keyword volumes and ideas", async () => {
    const vol = await invoke<{ metrics: { term: string; monthlySearches: number }[] }>(t.ctx, owner.orgId, "search.keywords", {
      op: "volume",
      terms: ["Dentist Austin", "dentist austin"],
      countryCode: "US",
      languageCode: "en",
    });
    expect(vol.output.metrics).toHaveLength(1);
    expect(vol.output.metrics[0]!.monthlySearches).toBeGreaterThan(0);
    const ideas = await invoke<{ ideas: { term: string }[] }>(t.ctx, owner.orgId, "search.keywords", {
      op: "ideas",
      domain: "mapleandmaindental.com",
      seeds: ["dentist austin"],
      countryCode: "US",
      languageCode: "en",
      limit: 20,
    });
    expect(ideas.output.ideas.map((i) => i.term)).toContain("dentist austin");
  });
});

const realFetch = globalThis.fetch;
let seen: { url: string; init: RequestInit }[] = [];
afterEach(() => {
  globalThis.fetch = realFetch;
  seen = [];
});
/** Answers each fetch with the next response, and records what was asked. */
function fakeFetch(...responses: unknown[]) {
  globalThis.fetch = (async (url: string, init: RequestInit) => {
    seen.push({ url: String(url), init });
    return Response.json(responses.shift() ?? {});
  }) as typeof fetch;
}
const stubCtx = (): CallContext => ({
  mode: "stub",
  provider: "dataforseo",
  externalId: null,
  secrets: async () => ({}),
  settings: {},
  accessToken: async () => "",
});
const liveCtx = (
  provider: CallContext["provider"],
  secrets: Record<string, string>,
  settings: Record<string, string> = {},
): CallContext => ({
  mode: "live",
  provider,
  externalId: null,
  secrets: async () => secrets,
  settings,
  accessToken: async () => "token-1",
});

describe("DataForSEO, live", () => {
  test("posts Maps tasks with the spot, zoom and pingback, and reads the task ids and costs", async () => {
    fakeFetch({
      status_code: 20000,
      status_message: "Ok.",
      tasks: [{ id: "t-1", status_code: 20100, status_message: "Task Created.", cost: 0.0006, data: { tag: "a" } }],
    });
    const out = await adapterFor("dataforseo")!.call(
      "search.maps",
      { op: "post", queue: "priority", pingbackUrl: "https://api.test/ready?id={id}", queries: [{ tag: "a", query }] },
      liveCtx("dataforseo", { password: "p" }, { login: "l" }),
    );
    expect(out.output).toEqual({ posted: [{ tag: "a", externalId: "serp/google/maps|t-1", costMicros: 600 }] });
    expect(seen[0]!.url).toBe("https://api.dataforseo.com/v3/serp/google/maps/task_post");
    expect((seen[0]!.init.headers as Record<string, string>).authorization).toBe(`Basic ${btoa("l:p")}`);
    const [body] = JSON.parse(String(seen[0]!.init.body));
    expect(body).toMatchObject({
      keyword: "dentist austin",
      location_coordinate: "30.2509000,-97.7497000,15z",
      priority: 2,
      pingback_url: "https://api.test/ready?id=$id",
      search_places: false,
    });
  });

  test("posts Google search tasks asking DataForSEO to repair a poisoned page and unwrap Google's links", async () => {
    fakeFetch({
      status_code: 20000,
      status_message: "Ok.",
      tasks: [{ id: "t-1", status_code: 20100, status_message: "Task Created.", cost: 0.0012, data: { tag: "a" } }],
    });
    await adapterFor("dataforseo")!.call(
      "search.organic",
      {
        op: "post",
        queue: "standard",
        queries: [{ tag: "a", query: { keyword: "dentist austin", at: query.at, languageCode: "en", depth: 100 } }],
      },
      liveCtx("dataforseo", { password: "p" }, { login: "l" }),
    );
    expect(seen[0]!.url).toBe("https://api.dataforseo.com/v3/serp/google/organic/task_post");
    const [body] = JSON.parse(String(seen[0]!.init.body));
    expect(body).toMatchObject({
      keyword: "dentist austin",
      location_coordinate: "30.2509000,-97.7497000,1000",
      depth: 100,
      resolve_poisoned_results: true,
      resolve_goto_urls: true,
    });
  });

  test("prices a request as it's sent, matching what DataForSEO charged", () => {
    const at = (usd: number) => Math.round(usd * 1_000_000);
    // Charged on the priority queue: Maps at 20 places, Google search at 100 results with its AI Overview (before the
    // poisoned-page check, one page more), a Google AI Overview question.
    expect(at(searchPriceUsd("maps", { depth: 20 }, true))).toBe(1200);
    expect(at(searchPriceUsd("organic", { depth: 100 }, true))).toBe(13200 + 1200);
    expect(at(searchPriceUsd("ai", { engine: "google_ai" }, true))).toBe(2400);
    expect(at(searchPriceUsd("ai", { engine: "chatgpt" }, true))).toBe(1200);
    expect(at(searchPriceUsd("organic", { depth: 100 }, false))).toBe(7200);
  });

  test("reads a business's profile: every category, attributes, and what customers mention", async () => {
    fakeFetch({
      status_code: 20000,
      cost: 0.0054,
      tasks: [
        {
          id: "t-1",
          status_code: 20000,
          result: [
            {
              items: [
                {
                  category: "Dentist",
                  additional_categories: ["Cosmetic dentist", "Emergency dental service"],
                  description: "A family practice.",
                  attributes: { available_attributes: { accessibility: ["Wheelchair accessible entrance"] } },
                  place_topics: { whitening: 12, "front desk": 40 },
                  people_also_search: [{ title: "Bright Smile Austin" }],
                },
              ],
            },
          ],
        },
      ],
    });
    const out = await adapterFor("dataforseo")!.call(
      "places.details",
      { placeId: "ChIJ9", name: "Maple & Main Dental", languageCode: "en", countryCode: "US" },
      liveCtx("dataforseo", { password: "p" }, { login: "l" }),
    );
    expect(seen[0]!.url).toBe("https://api.dataforseo.com/v3/business_data/google/my_business_info/live");
    expect(JSON.parse(String(seen[0]!.init.body))[0].keyword).toBe("place_id:ChIJ9");
    expect(out.costMicros).toBe(5400);
    expect(out.output.details).toMatchObject({
      primaryCategory: "Dentist",
      categories: ["Dentist", "Cosmetic dentist", "Emergency dental service"],
      attributes: ["Wheelchair accessible entrance"],
      topics: [
        { term: "front desk", mentions: 40 },
        { term: "whitening", mentions: 12 },
      ],
    });
  });

  test("reads a real My Business Info response: no additional categories, attributes or neighbours", async () => {
    // Recorded from DataForSEO (trimmed): a profile with one category and nulls where it lists nothing.
    fakeFetch({
      status_code: 20000,
      cost: 0.0054,
      tasks: [
        {
          id: "t",
          status_code: 20000,
          result: [
            {
              items_count: 1,
              items: [
                {
                  type: "google_business_info",
                  title: "United States Pest Service, LLC",
                  description: "Family-owned pest control in Middletown, NY.",
                  category: "Pest control service",
                  category_ids: null,
                  additional_categories: null,
                  attributes: null,
                  people_also_search: null,
                  place_topics: { "wasp nest removal": 10, "knowledgeable staff": 59, "mice issues": 2 },
                },
              ],
            },
          ],
        },
      ],
    });
    const out = await adapterFor("dataforseo")!.call(
      "places.details",
      { placeId: "ChIJ4Q__zxAzw4kRFzlUmIncf3g", name: "United States Pest Service, LLC", languageCode: "en", countryCode: "US" },
      liveCtx("dataforseo", { password: "p" }, { login: "l" }),
    );
    expect(out.output.details).toEqual({
      primaryCategory: "Pest control service",
      categories: ["Pest control service"],
      description: "Family-owned pest control in Middletown, NY.",
      attributes: [],
      topics: [
        { term: "knowledgeable staff", mentions: 59 },
        { term: "wasp nest removal", mentions: 10 },
        { term: "mice issues", mentions: 2 },
      ],
      questions: [],
      nearby: [],
    });
  });

  test("reads Google's category list: ids shown as Google shows them", async () => {
    // Recorded from DataForSEO (trimmed): one entry per category, named by id.
    fakeFetch({
      status_code: 20000,
      cost: 0,
      tasks: [
        {
          id: "t",
          status_code: 20000,
          result: [
            { category_name: "restaurant", business_count: 6591762 },
            { category_name: "pest_control_service", business_count: 120000 },
            { category_name: "pest_control_service", business_count: 1 },
          ],
        },
      ],
    });
    const out = await adapterFor("dataforseo")!.call(
      "places.details",
      { op: "categories" },
      liveCtx("dataforseo", { password: "p" }, { login: "l" }),
    );
    expect(seen[0]!.url).toBe("https://api.dataforseo.com/v3/business_data/business_listings/categories");
    expect(out.output).toEqual({
      categories: [
        { name: "Restaurant", businesses: 6591762 },
        { name: "Pest control service", businesses: 120000 },
      ],
    });
    expect(out.costMicros).toBe(0);
  });

  test("reads the places Google can search from in a country, each with its own code", async () => {
    // Recorded from DataForSEO (trimmed): two towns of one name, told apart by the code and the state in the path.
    fakeFetch({
      status_code: 20000,
      cost: 0,
      tasks: [
        {
          id: "t",
          status_code: 20000,
          result: [
            { location_code: 1016154, location_name: "Springfield,Illinois,United States", location_type: "City" },
            { location_code: 1018511, location_name: "Springfield,Missouri,United States", location_type: "City" },
            { location_code: 21176, location_name: "Texas,United States", location_type: "State" },
          ],
        },
      ],
    });
    const out = await adapterFor("dataforseo")!.call(
      "places.details",
      { op: "locations", countryCode: "US" },
      liveCtx("dataforseo", { password: "p" }, { login: "l" }),
    );
    expect(seen[0]!.url).toBe("https://api.dataforseo.com/v3/serp/google/locations/us");
    expect(out.output).toEqual({
      locations: [
        { code: 1016154, name: "Springfield,Illinois,United States", type: "City" },
        { code: 1018511, name: "Springfield,Missouri,United States", type: "City" },
        { code: 21176, name: "Texas,United States", type: "State" },
      ],
    });
    expect(out.costMicros).toBe(0);
  });

  test("collects a Maps result, a pending task and a failed one", async () => {
    fakeFetch(
      {
        status_code: 20000,
        tasks: [
          {
            id: "t-1",
            status_code: 20000,
            result: [
              {
                items: [
                  {
                    type: "maps_search",
                    rank_group: 1,
                    title: "Bright Smile Austin",
                    domain: "www.brightsmileaustin.com",
                    category: "Dentist",
                    additional_categories: ["Teeth whitening service"],
                    place_id: "ChIJ1",
                    cid: "123",
                    rating: { value: 4.9, votes_count: 538 },
                    is_claimed: true,
                    latitude: 30.25,
                    longitude: -97.76,
                  },
                  { type: "maps_paid_item", title: "Ad" },
                ],
              },
            ],
          },
        ],
      },
      { status_code: 20000, tasks: [{ id: "t-2", status_code: 40602, status_message: "Task In Queue." }] },
      { status_code: 20000, tasks: [{ id: "t-3", status_code: 40400, status_message: "Not Found." }] },
    );
    const out = (
      await adapterFor("dataforseo")!.call(
        "search.maps",
        {
          op: "collect",
          tasks: ["t-1", "t-2", "t-3"].map((id) => ({ externalId: `serp/google/maps|${id}`, query })),
        },
        liveCtx("dataforseo", { password: "p" }, { login: "l" }),
      )
    ).output as CollectOutput<MapsResult>;
    expect(out.collected.map((c) => c.status)).toEqual(["ready", "pending", "failed"]);
    const ready = out.collected[0]!;
    if (ready.status !== "ready") throw new Error("not ready");
    expect(ready.result.items).toEqual([
      expect.objectContaining({
        position: 1,
        name: "Bright Smile Austin",
        domain: "brightsmileaustin.com",
        categories: ["Dentist", "Teeth whitening service"],
        rating: 4.9,
        reviewCount: 538,
        placeId: "ChIJ1",
      }),
    ]);
  });

  test("reads Google search: positions, map pack, AI Overview citations and People also ask", async () => {
    fakeFetch({
      status_code: 20000,
      tasks: [
        {
          id: "t",
          status_code: 20000,
          result: [
            {
              items: [
                { type: "local_pack", title: "x" },
                { type: "ai_overview", items: [{ text: "Dentists…", references: [{ domain: "yelp.com", url: "https://yelp.com/a" }] }] },
                { type: "organic", rank_group: 1, domain: "www.yelp.com", url: "https://www.yelp.com/a", title: "Best" },
                { type: "people_also_ask", items: [{ title: "How much is a cleaning?" }] },
              ],
            },
          ],
        },
      ],
    });
    const out = (
      await adapterFor("dataforseo")!.call(
        "search.organic",
        { op: "collect", tasks: [{ externalId: "serp/google/organic|t", query: { ...query, depth: 10 } }] },
        liveCtx("dataforseo", { password: "p" }, { login: "l" }),
      )
    ).output as CollectOutput<unknown>;
    expect(out.collected[0]).toEqual({
      externalId: "serp/google/organic|t",
      status: "ready",
      result: {
        items: [{ position: 1, domain: "yelp.com", url: "https://www.yelp.com/a", title: "Best" }],
        mapPack: true,
        aiOverview: { shown: true, citedDomains: ["yelp.com"] },
        peopleAlsoAsk: ["How much is a cleaning?"],
      },
    });
  });

  test("reads the real site behind Google's redirect links, not google.com", async () => {
    const goto = "https://google.com/goto?url=CAES&gsessionid=x";
    fakeFetch({
      status_code: 20000,
      tasks: [
        {
          id: "t",
          status_code: 20000,
          result: [
            {
              items: [
                {
                  type: "ai_overview",
                  references: [
                    { domain: "google.com", url: goto, source: "WildlifeRemoval.com" },
                    { domain: "google.com", url: goto, source: "Yelp" },
                    { domain: "www.google.com", url: "https://www.google.com/searchviewer/10?svid=C", source: "Google" },
                  ],
                },
                {
                  type: "organic",
                  rank_group: 1,
                  domain: "google.com",
                  url: goto,
                  breadcrumb: "https://www.pestrol.com › middletown-ny",
                  title: "Pestrol",
                },
                { type: "organic", rank_group: 2, domain: "google.com", url: goto, title: "No breadcrumb" },
              ],
            },
          ],
        },
      ],
    });
    const out = (
      await adapterFor("dataforseo")!.call(
        "search.organic",
        { op: "collect", tasks: [{ externalId: "serp/google/organic|t", query: { ...query, depth: 10 } }] },
        liveCtx("dataforseo", { password: "p" }, { login: "l" }),
      )
    ).output as CollectOutput<unknown>;
    const result = (out.collected[0] as { result: { items: unknown[]; aiOverview: unknown } }).result;
    expect(result.items).toEqual([{ position: 1, domain: "pestrol.com", url: "https://www.pestrol.com", title: "Pestrol" }]);
    expect(result.aiOverview).toEqual({ shown: true, citedDomains: ["wildliferemoval.com"] });
  });
});

describe("Google Places", () => {
  test("live: a text search becomes candidates with country, city and time zone", async () => {
    fakeFetch({
      places: [
        {
          id: "ChIJ9",
          displayName: { text: "Maple & Main Dental" },
          formattedAddress: "1204 S Congress Ave, Austin, TX 78704, USA",
          location: { latitude: 30.25, longitude: -97.75 },
          websiteUri: "https://mapleandmaindental.com/",
          addressComponents: [
            { shortText: "US", types: ["country"] },
            { longText: "Austin", types: ["locality"] },
          ],
          timeZone: { id: "America/Chicago" },
        },
      ],
    });
    const out = await adapterFor("google_places")!.call(
      "places.find",
      { query: "maple main dental" },
      liveCtx("google_places", { apiKey: "k" }),
    );
    expect(out.output).toEqual({
      places: [
        expect.objectContaining({
          placeId: "ChIJ9",
          name: "Maple & Main Dental",
          countryCode: "US",
          city: "Austin",
          timezone: "America/Chicago",
        }),
      ],
    });
    expect((seen[0]!.init.headers as Record<string, string>)["x-goog-api-key"]).toBe("k");
  });

  test("live: keeps a multi-word category and a multi-word city whole, and shows the category Google gives", async () => {
    fakeFetch({
      places: [
        {
          id: "ChIJ1",
          displayName: { text: "Bay Pest Control" },
          location: { latitude: 37.77, longitude: -122.41 },
          primaryTypeDisplayName: { text: "Pest control service" },
          addressComponents: [
            { shortText: "US", types: ["country"] },
            { longText: "San Francisco", types: ["locality"] },
          ],
        },
        // Google's own type list is short: a business it has no type for comes back as plain "Service".
        {
          id: "ChIJ2",
          displayName: { text: "Other Pest Co" },
          location: { latitude: 1, longitude: 1 },
          primaryTypeDisplayName: { text: "Service" },
        },
      ],
    });
    const out = await adapterFor("google_places")!.call(
      "places.find",
      { query: "bay pest control" },
      liveCtx("google_places", { apiKey: "k" }),
    );
    const found = (out.output as { places: { category: string; city: string | null }[] }).places;
    expect(found[0]).toMatchObject({ category: "Pest control service", city: "San Francisco" });
    expect(found[1]!.category).toBe("Service");
  });

  test("stub: offers the stub market's businesses, matching the name first", async () => {
    const out = await adapterFor("google_places")!.call(
      "places.find",
      { query: "Bright Smile" },
      { ...stubCtx(), provider: "google_places" },
    );
    expect((out.output as { places: { name: string }[] }).places[0]!.name).toBe("Bright Smile Austin");
  });
});

describe("Google Business Profile", () => {
  test("live: reads a profile with a bearer token", async () => {
    fakeFetch({
      title: "Maple & Main Dental",
      categories: { primaryCategory: { displayName: "Dentist" }, additionalCategories: [{ displayName: "Cosmetic dentist" }] },
      profile: { description: "A family practice." },
      regularHours: { periods: [{ openDay: "MONDAY", openTime: { hours: 9 }, closeDay: "MONDAY", closeTime: { hours: 17 } }] },
      serviceItems: [
        { structuredServiceItem: { serviceTypeId: "job_type_id:cleaning" } },
        { freeFormServiceItem: { category: "categories/gcid:dentist", label: { displayName: "Whitening", description: "In one visit." } } },
      ],
    });
    const out = await adapterFor("google_business")!.call(
      "profile.manage",
      { op: "read", location: "accounts/1/locations/2" },
      liveCtx("google_business", {}),
    );
    expect(out.output).toEqual({
      profile: {
        title: "Maple & Main Dental",
        primaryCategory: "Dentist",
        additionalCategories: ["Cosmetic dentist"],
        description: "A family practice.",
        services: [{ label: "Whitening", description: "In one visit." }],
        website: null,
        phone: null,
        hours: [{ day: "MONDAY", open: "09:00", close: "17:00", closeDay: "MONDAY" }],
        specialHours: [],
        pendingEdits: false,
      },
    });
    expect(seen[0]!.url).toStartWith("https://mybusinessbusinessinformation.googleapis.com/v1/locations/2?readMask=");
    expect((seen[0]!.init.headers as Record<string, string>).authorization).toBe("Bearer token-1");
  });

  test("live: a services change keeps Google's own service types and writes ours under the main category", async () => {
    fakeFetch({
      categories: { primaryCategory: { name: "categories/gcid:dentist" } },
      serviceItems: [{ structuredServiceItem: { serviceTypeId: "job_type_id:cleaning" } }],
    });
    await adapterFor("google_business")!.call(
      "profile.manage",
      { op: "update", location: "accounts/1/locations/2", change: { services: [{ label: "Whitening", description: "In one visit." }] } },
      liveCtx("google_business", {}),
    );
    const patch = seen.find((x) => x.init.method === "PATCH")!;
    expect(patch.url).toContain("updateMask=serviceItems");
    expect(JSON.parse(patch.init.body as string).serviceItems).toEqual([
      { structuredServiceItem: { serviceTypeId: "job_type_id:cleaning" } },
      { freeFormServiceItem: { category: "categories/gcid:dentist", label: { displayName: "Whitening", description: "In one visit." } } },
    ]);
  });

  test("live: daily performance adds mobile and desktop impressions together, and keeps the mobile part", async () => {
    const v = (value: string) => ({ date: { year: 2026, month: 11, day: 1 }, value });
    fakeFetch({
      multiDailyMetricTimeSeries: [
        {
          dailyMetricTimeSeries: [
            { dailyMetric: "CALL_CLICKS", timeSeries: { datedValues: [v("3")] } },
            { dailyMetric: "BUSINESS_IMPRESSIONS_MOBILE_MAPS", timeSeries: { datedValues: [v("40")] } },
            { dailyMetric: "BUSINESS_IMPRESSIONS_DESKTOP_MAPS", timeSeries: { datedValues: [v("10")] } },
            { dailyMetric: "BUSINESS_CONVERSATIONS", timeSeries: { datedValues: [v("2")] } },
            { dailyMetric: "BUSINESS_BOOKINGS", timeSeries: { datedValues: [v("1")] } },
          ],
        },
      ],
    });
    const out = await adapterFor("google_business")!.call(
      "profile.manage",
      { op: "performance", location: "accounts/1/locations/2", from: "2026-11-01", to: "2026-11-01" },
      liveCtx("google_business", {}),
    );
    expect(out.output).toEqual({
      days: [
        {
          day: "2026-11-01",
          calls: 3,
          websiteClicks: 0,
          directionRequests: 0,
          messages: 2,
          bookings: 1,
          impressionsMaps: 50,
          impressionsSearch: 0,
          impressionsMapsMobile: 40,
          impressionsSearchMobile: 0,
        },
      ],
    });
  });
});

describe("Google Search Console", () => {
  test("live: lists the sites the account can read, leaving out unverified ones", async () => {
    fakeFetch({
      siteEntry: [
        { siteUrl: "sc-domain:maple.test", permissionLevel: "siteOwner" },
        { siteUrl: "https://www.other.test/", permissionLevel: "siteFullUser" },
        { siteUrl: "https://pending.test/", permissionLevel: "siteUnverifiedUser" },
      ],
    });
    const out = await adapterFor("google_search_console")!.call("site.searches", { op: "sites" }, liveCtx("google_search_console", {}));
    expect(out.output).toEqual({
      sites: [
        { site: "sc-domain:maple.test", domain: "maple.test", kind: "domain", access: "owner" },
        { site: "https://www.other.test/", domain: "other.test", kind: "prefix", access: "full" },
      ],
    });
    expect(seen[0]!.url).toBe("https://www.googleapis.com/webmasters/v3/sites");
    expect((seen[0]!.init.headers as Record<string, string>).authorization).toBe("Bearer token-1");
  });

  test("live: reads clicks by page and by page and search for the range, with the site's name escaped", async () => {
    fakeFetch(
      { rows: [{ keys: ["https://maple.test/blog/a"], clicks: 12, impressions: 340, ctr: 0.035, position: 7.46 }] },
      { rows: [{ keys: ["https://maple.test/blog/a", "teeth whitening"], clicks: 9, impressions: 200, ctr: 0.045, position: 6.04 }] },
    );
    const range = { site: "sc-domain:maple.test", from: "2026-11-03", to: "2026-11-30" };
    const ctx = liveCtx("google_search_console", {});
    const pages = await adapterFor("google_search_console")!.call("site.searches", { op: "pages", ...range }, ctx);
    const queries = await adapterFor("google_search_console")!.call("site.searches", { op: "queries", ...range, limit: 5000 }, ctx);
    expect(pages.output).toEqual({ pages: [{ url: "https://maple.test/blog/a", clicks: 12, impressions: 340, position: 7.5 }] });
    expect(queries.output).toEqual({
      queries: [{ url: "https://maple.test/blog/a", query: "teeth whitening", clicks: 9, impressions: 200, position: 6 }],
    });
    expect(seen[0]!.url).toBe("https://www.googleapis.com/webmasters/v3/sites/sc-domain%3Amaple.test/searchAnalytics/query");
    expect(JSON.parse(seen[0]!.init.body as string)).toEqual({
      startDate: "2026-11-03",
      endDate: "2026-11-30",
      dimensions: ["page"],
      type: "web",
      rowLimit: 25000,
      startRow: 0,
    });
    expect(JSON.parse(seen[1]!.init.body as string)).toMatchObject({ dimensions: ["page", "query"], rowLimit: 5000 });
  });

  test("live: a refusal says what to do: connect again, or an account that can read the site", async () => {
    const refuse = (status: number) =>
      (globalThis.fetch = (async () => Response.json({ error: { message: "no" } }, { status })) as unknown as typeof fetch);
    const call = () => adapterFor("google_search_console")!.call("site.searches", { op: "sites" }, liveCtx("google_search_console", {}));
    refuse(401);
    await expect(call()).rejects.toThrow("connect Search Console again");
    refuse(403);
    await expect(call()).rejects.toThrow("can't read that site");
  });
});

describe("Google Business Profile opening hours", () => {
  test("live: reads the week and one-off dates, a period over several dates one date at a time, and drops dates gone by", async () => {
    const day = (y: number, m: number, d: number) => ({ year: y, month: m, day: d });
    fakeFetch({
      title: "A",
      regularHours: {
        periods: [
          { openDay: "FRIDAY", openTime: { hours: 18 }, closeDay: "SATURDAY", closeTime: { hours: 2, minutes: 30 } },
          { openDay: "NOPE", closeDay: "MONDAY" },
        ],
      },
      specialHours: {
        specialHourPeriods: [
          { startDate: day(2020, 1, 1), closed: true },
          { startDate: day(2999, 12, 24), endDate: day(2999, 12, 25), closed: true },
          { startDate: day(2999, 12, 31), openTime: { hours: 9 }, closeTime: { hours: 13, minutes: 30 } },
        ],
      },
    });
    const out = await adapterFor("google_business")!.call(
      "profile.manage",
      { op: "read", location: "accounts/1/locations/2" },
      liveCtx("google_business", {}),
    );
    const { hours, specialHours } = (out.output as { profile: { hours: unknown; specialHours: unknown } }).profile;
    expect(hours).toEqual([{ day: "FRIDAY", open: "18:00", close: "02:30", closeDay: "SATURDAY" }]);
    expect(specialHours).toEqual([
      { date: "2999-12-24", closed: true, open: null, close: null },
      { date: "2999-12-25", closed: true, open: null, close: null },
      { date: "2999-12-31", closed: false, open: "09:00", close: "13:30" },
    ]);
  });

  test("live: a change sends the whole week and the dates, each with its mask", async () => {
    fakeFetch({});
    await adapterFor("google_business")!.call(
      "profile.manage",
      {
        op: "update",
        location: "accounts/1/locations/2",
        change: {
          hours: [{ day: "MONDAY", open: "09:00", close: "24:00", closeDay: "MONDAY" }],
          specialHours: [
            { date: "2026-12-25", closed: true, open: null, close: null },
            { date: "2026-12-24", closed: false, open: "09:00", close: "13:30" },
          ],
        },
      },
      liveCtx("google_business", {}),
    );
    const patch = seen.find((x) => x.init.method === "PATCH")!;
    expect(patch.url).toContain("updateMask=regularHours,specialHours");
    const body = JSON.parse(patch.init.body as string);
    expect(body.regularHours.periods).toEqual([
      { openDay: "MONDAY", openTime: { hours: 9, minutes: 0 }, closeDay: "MONDAY", closeTime: { hours: 24, minutes: 0 } },
    ]);
    expect(body.specialHours.specialHourPeriods).toEqual([
      { startDate: { year: 2026, month: 12, day: 25 }, endDate: { year: 2026, month: 12, day: 25 }, closed: true },
      {
        startDate: { year: 2026, month: 12, day: 24 },
        endDate: { year: 2026, month: 12, day: 24 },
        closed: false,
        openTime: { hours: 9, minutes: 0 },
        closeTime: { hours: 13, minutes: 30 },
      },
    ]);
  });

  test("the stub reads back the hours it was given", async () => {
    const a = adapterFor("google_business")!;
    const ctx = { ...stubCtx(), provider: "google_business" as const };
    const { locations } = (await a.call("profile.manage", { op: "locations" }, ctx)).output as { locations: { name: string }[] };
    const location = locations[0]!.name;
    const hours = [{ day: "SUNDAY" as const, open: "10:00", close: "14:00", closeDay: "SUNDAY" as const }];
    await a.call("profile.manage", { op: "update", location, change: { hours } }, ctx);
    const read = (await a.call("profile.manage", { op: "read", location }, ctx)).output as { profile: { hours: unknown } };
    expect(read.profile.hours).toEqual(hours);
  });
});

describe("Google Business Profile details", () => {
  test("live: more categories are sent by id only, without repeating the main category", async () => {
    fakeFetch(
      {
        categories: {
          primaryCategory: { name: "categories/gcid:dentist", displayName: "Dentist", serviceTypes: [{ serviceTypeId: "x" }] },
        },
      },
      { categories: [{ name: "categories/gcid:cosmetic", displayName: "Cosmetic dentist" }] },
      { categories: [{ name: "categories/gcid:dentist", displayName: "Dentist" }] },
      {},
    );
    await adapterFor("google_business")!.call(
      "profile.manage",
      { op: "update", location: "accounts/1/locations/2", change: { additionalCategories: ["Cosmetic dentist", "Dentist"] } },
      liveCtx("google_business", {}),
    );
    const patch = seen.find((x) => x.init.method === "PATCH")!;
    expect(JSON.parse(patch.init.body as string)).toEqual({
      categories: {
        primaryCategory: { name: "categories/gcid:dentist" },
        additionalCategories: [{ name: "categories/gcid:cosmetic" }],
      },
    });
  });

  test("live: a category with several words is looked up by its first word, reading on until the full name appears", async () => {
    fakeFetch(
      { categories: { primaryCategory: { name: "categories/gcid:restaurant" } } },
      { categories: [{ name: "categories/gcid:halal_deli", displayName: "Halal deli" }], nextPageToken: "p2" },
      { categories: [{ name: "categories/gcid:halal_restaurant", displayName: "Halal restaurant" }] },
      {},
    );
    await adapterFor("google_business")!.call(
      "profile.manage",
      { op: "update", location: "accounts/1/locations/2", change: { additionalCategories: ["Halal restaurant"] } },
      liveCtx("google_business", {}),
    );
    expect(seen[1]!.url).toContain(`filter=${encodeURIComponent("displayName=Halal")}`);
    expect(seen[2]!.url).toContain("pageToken=p2");
    expect(JSON.parse(seen.find((x) => x.init.method === "PATCH")!.init.body as string).categories.additionalCategories).toEqual([
      { name: "categories/gcid:halal_restaurant" },
    ]);
  });

  test("live: a main category change keeps the more categories and the extra phone numbers, and sends the website", async () => {
    fakeFetch(
      {
        categories: {
          primaryCategory: { name: "categories/gcid:dentist" },
          additionalCategories: [{ name: "categories/gcid:cosmetic", displayName: "Cosmetic dentist" }],
        },
      },
      { categories: [{ name: "categories/gcid:orthodontist", displayName: "Orthodontist" }] },
      { phoneNumbers: { primaryPhone: "(512) 555-0100", additionalPhones: ["(512) 555-0111"] } },
      {},
    );
    await adapterFor("google_business")!.call(
      "profile.manage",
      {
        op: "update",
        location: "accounts/1/locations/2",
        change: { primaryCategory: "Orthodontist", website: "https://maple.test/", phone: "(512) 555-0199" },
      },
      liveCtx("google_business", {}),
    );
    const patch = seen.find((x) => x.init.method === "PATCH")!;
    expect(patch.url).toContain("updateMask=categories,websiteUri,phoneNumbers");
    expect(JSON.parse(patch.init.body as string)).toEqual({
      categories: {
        primaryCategory: { name: "categories/gcid:orthodontist" },
        additionalCategories: [{ name: "categories/gcid:cosmetic" }],
      },
      websiteUri: "https://maple.test/",
      phoneNumbers: { primaryPhone: "(512) 555-0199", additionalPhones: ["(512) 555-0111"] },
    });
  });

  test("live: a change Google is holding for review is read as pending", async () => {
    fakeFetch({ title: "A", metadata: { hasPendingEdits: true } });
    const out = await adapterFor("google_business")!.call(
      "profile.manage",
      { op: "read", location: "accounts/1/locations/2" },
      liveCtx("google_business", {}),
    );
    expect((out.output as { profile: { pendingEdits: boolean } }).profile.pendingEdits).toBe(true);
    expect(seen[0]!.url).toContain("metadata");
  });
});

describe("Google Business Profile errors and pages", () => {
  const answers = (...rs: { status: number; body: unknown }[]) => {
    globalThis.fetch = (async (url: string, init: RequestInit) => {
      seen.push({ url: String(url), init });
      const r = rs.shift() ?? { status: 200, body: {} };
      return Response.json(r.body, { status: r.status });
    }) as typeof fetch;
  };
  const read = () =>
    adapterFor("google_business")!.call(
      "profile.manage",
      { op: "read", location: "accounts/1/locations/2" },
      liveCtx("google_business", {}),
    );

  test("reviews: a page at a time with the next page's token, stars, replies and Google's totals; a reply is put and taken down", async () => {
    answers(
      {
        status: 200,
        body: {
          averageRating: 4.6,
          totalReviewCount: 312,
          nextPageToken: "p2",
          reviews: [
            {
              name: "accounts/1/locations/2/reviews/r1",
              reviewer: { displayName: "Priya N." },
              starRating: "FIVE",
              comment: " Great! ",
              createTime: "2026-11-30T10:00:00Z",
              updateTime: "2026-12-01T09:00:00Z",
              reviewReply: { comment: "Thanks", updateTime: "2026-12-01T10:00:00Z" },
            },
            { name: "accounts/1/locations/2/reviews/r3", starRating: "STAR_RATING_UNSPECIFIED", createTime: "2026-11-28T10:00:00Z" },
          ],
        },
      },
      {
        status: 200,
        body: {
          reviews: [
            {
              name: "accounts/1/locations/2/reviews/r2",
              reviewer: { isAnonymous: true },
              starRating: "ONE",
              createTime: "2026-11-29T10:00:00Z",
            },
          ],
        },
      },
      { status: 200, body: {} },
      { status: 200, body: {} },
    );
    const call = (input: object) => adapterFor("google_business")!.call("profile.manage", input, liveCtx("google_business", {}));
    expect((await call({ op: "reviews", location: "accounts/1/locations/2" })).output).toEqual({
      average: 4.6,
      total: 312,
      next: "p2",
      reviews: [
        {
          name: "accounts/1/locations/2/reviews/r1",
          reviewer: "Priya N.",
          anonymous: false,
          stars: 5,
          comment: "Great!",
          createdAt: "2026-11-30T10:00:00Z",
          updatedAt: "2026-12-01T09:00:00Z",
          reply: { comment: "Thanks", updatedAt: "2026-12-01T10:00:00Z" },
        },
      ],
    });
    expect(seen[0]!.url).toContain("mybusiness.googleapis.com/v4/accounts/1/locations/2/reviews?");
    expect(seen[0]!.url).toContain("pageSize=50");
    const next = (await call({ op: "reviews", location: "accounts/1/locations/2", pageToken: "p2" })).output as {
      next: string | null;
      reviews: { reviewer: string; anonymous: boolean; comment: string | null; updatedAt: string }[];
    };
    expect(seen[1]!.url).toContain("pageToken=p2");
    expect(next.next).toBeNull();
    expect(next.reviews).toEqual([
      expect.objectContaining({ reviewer: "A Google user", anonymous: true, comment: null, updatedAt: "2026-11-29T10:00:00Z" }),
    ]);
    await call({ op: "reply", review: "accounts/1/locations/2/reviews/r2", comment: "Sorry." });
    await call({ op: "deleteReply", review: "accounts/1/locations/2/reviews/r2" });
    expect(seen[2]!.init.method).toBe("PUT");
    expect(seen[2]!.url).toBe("https://mybusiness.googleapis.com/v4/accounts/1/locations/2/reviews/r2/reply");
    expect(JSON.parse(seen[2]!.init.body as string)).toEqual({ comment: "Sorry." });
    expect(seen[3]!.init.method).toBe("DELETE");
  });

  test("a 400 says which field Google objected to", async () => {
    answers({
      status: 400,
      body: {
        error: {
          message: "Request contains an invalid argument.",
          details: [{ fieldViolations: [{ field: "categories.additional_categories[0]", description: "not allowed for this business" }] }],
        },
      },
    });
    await expect(read()).rejects.toThrow(/categories.additional_categories\[0\]: not allowed for this business/);
  });

  test("a rate limit is retried after a pause, then succeeds", async () => {
    retryDelay.ms = 1;
    answers({ status: 429, body: { error: { message: "Quota exceeded" } } }, { status: 200, body: { title: "A" } });
    const out = await read();
    expect((out.output as { profile: { title: string } }).profile.title).toBe("A");
    expect(seen).toHaveLength(2);
  });

  test("a project without approved access (quota of zero) fails at once and says so", async () => {
    retryDelay.ms = 1;
    answers({ status: 429, body: { error: { message: "Quota exceeded for quota metric 'Requests' ... limit: 0" } } });
    await expect(read()).rejects.toMatchObject({ code: "provider_failed", message: expect.stringContaining("access yet") });
    expect(seen).toHaveLength(1);
  });

  test("an API that isn't switched on is told apart from an account that can't touch the profile", async () => {
    answers({ status: 403, body: { error: { details: [{ reason: "SERVICE_DISABLED" }] } } });
    await expect(read()).rejects.toMatchObject({ code: "provider_failed", message: expect.stringContaining("switched on") });
    answers({ status: 403, body: { error: { message: "The caller does not have permission" } } });
    await expect(read()).rejects.toMatchObject({ code: "needs_connection" });
    answers({ status: 401, body: {} });
    await expect(read()).rejects.toMatchObject({ code: "needs_connection" });
  });

  test("locations follow every page, in every account", async () => {
    answers(
      { status: 200, body: { accounts: [{ name: "accounts/1" }] } },
      { status: 200, body: { locations: [{ name: "locations/10", title: "One" }], nextPageToken: "p2" } },
      { status: 200, body: { locations: [{ name: "locations/11", title: "Two" }] } },
    );
    const out = await adapterFor("google_business")!.call("profile.manage", { op: "locations" }, liveCtx("google_business", {}));
    expect((out.output as { locations: { name: string }[] }).locations.map((l) => l.name)).toEqual([
      "accounts/1/locations/10",
      "accounts/1/locations/11",
    ]);
    expect(seen[2]!.url).toContain("pageToken=p2");
  });
});

describe("connecting with OAuth", () => {
  test("without the app's OAuth client, start connects a stub and comes straight back", async () => {
    const res = await startOAuth(t.ctx, {
      organizationId: owner.orgId,
      userId: owner.userId,
      providerId: "google_business",
      returnTo: "/seo/settings",
    });
    expect(res.url).toBe("/seo/settings?connected=google_business");
    const conns = await listConnections(t.ctx, owner.orgId);
    expect(conns.find((c) => c.providerId === "google_business")).toMatchObject({ mode: "stub", capabilities: ["profile.manage"] });
  });

  test("with a client, start sends to Google's consent screen; the callback stores the refresh token", async () => {
    const ctx = { ...t.ctx, cfg: { ...t.ctx.cfg, google: { clientId: "cid", clientSecret: "secret" } } };
    const { url } = await startOAuth(ctx, {
      organizationId: owner.orgId,
      userId: owner.userId,
      providerId: "google_business",
      returnTo: "/seo",
    });
    const consent = new URL(url);
    expect(consent.origin + consent.pathname).toBe("https://accounts.google.com/o/oauth2/v2/auth");
    expect(consent.searchParams.get("redirect_uri")).toBe(`${t.cfg.appUrl}/api/v1/oauth/google_business/callback`);
    expect(consent.searchParams.get("access_type")).toBe("offline");

    fakeFetch({ access_token: "a", refresh_token: "r", expires_in: 3600 });
    const back = await finishOAuth(ctx, "google_business", { code: "c", state: consent.searchParams.get("state")! });
    expect(back).toBe("/seo?connected=google_business");
    const live = (await listConnections(t.ctx, owner.orgId)).find((c) => c.providerId === "google_business");
    expect(live?.mode).toBe("live");
  });

  test("Search Console comes back to the address Google already lists, and is stored as Search Console", async () => {
    const ctx = { ...t.ctx, cfg: { ...t.ctx.cfg, google: { clientId: "cid", clientSecret: "secret" } } };
    const { url } = await startOAuth(ctx, {
      organizationId: owner.orgId,
      userId: owner.userId,
      providerId: "google_search_console",
      returnTo: "/seo/settings",
    });
    const consent = new URL(url);
    expect(consent.searchParams.get("redirect_uri")).toBe(`${t.cfg.appUrl}/api/v1/oauth/google_business/callback`);
    expect(consent.searchParams.get("scope")).toBe("https://www.googleapis.com/auth/webmasters.readonly");

    fakeFetch({ access_token: "a", refresh_token: "r", expires_in: 3600 });
    const back = await finishOAuth(ctx, "google_business", { code: "c", state: consent.searchParams.get("state")! });
    expect(back).toBe("/seo/settings?connected=google_search_console");
    expect(new URLSearchParams(seen[0]!.init.body as string).get("redirect_uri")).toBe(
      `${t.cfg.appUrl}/api/v1/oauth/google_business/callback`,
    );
    const conns = await listConnections(t.ctx, owner.orgId);
    expect(conns.find((c) => c.providerId === "google_search_console")).toMatchObject({ mode: "live", capabilities: ["site.searches"] });
    // A Google state can't come back to another provider's address.
    const other = signState(t.ctx, { o: owner.orgId, u: owner.userId, p: "google_search_console", r: "/seo" });
    await expect(finishOAuth(ctx, "resend", { code: "c", state: other })).rejects.toThrow();
  });

  test("a state can't be forged, reused for another provider, or used late", async () => {
    const s = signState(t.ctx, { o: owner.orgId, u: owner.userId, p: "google_business", r: "/seo" });
    expect(readState(t.ctx, s).o).toBe(owner.orgId);
    expect(() => readState(t.ctx, `${s.split(".")[0]}.bad`)).toThrow();
    expect(() => readState(t.ctx, s, Date.now() + 11 * 60_000)).toThrow();
    await expect(finishOAuth(t.ctx, "resend", { code: "c", state: s })).rejects.toThrow();
  });

  describe("disconnecting", () => {
    const liveGoogle = () =>
      connect(t.ctx, {
        organizationId: owner.orgId,
        providerId: "google_business",
        target: { type: "organization", id: owner.orgId },
        label: "Google",
        secrets: { refreshToken: "r-1" },
        mode: "live",
      });

    test("a live sign-in is withdrawn at Google before its secret is deleted", async () => {
      const id = await liveGoogle();
      fakeFetch({});
      await disconnect(t.ctx, owner.orgId, id, owner.userId);
      expect(seen).toHaveLength(1);
      expect(seen[0]!.url).toBe("https://oauth2.googleapis.com/revoke");
      expect(String(seen[0]!.init.body)).toBe("token=r-1");
      expect((await listConnections(t.ctx, owner.orgId)).some((c) => c.id === id)).toBe(false);
    });

    test("it still disconnects when Google can't be reached", async () => {
      const id = await liveGoogle();
      globalThis.fetch = (async () => {
        throw new Error("offline");
      }) as unknown as typeof fetch;
      const warn = console.warn;
      console.warn = () => undefined;
      try {
        await disconnect(t.ctx, owner.orgId, id, owner.userId);
      } finally {
        console.warn = warn;
      }
      expect((await listConnections(t.ctx, owner.orgId)).some((c) => c.id === id)).toBe(false);
    });

    test("a stub has nothing to withdraw, so Google isn't called", async () => {
      const id = await connect(t.ctx, {
        organizationId: owner.orgId,
        providerId: "google_business",
        target: { type: "organization", id: owner.orgId },
        label: "Google",
        mode: "stub",
      });
      fakeFetch({});
      await disconnect(t.ctx, owner.orgId, id, owner.userId);
      expect(seen).toHaveLength(0);
    });
  });

  test("a return address outside the app is ignored", async () => {
    const res = await startOAuth(t.ctx, {
      organizationId: owner.orgId,
      userId: owner.userId,
      providerId: "google_business",
      returnTo: "//evil.test",
    });
    expect(res.url).toBe("/?connected=google_business");
  });
});
