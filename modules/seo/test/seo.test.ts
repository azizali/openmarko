// SEO end to end, in stub mode (the stub market: dental practices around South Congress, Austin): setting up a
// Location, launching it, the worker collecting and filing results, every page's numbers, to-dos with Apply and
// Undo through automation Tasks, and who may do what.
import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { and, desc, eq, inArray, sql } from "drizzle-orm";
import { assignPlanManually, upsertPlan } from "@app/billing";
import { connect, disconnect, listConnections } from "@app/integrations";
import { activity, drainOutbox, toolsOf } from "@app/kernel";
import { automationSchema } from "@app/automation";
import { callerFor } from "@app/access";
import { addMember } from "@app/organizations";
import { adminSession, composedApp, createTestDb, ownerSession, requester, userSession, type Session, type TestDb } from "@app/testkit";
import { collectCheck, COLLECT_JOB, CHECK_JOB, dueChecks, getLocation, startCycle, generateTodos } from "../src";
import { syncReviews } from "../src/reviews/sync";
import { playsDailyJob, reviewsNewJob, reviewsPollJob } from "../src/checks/jobs";
import { REVIEWS_NEW_JOB } from "../src/reviews/notices";
import { syncProfileMetrics } from "../src/profile/service";
import { AUTO_STARS, REPLY_ACTION, autoReply } from "../src/reviews/service";
import { setAutoApply } from "@app/automation";
import { refreshReviewReplies } from "../src/plays/run";
import { writeSetting } from "@app/settings";
import {
  auditIssues,
  auditLinks,
  checks,
  keywords,
  mapPoints,
  mapScans,
  places,
  profileSearchTerms,
  reviewDrafts,
  reviews as reviewsTable,
  siteAudits,
  siteSearchPages,
  siteSearchQueries,
  todos,
} from "../src/schema";

const tasksTable = automationSchema.tasks;

let t: TestDb;
let call: ReturnType<typeof requester>;
let owner: Session;
let queued: { name: string; data: Record<string, unknown> }[] = [];

const base = (s: Session) => `/api/v1/organizations/${s.orgId}/seo`;

/** Runs what the worker would: collections, and checks queued for what was just added. */
async function drain() {
  for (let guard = 0; guard < 10 && queued.length; guard++) {
    const jobs = queued;
    queued = [];
    for (const j of jobs) {
      if (j.name === COLLECT_JOB) await collectCheck(t.ctx, String(j.data.checkId));
      if (j.name === CHECK_JOB)
        await startCycle(t.ctx, String(j.data.organizationId), String(j.data.targetId), {
          queue: "standard",
          scope: j.data.scope as never,
        });
    }
  }
}

beforeAll(async () => {
  t = await createTestDb();
  call = requester(await composedApp(t.ctx));
  t.ctx.enqueue = async (name, data) => void queued.push({ name, data });
  for (const providerId of ["dataforseo", "google_places"] as const)
    await connect(t.ctx, {
      organizationId: null,
      providerId,
      target: { type: "app", id: null },
      label: providerId,
      secrets: { password: "x", apiKey: "x" },
    });
  await upsertPlan(t.ctx, {
    id: "local",
    name: "Local",
    entitlements: {
      "feature.seo": 1,
      "limit.seo_locations": 2,
      "limit.seo_keywords": 8,
      "limit.seo_questions": 6,
      "limit.seo_grid_size": 7,
      "limit.seo_checks_per_month": 4,
    },
    meters: [],
  });
  owner = await ownerSession(t.ctx, { orgName: "Maple & Main" });
  await assignPlanManually(t.ctx, owner.orgId, "local");
});
afterAll(() => t.teardown());

let locationId = "";

describe("setting up a Location (onboarding)", () => {
  test("finds the business on Google and adds it as a draft", async () => {
    const found = await call("POST", `${base(owner)}/find`, { headers: owner.headers, body: { query: "Maple Main Dental" } });
    expect(found.status).toBe(200);
    const place = found.body[0];
    expect(place).toMatchObject({ name: "Maple & Main Dental", city: "Austin", countryCode: "US" });

    const made = await call("POST", `${base(owner)}/locations`, {
      headers: owner.headers,
      body: { place, name: place.name, lat: place.lat, lng: place.lng },
    });
    expect(made.status).toBe(200);
    locationId = made.body.id;
    const again = await call("POST", `${base(owner)}/locations`, {
      headers: owner.headers,
      body: { place, name: place.name, lat: place.lat, lng: place.lng },
    });
    expect(again.status).toBe(409);
    expect(again.body.details.locationId).toBe(locationId);
    const got = await call("GET", `${base(owner)}/locations/${locationId}`, { headers: owner.headers });
    expect(got.body).toMatchObject({
      status: "draft",
      website: "mapleandmaindental.com",
      city: "Austin",
      timezone: "America/Chicago",
      gridSize: 7,
    });
  });

  test("suggests services, local keywords with their searches, and questions", async () => {
    const ideas = await call("GET", `${base(owner)}/locations/${locationId}/ideas`, { headers: owner.headers });
    expect(ideas.status).toBe(200);
    // Three lists, each searched differently. Maps: short, no place (the grid says where). Google search: with the place.
    const mapsTerms = ideas.body.maps.map((k: { term: string }) => k.term);
    const organicTerms = ideas.body.organic.map((k: { term: string }) => k.term);
    expect(mapsTerms.length).toBeGreaterThan(3);
    expect(mapsTerms).toContain("dentist");
    expect(mapsTerms.filter((t: string) => t.includes("austin"))).toEqual([]);
    expect(organicTerms.length).toBeGreaterThan(mapsTerms.length / 2);
    expect(organicTerms).toContain("dentist austin");
    expect(organicTerms.every((t: string) => /austin|near me|dentist/.test(t))).toBe(true);
    // Every one with its searches a month, most searched first.
    const volumes = ideas.body.organic.map((k: { monthlySearches: number | null }) => k.monthlySearches ?? -1);
    expect(volumes).toEqual(volumes.toSorted((a: number, b: number) => b - a));
    expect(ideas.body.problem).toBeNull();
    expect(ideas.body.questions[0]).toBe("Who is the best dentist in Austin?");
    expect(ideas.body.services.length).toBeGreaterThan(0);
    // Services say what the business does, not where.
    expect(ideas.body.services.filter((x: string) => /austin|\btx\b/.test(x))).toEqual([]);
  });

  test("offers the business's full profile: every category, nearby cities, what customers mention", async () => {
    const d = await call("GET", `${base(owner)}/locations/${locationId}/details`, { headers: owner.headers });
    expect(d.status).toBe(200);
    expect(d.body.enriched).toBe(true);
    expect(d.body.categories.slice(0, 2)).toEqual(["Dentist", "Cosmetic dentist"]);
    expect(d.body.cities[0]).toBe("Austin, TX"); // the profile's "Austin" is the one in the business's own state
    expect(d.body.cities.length).toBeGreaterThan(1);
    expect(d.body.topics.length).toBeGreaterThan(0);
    expect(d.body.questions.length).toBeGreaterThan(0);
  });

  test("offers the nearest businesses in its category as competitors, never itself", async () => {
    const me = await call("GET", `${base(owner)}/locations/${locationId}`, { headers: owner.headers });
    const r = await call("GET", `${base(owner)}/locations/${locationId}/competitors/nearby`, { headers: owner.headers });
    expect(r.status).toBe(200);
    expect(r.body.length).toBeGreaterThan(0);
    expect(r.body.length).toBeLessThanOrEqual(5);
    expect(r.body.some((p: { name: string }) => p.name === me.body.name)).toBe(false);
  });

  test("offers Google's categories: related ones to add, and a lookup that only knows real ones", async () => {
    const d = await call("GET", `${base(owner)}/locations/${locationId}/details`, { headers: owner.headers });
    // Close by a shared word, and never one the business already lists.
    expect(d.body.related.length).toBeGreaterThan(0);
    expect(d.body.related.some((c: string) => /dent/i.test(c))).toBe(true);
    expect(d.body.related.filter((c: string) => d.body.categories.includes(c))).toEqual([]);
    const found = await call("GET", `${base(owner)}/categories?q=pest`, { headers: owner.headers });
    expect(found.body.ready).toBe(true);
    expect(found.body.categories[0]).toBe("Pest control service");
    const none = await call("GET", `${base(owner)}/categories?q=zzzz`, { headers: owner.headers });
    expect(none.body).toEqual({ categories: [], ready: true });
    // Catch-all entries in Google's list ("Services", "Store") name no kind of business: never offered.
    const vague = await call("GET", `${base(owner)}/categories?q=s`, { headers: owner.headers });
    expect(vague.body.categories.map((c: string) => c.toLowerCase())).not.toContain("services");
    expect(vague.body.categories.map((c: string) => c.toLowerCase())).not.toContain("store");
  });

  test("cities are Google's places: one name in several states is told apart, and only cities and towns are offered", async () => {
    const spring = await call("GET", `${base(owner)}/locations/${locationId}/cities?q=springfield`, { headers: owner.headers });
    expect(spring.body.ready).toBe(true);
    expect(spring.body.cities.toSorted()).toEqual(["Springfield, IL", "Springfield, MA", "Springfield, MO"]);
    // The business is in Texas: Austin, TX comes before Austin, MN.
    const austin = await call("GET", `${base(owner)}/locations/${locationId}/cities?q=austin`, { headers: owner.headers });
    expect(austin.body.cities.slice(0, 2)).toEqual(["Austin, TX", "Austin, MN"]);
    // Typing the state narrows it; counties, states and postcodes are never offered.
    const narrow = await call("GET", `${base(owner)}/locations/${locationId}/cities?q=springfield mo`, { headers: owner.headers });
    expect(narrow.body.cities).toEqual(["Springfield, MO"]);
    const texas = await call("GET", `${base(owner)}/locations/${locationId}/cities?q=texas`, { headers: owner.headers });
    expect(texas.body.cities.filter((c: string) => /county|^TX$|78701/i.test(c))).toEqual([]);
    // A neighbourhood and a town of the same name in another state stay distinct.
    const hyde = await call("GET", `${base(owner)}/locations/${locationId}/cities?q=hyde park`, { headers: owner.headers });
    expect(hyde.body.cities.toSorted()).toEqual(["Hyde Park, Austin, TX", "Hyde Park, NY"]);
  });

  test("a picked place is searched by the name people type, not its label", async () => {
    const r = await call(
      "GET",
      `${base(owner)}/locations/${locationId}/ideas?categories=${encodeURIComponent("dentist")}&cities=${encodeURIComponent("Austin, TX")}`,
      { headers: owner.headers },
    );
    expect(r.status).toBe(200);
    expect(r.body.organic.every((k: { term: string }) => /austin|near me|dentist/.test(k.term) && !k.term.includes(","))).toBe(true);
  });

  test("ideas follow the categories and cities picked: each category searched in each city", async () => {
    const picked = await call(
      "GET",
      `${base(owner)}/locations/${locationId}/ideas?categories=${encodeURIComponent("cosmetic dentist")}&cities=${encodeURIComponent("round rock|austin")}`,
      { headers: owner.headers },
    );
    expect(picked.status).toBe(200);
    const terms = picked.body.organic.map((k: { term: string }) => k.term);
    expect(terms).toContain("cosmetic dentist round rock");
    expect(terms).toContain("cosmetic dentist austin");
    expect(picked.body.questions[0]).toBe("Who is the best cosmetic dentist in round rock?");
  });

  test("tracks keywords and questions within the Plan, and nothing is checked while it's a draft", async () => {
    const kw = await call("POST", `${base(owner)}/locations/${locationId}/keywords`, {
      headers: owner.headers,
      body: { terms: ["dentist austin", "Teeth Whitening Austin", "dentist austin", "emergency dentist austin"], source: "onboarding" },
    });
    expect(kw.status).toBe(200);
    expect(kw.body.added).toHaveLength(3);
    const qs = await call("POST", `${base(owner)}/locations/${locationId}/questions`, {
      headers: owner.headers,
      body: { texts: ["who is the best dentist in austin", "Where can I get teeth whitening in Austin?"] },
    });
    expect(qs.body.added).toHaveLength(2);
    expect(queued.filter((j) => j.name === CHECK_JOB)).toHaveLength(0);

    const list = await call("GET", `${base(owner)}/locations/${locationId}/keywords`, { headers: owner.headers });
    expect(list.body.map((k: { term: string }) => k.term)).toEqual([
      "dentist austin",
      "teeth whitening austin",
      "emergency dentist austin",
    ]);
    expect(list.body[0].monthlySearches).toBeGreaterThan(0);

    const tooMany = await call("POST", `${base(owner)}/locations/${locationId}/keywords`, {
      headers: owner.headers,
      body: { terms: ["a1 dentist", "a2 dentist", "a3 dentist", "a4 dentist", "a5 dentist", "a6 dentist"] },
    });
    expect(tooMany.status).toBe(402);
  });

  test("checks can't cost more than the Plan allows", async () => {
    const big = await call("PATCH", `${base(owner)}/locations/${locationId}`, { headers: owner.headers, body: { gridSize: 9 } });
    expect(big.status).toBe(402);
    const daily = await call("PATCH", `${base(owner)}/locations/${locationId}`, { headers: owner.headers, body: { checkEvery: "daily" } });
    expect(daily.status).toBe(402);
    const ok = await call("PATCH", `${base(owner)}/locations/${locationId}`, {
      headers: owner.headers,
      body: { gridSize: 5, services: ["Teeth whitening", "Emergency visits"] },
    });
    expect(ok.body).toMatchObject({ gridSize: 5, services: ["Teeth whitening", "Emergency visits"] });
  });
});

describe("launching and the first check", () => {
  let runId = "";
  test("launch makes it active, schedules it and posts every check on the priority queue", async () => {
    const res = await call("POST", `${base(owner)}/locations/${locationId}/launch`, { headers: owner.headers });
    expect(res.status).toBe(200);
    runId = res.body.runId;
    const made = await t.ctx.db.select().from(checks).where(eq(checks.runId, runId));
    expect(made.map((c) => c.kind).sort()).toEqual(["ai", "audit", "maps", "organic"]);
    expect(made.every((c) => c.queue === "priority")).toBe(true);
    // 3 keywords × 25 spots; 3 keywords; 2 questions × 3 assistants; one crawl of the website.
    expect(Object.fromEntries(made.map((c) => [c.kind, c.calls]))).toEqual({ maps: 75, organic: 3, ai: 6, audit: 1 });
    const progress = await call("GET", `${base(owner)}/locations/${locationId}/runs/${runId}`, { headers: owner.headers });
    expect(progress.body.finished).toBe(false);
  });

  test("the worker collects and files every check once, and the Run finishes", async () => {
    await drain();
    const progress = await call("GET", `${base(owner)}/locations/${locationId}/runs/${runId}`, { headers: owner.headers });
    expect(progress.body.finished).toBe(true);
    expect(
      progress.body.checks.every((c: { status: string; calls: number; received: number }) => c.status === "done" && c.received === c.calls),
    ).toBe(true);
    const scans = await t.ctx.db.select().from(mapScans).where(eq(mapScans.locationId, locationId));
    expect(scans).toHaveLength(3);
    const points = await t.ctx.db.select().from(mapPoints).where(eq(mapPoints.scanId, scans[0]!.id));
    expect(points).toHaveLength(25);
    expect(points[0]!.ranking.length).toBeGreaterThan(5);
    // Filing twice does nothing.
    const [maps] = await t.ctx.db
      .select()
      .from(checks)
      .where(and(eq(checks.runId, runId), eq(checks.kind, "maps")));
    await collectCheck(t.ctx, maps!.id);
    expect(await t.ctx.db.select().from(mapScans).where(eq(mapScans.locationId, locationId))).toHaveLength(3);
  });

  test("a keyword is searched only where it's tracked: Google Maps, Google search, or both", async () => {
    const add = await call("POST", `${base(owner)}/locations/${locationId}/keywords`, {
      headers: owner.headers,
      body: { terms: ["dentist prices austin"], maps: false, organic: true },
    });
    expect(add.status).toBe(200);
    const { checkIds } = await startCycle(t.ctx, owner.orgId, locationId, { queue: "standard", scope: { keywordIds: add.body.added } });
    const made = await t.ctx.db.select().from(checks).where(inArray(checks.id, checkIds));
    expect(made.map((c) => [c.kind, c.calls])).toEqual([["organic", 1]]);
    // Asked for on Maps too, it's turned on there, not added twice.
    const widen = await call("POST", `${base(owner)}/locations/${locationId}/keywords`, {
      headers: owner.headers,
      body: { terms: ["dentist prices austin"], maps: true, organic: false },
    });
    expect(widen.body.added).toEqual(add.body.added);
    const [row] = await t.ctx.db.select().from(keywords).where(eq(keywords.id, add.body.added[0]));
    expect(row).toMatchObject({ maps: true, organic: true });
    // Neither isn't a place to search.
    const nowhere = await call("POST", `${base(owner)}/locations/${locationId}/keywords`, {
      headers: owner.headers,
      body: { terms: ["x dentist"], maps: false, organic: false },
    });
    expect(nowhere.status).toBe(422);
    // Stopped on Google search, it carries on on Maps; stopped there too, it's no longer tracked.
    const id = add.body.added[0];
    const fromSearch = await call("DELETE", `${base(owner)}/locations/${locationId}/keywords/${id}?from=organic`, {
      headers: owner.headers,
    });
    expect(fromSearch.status).toBe(200);
    expect((await t.ctx.db.select().from(keywords).where(eq(keywords.id, id)))[0]).toMatchObject({
      active: true,
      maps: true,
      organic: false,
    });
    await call("DELETE", `${base(owner)}/locations/${locationId}/keywords/${id}?from=maps`, { headers: owner.headers });
    expect((await t.ctx.db.select().from(keywords).where(eq(keywords.id, id)))[0]).toMatchObject({ active: false });
    await drain();
  });

  test("Check now checks the kinds asked for, never one that's already running, and reports where each stands", async () => {
    const url = `${base(owner)}/locations/${locationId}`;
    const before = await call("GET", `${url}/checks`, { headers: owner.headers });
    expect(before.status).toBe(200);
    type Kind = { kind: string; lastCheckedAt: string | null; running: unknown };
    // Every kind was checked at launch but the backlinks: they wait for someone to read them by hand.
    expect(before.body.kinds.filter((k: Kind) => k.kind !== "backlinks").every((k: Kind) => k.lastCheckedAt && !k.running)).toBe(true);
    expect(before.body.kinds.find((k: Kind) => k.kind === "backlinks").lastCheckedAt).toBeNull();
    expect(before.body).toMatchObject({ keywords: 3, questions: 2, finishing: false });

    const res = await call("POST", `${url}/check`, { headers: owner.headers, body: { kinds: ["organic"] } });
    expect(res.status).toBe(200);
    expect(res.body.kinds).toEqual(["organic"]);
    const made = await t.ctx.db.select().from(checks).where(eq(checks.runId, res.body.runId));
    expect(made.map((c) => c.kind)).toEqual(["organic"]);

    const during = await call("GET", `${url}/checks`, { headers: owner.headers });
    const organic = during.body.kinds.find((k: { kind: string }) => k.kind === "organic");
    expect(organic.running).toMatchObject({ calls: 3 });
    // Asking again for what's running starts nothing; asking for everything starts only the rest.
    expect((await call("POST", `${url}/check`, { headers: owner.headers, body: { kinds: ["organic"] } })).status).toBe(409);
    const rest = await call("POST", `${url}/check`, { headers: owner.headers, body: {} });
    expect(rest.body.kinds).toEqual(["maps", "ai"]);

    await drain();
    const after = await call("GET", `${url}/checks`, { headers: owner.headers });
    expect(after.body.kinds.every((k: { running: unknown }) => !k.running)).toBe(true);
    expect(after.body.finishing).toBe(false);
  });

  test("every business seen joins the shared catalog with today's numbers", async () => {
    const all = await t.ctx.db.select().from(places);
    expect(all.length).toBeGreaterThanOrEqual(10);
    expect(all.find((p) => p.name === "Bright Smile Austin")?.categories).toContain("Emergency dental service");
  });
});

describe("the pages", () => {
  test("overview: one number per check, with usage against the Plan", async () => {
    const o = await call("GET", `${base(owner)}/locations/${locationId}/overview`, { headers: owner.headers });
    expect(o.status).toBe(200);
    expect(o.body.maps).toMatchObject({ spots: 75, keywords: 3 });
    expect(o.body.maps.rows[0].grid).toHaveLength(25);
    expect(o.body.keywords.total).toBe(3);
    expect(o.body.ai).toMatchObject({ total: 6, questions: 2 });
    expect(o.body.competitors.count).toBeGreaterThan(3);
    expect(o.body.usage.keywords).toEqual({ used: 3, limit: 8 });
    expect(o.body.lastCheckedAt).not.toBeNull();
  });

  test("maps: every keyword's grid, and one keyword's board with profile numbers", async () => {
    const m = await call("GET", `${base(owner)}/locations/${locationId}/results/maps`, { headers: owner.headers });
    expect(m.body.keywords).toHaveLength(3);
    expect(m.body.totals.spots).toBe(75);
    // The area's share in the top 3, week by week: this week's is the share now.
    expect(m.body.history.labels).toHaveLength(13);
    expect(m.body.history.values.at(-1)).toBe(Math.round((m.body.totals.top3 / m.body.totals.spots) * 100));
    const one = await call("GET", `${base(owner)}/locations/${locationId}/results/maps/${m.body.keywords[0].id}`, {
      headers: owner.headers,
    });
    expect(one.body.scan.points).toHaveLength(25);
    expect(one.body.before).toBeNull();
    const you = one.body.board.find((b: { isYou: boolean }) => b.isYou);
    expect(you).toMatchObject({ name: "Maple & Main Dental", rating: 4.7 });
    expect(one.body.board.find((b: { name: string }) => b.name === "Bright Smile Austin").reviews).toBeGreaterThan(500);
    expect(one.body.history.labels).toHaveLength(13);
  });

  test("Google search: positions and the first page with directories marked", async () => {
    const k = await call("GET", `${base(owner)}/locations/${locationId}/results/search`, { headers: owner.headers });
    const row = k.body.keywords[0];
    expect(row.page).toHaveLength(10);
    expect(row.page.some((p: { kind: string }) => p.kind === "directory")).toBe(true);
    expect(row.page.some((p: { kind: string; name: string | null }) => p.kind === "business" && p.name)).toBe(true);
  });

  test("AI answers: per question and assistant, who's named and what's cited", async () => {
    const a = await call("GET", `${base(owner)}/locations/${locationId}/results/ai`, { headers: owner.headers });
    expect(a.body.engines).toEqual(["chatgpt", "google_ai", "perplexity"]);
    const answer = a.body.questions[0].answers.chatgpt;
    expect(answer.named.length).toBeGreaterThan(1);
    expect(answer.cites.length).toBeGreaterThan(0);
    expect(a.body.topCites.length).toBeGreaterThan(0);
  });

  test("competitors: per channel, ahead counts, and hiding one", async () => {
    const c = await call("GET", `${base(owner)}/locations/${locationId}/results/competitors?channel=maps`, { headers: owner.headers });
    expect(c.body.columns).toHaveLength(3);
    const first = c.body.rows[0];
    expect(first.cells).toHaveLength(3);
    const hide = await call("POST", `${base(owner)}/locations/${locationId}/competitors/overrides`, {
      headers: owner.headers,
      body: { action: "hidden", placeId: first.id },
    });
    expect(hide.status).toBe(200);
    const again = await call("GET", `${base(owner)}/locations/${locationId}/results/competitors?channel=maps`, { headers: owner.headers });
    expect(again.body.rows.some((r: { id: string }) => r.id === first.id)).toBe(false);
    expect(again.body.hidden).toEqual([{ overrideId: hide.body.id, placeId: first.id, name: first.name }]);
    await call("DELETE", `${base(owner)}/locations/${locationId}/competitors/overrides/${hide.body.id}`, { headers: owner.headers });
    for (const ch of ["google", "ai"]) {
      const r = await call("GET", `${base(owner)}/locations/${locationId}/results/competitors?channel=${ch}`, { headers: owner.headers });
      expect(r.status).toBe(200);
      expect(r.body.rows.length).toBeGreaterThan(0);
    }
  });

  test("competitors: the few ahead most across channels, each with its gaps", async () => {
    const top = await call("GET", `${base(owner)}/locations/${locationId}/results/competitors/top`, { headers: owner.headers });
    expect(top.status).toBe(200);
    expect(top.body.competitors.length).toBeGreaterThan(0);
    expect(top.body.competitors.length).toBeLessThanOrEqual(5);
    const first = top.body.competitors[0];
    expect(first.ahead.maps + first.ahead.google + first.ahead.ai).toBeGreaterThan(0);
    expect(first.id).not.toMatch(/^(domain|name):/);
    const one = await call("GET", `${base(owner)}/locations/${locationId}/results/competitors/${first.id}/gaps`, {
      headers: owner.headers,
    });
    expect(one.status).toBe(200);
    expect(one.body.compared).toBe(top.body.compared);
    if (one.body.compared) expect(one.body.facts.map((f: { key: string }) => f.key)).toContain("reviews");

    // The Dashboard's gaps: one row per thing a competitor beats you on, naming the one most often ahead that does.
    const across = await call("GET", `${base(owner)}/locations/${locationId}/results/competitors/gaps`, { headers: owner.headers });
    expect(across.status).toBe(200);
    expect(across.body.competitors).toBe(top.body.competitors.length);
    for (const g of across.body.gaps as { key: string; behind: boolean; ahead: number; competitor: { id: string } }[]) {
      expect(g.behind).toBe(true);
      const ahead = top.body.competitors.filter((c: { facts: { key: string; behind: boolean }[] }) =>
        c.facts.some((f) => f.key === g.key && f.behind),
      );
      expect(g.ahead).toBe(ahead.length);
      expect(g.competitor.id).toBe(ahead[0].id);
    }
    expect(new Set(across.body.gaps.map((g: { key: string }) => g.key)).size).toBe(across.body.gaps.length);
  });
});

describe("todos", () => {
  test("are written after the cycle, each with its evidence", async () => {
    const s = await call("GET", `${base(owner)}/locations/${locationId}/todos`, { headers: owner.headers });
    const kinds = s.body.open.map((x: { kind: string }) => x.kind);
    expect(kinds).toContain("profile_change"); // categories competitors list
    expect(kinds).toContain("track_question"); // People also ask
    expect(s.body.open.every((x: { evidence: string[] }) => x.evidence.length > 0)).toBe(true);
    // Running the rules again adds nothing new.
    expect(await generateTodos(t.ctx, owner.orgId, locationId)).toBe(0);
  });

  test("emergency work is the owner's to say: unanswered, nothing about it is suggested; once they say yes, it is", async () => {
    const todosUrl = `${base(owner)}/locations/${locationId}/todos`;
    const emergencyish = (open: { title: string; payload: { for?: string; term?: string; after?: { label: string }[] } }[]) =>
      open.filter((x) => x.payload.for === "emergency" || /emergency|same-day/i.test(`${x.title} ${x.payload.term ?? ""}`));
    expect((await call("GET", `${base(owner)}/locations/${locationId}`, { headers: owner.headers })).body.takesEmergencies).toBeNull();
    await generateTodos(t.ctx, owner.orgId, locationId);
    expect(emergencyish((await call("GET", todosUrl, { headers: owner.headers })).body.open)).toEqual([]);
    // The play says what it needs, and where unanswered is not the same as no.
    const unanswered = (await call("GET", `${base(owner)}/locations/${locationId}/plays`, { headers: owner.headers })).body.find(
      (p: { id: string }) => p.id === "emergency-keywords",
    );
    expect(unanswered).toMatchObject({ blocked: "emergency", off: false, open: 0 });

    const said = await call("PATCH", `${base(owner)}/locations/${locationId}`, {
      headers: owner.headers,
      body: { takesEmergencies: true },
    });
    expect(said.status).toBe(200);
    expect(said.body.takesEmergencies).toBe(true);
    // What it suggests then (searches the profile is found for) comes once the profile is linked: see "emergency searches" below.
    const on = (await call("GET", `${base(owner)}/locations/${locationId}/plays`, { headers: owner.headers })).body.find(
      (p: { id: string }) => p.id === "emergency-keywords",
    );
    expect(on).toMatchObject({ blocked: null, off: false });
  });

  test("applying a track to-do tracks it (and checks it); Undo puts it back", async () => {
    const s = await call("GET", `${base(owner)}/locations/${locationId}/todos`, { headers: owner.headers });
    const q = s.body.open.find((x: { kind: string }) => x.kind === "track_question");
    const applied = await call("POST", `${base(owner)}/todos/${q.id}/apply`, { headers: owner.headers, body: {} });
    expect(applied.status).toBe(200);
    const qs = await call("GET", `${base(owner)}/locations/${locationId}/questions`, { headers: owner.headers });
    expect(qs.body.map((x: { text: string }) => x.text)).toContain(q.payload.text);
    expect(queued.some((j) => j.name === CHECK_JOB)).toBe(true);
    await drain();

    const after = await call("GET", `${base(owner)}/locations/${locationId}/todos`, { headers: owner.headers });
    expect(after.body.done.map((x: { id: string }) => x.id)).toContain(q.id);
    // A done to-do says what can be confirmed of it; an open one says nothing.
    expect(after.body.done.find((x: { id: string }) => x.id === q.id).confirmed.state).toBe("live");
    expect(after.body.open.every((x: { confirmed: unknown }) => x.confirmed === null)).toBe(true);
    const undo = await call("POST", `${base(owner)}/todos/${q.id}/undo`, { headers: owner.headers });
    expect(undo.status).toBe(200);
    const qs2 = await call("GET", `${base(owner)}/locations/${locationId}/questions`, { headers: owner.headers });
    expect(qs2.body.map((x: { text: string }) => x.text)).not.toContain(q.payload.text);
    const back = await call("GET", `${base(owner)}/locations/${locationId}/todos`, { headers: owner.headers });
    expect(back.body.open.map((x: { id: string }) => x.id)).toContain(q.id);
  });

  test("a profile change needs the Google Business Profile linked; once linked it applies and undoes", async () => {
    const s = await call("GET", `${base(owner)}/locations/${locationId}/todos`, { headers: owner.headers });
    // Before the profile is linked, the categories the businesses ahead use: ticked, then applied (ADR 0044).
    const change = s.body.open.find((x: { kind: string }) => x.kind === "profile_change");
    const keep = [change.payload.after.at(-1)];
    const refused = await call("POST", `${base(owner)}/todos/${change.id}/apply`, { headers: owner.headers, body: { keep } });
    expect(refused.status).toBe(409);

    // Connect Google (a stub: the app has no OAuth client in tests) and link the profile matched by place.
    const start = await call("POST", `/api/v1/organizations/${owner.orgId}/connections/oauth/google_business`, {
      headers: owner.headers,
      body: { returnTo: "/seo" },
    });
    expect(start.body.url).toBe("/seo?connected=google_business");
    const linked = await call("PUT", `${base(owner)}/locations/${locationId}/profile`, { headers: owner.headers, body: {} });
    expect(linked.body.linked).toBe("accounts/stub/locations/maple-main");

    const ok = await call("POST", `${base(owner)}/todos/${change.id}/apply`, { headers: owner.headers, body: { keep } });
    expect(ok.status).toBe(200);
    const [row] = await t.ctx.db.select().from(todos).where(eq(todos.id, change.id));
    expect(row!.status).toBe("applied");
    expect((await call("POST", `${base(owner)}/todos/${change.id}/undo`, { headers: owner.headers })).status).toBe(200);

    const o = await call("GET", `${base(owner)}/locations/${locationId}/overview`, { headers: owner.headers });
    expect(o.body.profile.calls).toBeGreaterThan(0);
    expect(o.body.location.profileLinked).toBe(true);
  });

  test("with the profile linked, the next cycle suggests a post; its text can be edited before it goes out", async () => {
    await generateTodos(t.ctx, owner.orgId, locationId);
    const s = await call("GET", `${base(owner)}/locations/${locationId}/todos`, { headers: owner.headers });
    const post = s.body.open.find((x: { kind: string }) => x.kind === "post");
    expect(post).toBeDefined();
    const res = await call("POST", `${base(owner)}/todos/${post.id}/apply`, {
      headers: owner.headers,
      body: { text: "Open this Saturday, 8 to 2. Same-day emergency visits too." },
    });
    expect(res.status).toBe(200);
    const [row] = await t.ctx.db.select().from(todos).where(eq(todos.id, post.id));
    expect(row!.payload).toEqual({ text: "Open this Saturday, 8 to 2. Same-day emergency visits too." });
    // The dashboard's charts mark the day it went out, by name.
    const o = await call("GET", `${base(owner)}/locations/${locationId}/overview`, { headers: owner.headers });
    expect(o.body.profile.changes.at(-1).titles).toContain(post.title);
  });

  test("with the profile linked, a services change lists the services you offer, and undoes", async () => {
    await generateTodos(t.ctx, owner.orgId, locationId);
    const s = await call("GET", `${base(owner)}/locations/${locationId}/todos`, { headers: owner.headers });
    const change = s.body.open.find(
      (x: { kind: string; payload: { field?: string; from?: unknown; choose?: boolean } }) =>
        x.kind === "profile_change" && x.payload.field === "services" && !x.payload.from && !x.payload.choose,
    );
    expect(change).toBeDefined();
    expect(change.payload.after.map((x: { label: string }) => x.label)).toEqual(["Teeth whitening", "Emergency visits"]);
    expect(change.payload.after[0].description).toContain("teeth whitening in Austin");
    expect((await call("POST", `${base(owner)}/todos/${change.id}/apply`, { headers: owner.headers, body: {} })).status).toBe(200);
    expect((await call("POST", `${base(owner)}/todos/${change.id}/undo`, { headers: owner.headers })).status).toBe(200);
  });

  test("categories the businesses ahead use are offered to tick, each saying who lists it", async () => {
    const todosUrl = `${base(owner)}/locations/${locationId}/todos`;
    const cats = (await call("GET", todosUrl, { headers: owner.headers })).body.open.find(
      (x: { kind: string; payload: { field: string } }) => x.kind === "profile_change" && x.payload.field === "categories",
    );
    expect(cats).toBeDefined();
    const added: string[] = cats.payload.after.slice(cats.payload.before.length);
    expect(added.length).toBeGreaterThan(0);
    expect(added.length).toBeLessThanOrEqual(5);
    // Each says who lists it, and the first on the map is the one it's taken from.
    for (const a of added) expect(cats.payload.notes[a]).toMatch(/^Listed by /);
    expect(cats.payload.from.name).toBeTruthy();
    expect(added.every((a) => !cats.payload.before.map((b: string) => b.toLowerCase()).includes(a.toLowerCase()))).toBe(true);
    // Only the ticked one goes to Google.
    const ok = await call("POST", `${base(owner)}/todos/${cats.id}/apply`, { headers: owner.headers, body: { keep: [added[0]] } });
    expect(ok.status).toBe(200);
    const profile = (await call("GET", `${base(owner)}/locations/${locationId}/profile`, { headers: owner.headers })).body.profile;
    expect(profile.additionalCategories).toContain(added[0]);
    for (const a of added.slice(1)) expect(profile.additionalCategories).not.toContain(a);
    expect((await call("POST", `${base(owner)}/todos/${cats.id}/undo`, { headers: owner.headers })).status).toBe(200);
  });

  test("plays run daily over the latest results, and a competitor's page makes its categories and services a to-do to tick", async () => {
    const loc = `${base(owner)}/locations/${locationId}`;
    const checksBefore = (await t.ctx.db.select().from(checks).where(eq(checks.locationId, locationId))).length;
    // The daily run: the plays over the latest results, with no new check.
    await playsDailyJob(t.ctx).run({}, { enqueue: async () => {} } as never);
    expect((await t.ctx.db.select().from(checks).where(eq(checks.locationId, locationId))).length).toBe(checksBefore);
    const playsNow = (await call("GET", `${loc}/plays`, { headers: owner.headers })).body;
    expect(playsNow.find((p: { id: string }) => p.id === "steal-categories")).toMatchObject({ picks: true });

    // A competitor that isn't first on the map: its page reads its full profile and offers what it has.
    const rivals = await t.ctx.db
      .select()
      .from(places)
      .where(sql`${places.name} <> 'Maple & Main Dental'`);
    const other = rivals.find((r) => r.name === "Downtown Austin Dental")!;
    const page = (await call("GET", `${loc}/places/${other.id}`, { headers: owner.headers })).body;
    expect(page.topics.length).toBeGreaterThan(0);
    const cats = (await call("GET", `${loc}/todos`, { headers: owner.headers })).body.open.find(
      (x: { payload: { field?: string; from?: unknown } }) => x.payload.field === "categories" && !!x.payload.from,
    );
    const made = await call("POST", `${loc}/places/${other.id}/suggest`, { headers: owner.headers });
    expect(made.status).toBe(200);
    // Its categories join the open list to tick, not a second one.
    expect(made.body.categories).toBe(cats.id);
    const open = (await call("GET", `${loc}/todos`, { headers: owner.headers })).body.open;
    const joined = open.find((x: { id: string }) => x.id === cats.id);
    expect(joined.payload.after.length).toBeGreaterThanOrEqual(cats.payload.after.length);
    expect(
      open.filter((x: { payload: { field?: string; from?: unknown } }) => x.payload.field === "categories" && !!x.payload.from),
    ).toHaveLength(1);
    // With none open, asking makes one, and opens it again after a "Not now".
    await call("POST", `${base(owner)}/todos/${cats.id}/dismiss`, { headers: owner.headers });
    const own = await call("POST", `${loc}/places/${other.id}/suggest`, { headers: owner.headers });
    const id = own.body.categories;
    expect(id).toBeTruthy();
    await call("POST", `${base(owner)}/todos/${id}/dismiss`, { headers: owner.headers });
    const again = await call("POST", `${loc}/places/${other.id}/suggest`, { headers: owner.headers });
    expect(again.body.categories).toBe(id);
    const after = (await call("GET", `${loc}/todos`, { headers: owner.headers })).body.open;
    const back = after.find((x: { id: string }) => x.id === id);
    expect(back.evidence[0]).toContain("asked for on its page");
    // Its services, put off with "Not now", are open again when asked for again.
    if (made.body.services) {
      await call("POST", `${base(owner)}/todos/${made.body.services}/dismiss`, { headers: owner.headers });
      const asked = await call("POST", `${loc}/places/${other.id}/suggest`, { headers: owner.headers });
      const reopened = (await call("GET", `${loc}/todos`, { headers: owner.headers })).body.open.map((x: { id: string }) => x.id);
      expect(reopened).toContain(asked.body.services);
      await t.ctx.db.update(todos).set({ status: "open", decidedAt: null, decidedBy: null }).where(eq(todos.id, made.body.services));
    }
    // Put the map's own list back for the tests after.
    await call("POST", `${base(owner)}/todos/${id}/dismiss`, { headers: owner.headers });
    await t.ctx.db.update(todos).set({ status: "open", decidedAt: null, decidedBy: null }).where(eq(todos.id, cats.id));
  });

  test("emergency searches: the ones nobody tracks are tracked, and emergency services offered to tick while the profile doesn't say so", async () => {
    const todosUrl = `${base(owner)}/locations/${locationId}/todos`;
    await generateTodos(t.ctx, owner.orgId, locationId);
    const open = (await call("GET", todosUrl, { headers: owner.headers })).body.open;
    const ours = open.filter((x: { payload: { for?: string } }) => x.payload.for === "emergency");
    // The stub profile is found for "emergency dentist", which isn't tracked ("emergency dentist austin" is).
    const track = ours.find((x: { kind: string }) => x.kind === "track_keyword");
    expect(track.payload.term).toBe("emergency dentist");
    const say = ours.find((x: { kind: string }) => x.kind === "profile_change");
    expect(say.payload.choose).toBe(true);
    const offered: string[] = say.payload.after.slice(say.payload.before.length).map((x: { label: string }) => x.label);
    expect(offered).toContain("Emergency dentist"); // named after the search, without the city
    expect(offered).toContain("Same-day appointments");
    expect(offered.every((o) => !/austin/i.test(o))).toBe(true);
    expect(say.evidence.join(" ")).toContain("emergency dentist");
    // Never applied whole: the owner says whether they take emergencies.
    expect((await call("POST", `${base(owner)}/todos/${say.id}/apply`, { headers: owner.headers, body: {} })).status).toBe(422);
    // The play counts both.
    const playsNow = (await call("GET", `${base(owner)}/locations/${locationId}/plays`, { headers: owner.headers })).body;
    expect(playsNow.find((p: { id: string }) => p.id === "emergency-keywords")).toMatchObject({ status: "built", open: 2 });

    // Once the profile says it, there's nothing more to say.
    expect(
      (await call("POST", `${base(owner)}/todos/${say.id}/apply`, { headers: owner.headers, body: { keep: ["Emergency dentist"] } }))
        .status,
    ).toBe(200);
    await generateTodos(t.ctx, owner.orgId, locationId);
    const after = (await call("GET", todosUrl, { headers: owner.headers })).body.open;
    expect(
      after.filter((x: { kind: string; payload: { for?: string } }) => x.kind === "profile_change" && x.payload.for === "emergency"),
    ).toEqual([]);
    expect((await call("POST", `${base(owner)}/todos/${say.id}/undo`, { headers: owner.headers })).status).toBe(200);
  });

  test("saying no takes the emergency to-dos off the list, and nothing about emergencies comes back; yes brings it back", async () => {
    const todosUrl = `${base(owner)}/locations/${locationId}/todos`;
    const ours = async () =>
      (await call("GET", todosUrl, { headers: owner.headers })).body.open.filter(
        (x: { payload: { for?: string } }) => x.payload.for === "emergency",
      );
    expect((await ours()).length).toBeGreaterThan(0);
    const no = await call("PATCH", `${base(owner)}/locations/${locationId}`, { headers: owner.headers, body: { takesEmergencies: false } });
    expect(no.body.takesEmergencies).toBe(false);
    // At once, without waiting for the next check.
    expect(await ours()).toEqual([]);
    await generateTodos(t.ctx, owner.orgId, locationId);
    expect(await ours()).toEqual([]);
    const play = (await call("GET", `${base(owner)}/locations/${locationId}/plays`, { headers: owner.headers })).body.find(
      (p: { id: string }) => p.id === "emergency-keywords",
    );
    expect(play).toMatchObject({ blocked: null, off: true, open: 0 });
    expect(play.idle).toContain("don't take emergency work");
    // Back to yes: the expired ones are cleared and the same suggestions are written again right away.
    await call("PATCH", `${base(owner)}/locations/${locationId}`, { headers: owner.headers, body: { takesEmergencies: true } });
    // At once, without a check or another generation: from what's stored.
    expect((await ours()).length).toBeGreaterThan(0);
  });

  test("the #1 competitor's services are offered to tick: only the ticked ones go on the profile, never all by themselves", async () => {
    const todosUrl = `${base(owner)}/locations/${locationId}/todos`;
    const fromRival = async () =>
      (await call("GET", todosUrl, { headers: owner.headers })).body.open.find(
        // The one the rules made from the business first on the map, not one asked for on a competitor's page.
        (x: { kind: string; evidence: string[]; payload: { field: string; from?: unknown } }) =>
          x.kind === "profile_change" && x.payload.field === "services" && !!x.payload.from && !x.evidence[0]!.includes("asked for"),
      );
    await generateTodos(t.ctx, owner.orgId, locationId);
    const change = await fromRival();
    expect(change).toBeDefined();
    expect(change.payload.from.name).toBeTruthy();
    // Named after its competitor, or after "your competitors" once another's services joined it.
    expect(change.title).toMatch(new RegExp(`${change.payload.from.name}|your competitors`));
    const offered = change.payload.after.slice(change.payload.before.length).map((x: { label: string; description: string }) => x.label);
    expect(offered.length).toBeGreaterThan(0);
    // Plain wording without a model: a service a day of the week or a feeling isn't offered.
    expect(offered.some((o: string) => /saturday|gentle|nervous/i.test(o))).toBe(false);
    expect(change.payload.after.at(-1).description).toContain("Austin");
    // Its competitor's full profile was read once and kept on the place.
    const [kept] = await t.ctx.db.select().from(places).where(eq(places.id, change.payload.from.placeId));
    expect(kept!.detailsAt).not.toBeNull();
    expect(kept!.topics.length).toBeGreaterThan(0);
    // The same topics make no second to-do.
    await generateTodos(t.ctx, owner.orgId, locationId);
    const again = (await call("GET", todosUrl, { headers: owner.headers })).body.open.filter(
      (x: { payload: { field: string; from?: { placeId: string } } }) =>
        x.payload.field === "services" && x.payload.from?.placeId === change.payload.from.placeId,
    );
    expect(again).toHaveLength(1);

    const apply = (body: Record<string, unknown>) =>
      call("POST", `${base(owner)}/todos/${change.id}/apply`, { headers: owner.headers, body });
    expect((await apply({})).status).toBe(422); // nothing ticked
    expect((await apply({ keep: ["Something else"] })).status).toBe(422); // not one it offered
    // Neither the assistant nor Auto-apply applies it whole.
    const tool = toolsOf(t.ctx).find((x) => x.name === "seo.apply_todo")!;
    const caller = await callerFor(t.ctx, owner.headers, owner.orgId);
    const refused = await tool
      .run(t.ctx, caller, { todo: change.id }, { conversationId: crypto.randomUUID(), page: null })
      .catch((e: Error) => e);
    expect((refused as Error).message).toContain("tick");

    expect((await apply({ keep: [offered[0].toLowerCase()] })).status).toBe(200);
    const done = (await call("GET", todosUrl, { headers: owner.headers })).body.done.find((x: { id: string }) => x.id === change.id);
    // What was applied is only what was ticked; the to-do keeps the whole list.
    expect(done.payload.kept).toEqual([offered[0]]);
    const [task] = await t.ctx.db.select().from(tasksTable).where(eq(tasksTable.sourceId, change.id));
    expect((task!.payload.after as { label: string }[]).map((x) => x.label)).toEqual([
      ...change.payload.before.map((x: { label: string }) => x.label),
      offered[0],
    ]);
    expect((await call("POST", `${base(owner)}/todos/${change.id}/undo`, { headers: owner.headers })).status).toBe(200);
    // Undone, every service is offered again.
    const back = await fromRival();
    expect(back.payload.kept).toBeUndefined();
    expect(back.payload.after).toHaveLength(change.payload.after.length);
  });

  test("with the profile linked, opening hours are read, set and read back; a list that overlaps is refused", async () => {
    const url = `${base(owner)}/locations/${locationId}/profile`;
    const read = async () => (await call("GET", url, { headers: owner.headers })).body.profile;
    expect((await read()).hours).toBeArray();

    const week = [
      { day: "MONDAY", open: "08:00", close: "12:00", closeDay: "MONDAY" },
      { day: "MONDAY", open: "13:00", close: "17:00", closeDay: "MONDAY" },
    ];
    const set = await call("PUT", `${url}/hours`, {
      headers: owner.headers,
      body: { hours: week, specialHours: [{ date: "2999-12-25", closed: true, open: null, close: null }] },
    });
    expect(set.status).toBe(200);
    const now = await read();
    expect(now.hours).toEqual(week);
    expect(now.specialHours).toEqual([{ date: "2999-12-25", closed: true, open: null, close: null }]);

    const bad = await call("PUT", `${url}/hours`, {
      headers: owner.headers,
      body: { hours: [week[0], { day: "MONDAY", open: "11:00", close: "15:00", closeDay: "MONDAY" }] },
    });
    expect(bad.status).toBe(422);
    expect((await read()).hours).toEqual(week);
  });

  test("the profile's completeness is read from Google, with the open to-do for what a to-do can fix", async () => {
    const health = (await call("GET", `${base(owner)}/locations/${locationId}/profile/health`, { headers: owner.headers })).body;
    expect(health.linked).toBe(true);
    expect(health.total).toBe(health.checks.length);
    expect(health.score).toBe(Math.round((health.passed / health.total) * 100));
    const services = health.checks.find((c: { id: string }) => c.id === "services");
    expect(services.ok).toBe(false);
    expect(services.fix).toBe("todo");
    // the services rule has written its to-do for this profile; completeness points at it
    expect(typeof services.todo).toBe("string");
    expect(health.checks.find((c: { id: string }) => c.id === "phone").todo).toBeNull();
  });

  test("with the profile linked, its details are set and read back, and a main category change is held for review", async () => {
    const url = `${base(owner)}/locations/${locationId}/profile`;
    const read = async () => (await call("GET", url, { headers: owner.headers })).body.profile;
    const before = await read();
    const set = await call("PUT", `${url}/details`, {
      headers: owner.headers,
      body: {
        description: "We are a family dentist in South Congress, here for checkups, whitening and same-day emergency visits.",
        services: [{ label: "Whitening", description: "One visit." }],
        website: "maple.test",
        phone: "(512) 555-0199",
      },
    });
    expect(set.status).toBe(200);
    const after = await read();
    expect(after).toMatchObject({
      website: "https://maple.test/",
      phone: "(512) 555-0199",
      services: [{ label: "Whitening", description: "One visit." }],
    });
    expect(after.pendingEdits).toBe(false);

    // A main category that is already a more category moves out of that list; Google is holding the change for review.
    const more = before.additionalCategories[0];
    if (more) {
      expect((await call("PUT", `${url}/details`, { headers: owner.headers, body: { primaryCategory: more } })).status).toBe(200);
      const moved = await read();
      expect(moved.primaryCategory).toBe(more);
      expect(moved.additionalCategories).not.toContain(more);
      expect(moved.pendingEdits).toBe(true);
    }

    for (const body of [{ website: "no way" }, { phone: "12" }, { description: "See https://x.test" }]) {
      expect((await call("PUT", `${url}/details`, { headers: owner.headers, body })).status).toBe(422);
    }
  });

  test("a draft description or services comes from a model when there is one, and from plain wording when not", async () => {
    const url = `${base(owner)}/locations/${locationId}/profile/suggest`;
    const plain = await call("POST", url, { headers: owner.headers, body: { field: "description" } });
    expect(plain.status).toBe(200);
    expect(plain.body).toMatchObject({ field: "description", by: "template" });
    expect(plain.body.text.length).toBeGreaterThan(20);

    const asked: string[] = [];
    t.ctx.textModel = {
      complete: async ({ system, prompt }) => {
        asked.push(system.slice(0, 20));
        return system.includes("JSON")
          ? `Here you go: [{"label":"Teeth whitening","description":"Whitening in Austin."}]`
          : `We are a family dentist in Austin. ${prompt.length > 0 ? "We offer checkups, whitening and emergency visits for the whole family." : ""} Come and see us.`;
      },
    };
    try {
      const d = await call("POST", url, { headers: owner.headers, body: { field: "description" } });
      expect(d.body).toMatchObject({ by: "model" });
      const s = await call("POST", url, { headers: owner.headers, body: { field: "services" } });
      expect(s.body).toEqual({
        field: "services",
        by: "model",
        services: [{ label: "Teeth whitening", description: "Whitening in Austin." }],
      });

      // A model's answer Google would refuse (a link) is replaced by the plain draft.
      t.ctx.textModel = { complete: async () => "Visit https://example.com for everything." };
      const bad = await call("POST", url, { headers: owner.headers, body: { field: "description" } });
      expect(bad.body.by).toBe("template");
    } finally {
      t.ctx.textModel = undefined;
    }
    expect(asked).toHaveLength(2);
  });

  test("reviews are kept, paged and filtered, answered with a drafted reply, changed and taken down", async () => {
    const url = `${base(owner)}/locations/${locationId}/reviews`;
    const read = async (query = "") => (await call("GET", `${url}${query}`, { headers: owner.headers })).body;
    const before = await read();
    expect(before).toMatchObject({
      linked: true,
      total: 8,
      matching: 8,
      page: 1,
      pages: 1,
      syncError: null,
      counts: { all: 8, open: 6, replied: 2, drafted: 0, byStars: { 1: 1, 2: 1, 3: 1, 4: 1, 5: 4 } },
    });
    const poor = before.reviews.find((r: { stars: number }) => r.stars === 1);
    expect(poor.id).toMatch(/^stub_/);
    expect(poor).not.toHaveProperty("name"); // Google's address for a review never reaches the page

    // Paging, filtering and ordering happen in the database.
    expect((await read("?pageSize=3")).reviews).toHaveLength(3);
    const second = await read("?pageSize=3&page=2");
    expect(second).toMatchObject({ page: 2, pages: 3, matching: 8 });
    expect(second.reviews[0].id).not.toBe(before.reviews[0].id);
    expect((await read("?page=9")).page).toBe(1); // past the end falls back to the last page
    expect((await read("?reply=open")).matching).toBe(6);
    expect((await read("?reply=replied")).matching).toBe(2);
    expect((await read("?stars=1,2")).matching).toBe(2);
    expect((await read("?since=10")).matching).toBe(3); // the last 10 days
    expect((await read("?q=parking")).matching).toBe(1);
    expect((await read("?q=100%25")).matching).toBe(0); // a percent sign means itself
    expect((await read("?sort=lowest")).reviews[0].stars).toBe(1);
    // Needs attention first: no reply before a reply, the unhappy before the rest, the longest waiting first.
    const order = (await read("?reply=all&sort=attention")).reviews.map((r: { id: string; stars: number; reply: unknown }) => [
      r.stars,
      !!r.reply,
    ]);
    expect(order).toEqual([
      [2, false],
      [1, false],
      [5, false],
      [5, false],
      [4, false],
      [5, false],
      [3, true],
      [5, true],
    ]);
    expect((await read("?sort=oldest")).reviews[0].comment).toBe("Quick, clean, and kind to my kids.");
    expect((await call("GET", `${url}?stars=9`, { headers: owner.headers })).status).toBe(422);

    // A draft is plain wording without a model, and a model's when there is one; the review's text reaches it as data.
    const plain = await call("POST", `${url}/${poor.id}/draft`, { headers: owner.headers });
    expect(plain.body.by).toBe("template");
    expect(plain.body.text).toContain("Hi Marcus,");
    expect(plain.body.text).toContain("Keeping you waiting"); // it answers what the review is about
    const praised = before.reviews.find((r: { comment: string | null }) => r.comment?.includes("Friendly team"));
    const warm = (await call("POST", `${url}/${praised.id}/draft`, { headers: owner.headers })).body.text;
    expect(warm).toContain("kind words");
    expect(warm).not.toContain("Keeping you waiting");
    const noted = await call("POST", `${url}/${poor.id}/draft`, { headers: owner.headers, body: { note: "Offer a free re-check." } });
    expect(noted.body.text).toContain("Offer a free re-check.");
    let prompt = "";
    t.ctx.textModel = {
      complete: async (q) => {
        prompt = q.prompt;
        return "Hi Marcus, we're sorry about the wait. Please call us so we can make it right. The team";
      },
    };
    try {
      const drafted = await call("POST", `${url}/${poor.id}/draft`, { headers: owner.headers });
      expect(drafted.body).toMatchObject({ by: "model" });
      expect(prompt).toContain("Waited well past my appointment");
      expect(prompt).toContain("We're glad to see you again"); // how the business has replied before, to match its voice
      expect(prompt).toContain("Business: ");
      t.ctx.textModel = { complete: async () => "" };
      expect((await call("POST", `${url}/${poor.id}/draft`, { headers: owner.headers })).body.by).toBe("template");
    } finally {
      t.ctx.textModel = undefined;
    }
    await call("DELETE", `${url}/${poor.id}/draft`, { headers: owner.headers });
    await call("DELETE", `${url}/${praised.id}/draft`, { headers: owner.headers });

    const reply = (id: string, comment: string) => call("PUT", `${url}/${id}/reply`, { headers: owner.headers, body: { comment } });
    expect((await reply(poor.id, "  ")).status).toBe(422);
    expect((await reply("stub_999", "Thank you")).status).toBe(404);
    expect((await reply(poor.id, "x".repeat(3001))).status).toBe(422);
    expect((await reply(poor.id, "We're sorry. Please call us.")).status).toBe(200);
    const after = await read();
    expect(after.counts.open).toBe(5);
    expect(after.reviews.find((r: { id: string }) => r.id === poor.id).reply.comment).toBe("We're sorry. Please call us.");

    expect((await reply(poor.id, "Changed wording.")).status).toBe(200);
    expect((await call("DELETE", `${url}/${poor.id}/reply`, { headers: owner.headers })).status).toBe(200);
    expect((await read()).counts.open).toBe(6);
    const log = await t.ctx.db
      .select({ summary: activity.summary })
      .from(activity)
      .where(and(eq(activity.organizationId, owner.orgId), sql`${activity.summary} like '%star review%'`))
      .orderBy(activity.createdAt);
    expect(log.map((r) => r.summary)).toEqual([
      expect.stringContaining("Replied to a 1-star review"),
      expect.stringContaining("Changed the reply to a 1-star review"),
      expect.stringContaining("Removed the reply to a 1-star review"),
    ]);
  });

  test("a sync that finds nothing changed stops at the first page; one that reads to the end drops reviews Google no longer lists", async () => {
    const location = await getLocation(t.ctx, owner.orgId, locationId);
    const count = async () => (await t.ctx.db.select().from(reviewsTable).where(eq(reviewsTable.locationId, locationId))).length;
    await syncReviews(t.ctx, location, { full: true });
    expect(await count()).toBe(8);
    const now = new Date();
    await t.ctx.db.insert(reviewsTable).values({
      locationId,
      organizationId: owner.orgId,
      reviewId: "gone",
      name: "accounts/stub/locations/x/reviews/gone",
      reviewer: "Someone",
      anonymous: false,
      stars: 4,
      comment: null,
      createdAt: now,
      updatedAt: now,
      seenAt: new Date(0),
    });
    await syncReviews(t.ctx, location); // incremental: the first page is unchanged, so it stops without cleaning up
    expect(await count()).toBe(9);
    await syncReviews(t.ctx, location, { full: true });
    expect(await count()).toBe(8);
  });

  test("Google's notice of a new review queues a read of that Location's new reviews; a wrong or missing token is refused", async () => {
    const location = await getLocation(t.ctx, owner.orgId, locationId);
    const url = "/api/v1/seo/google/notices";
    const push = (notice: object) => ({ message: { data: Buffer.from(JSON.stringify(notice)).toString("base64"), messageId: "1" } });
    const notice = push({ type: "NEW_REVIEW", review: `${location.profile!.name}/reviews/abc` });
    expect((await call("POST", `${url}?token=${"t".repeat(24)}`, { body: notice })).status).toBe(401); // no topic: refused
    const was = t.ctx.cfg.googleNotices;
    t.ctx.cfg.googleNotices = { topic: "projects/p/topics/reviews", token: "t".repeat(24) };
    try {
      expect((await call("POST", `${url}?token=wrong`, { body: notice })).status).toBe(401);
      expect((await call("POST", url, { body: notice })).status).toBe(401);
      queued = [];
      const ok = await call("POST", `${url}?token=${"t".repeat(24)}`, { body: notice });
      expect(ok.status).toBe(200);
      expect(queued).toEqual([{ name: REVIEWS_NEW_JOB, data: { locationId } }]);
      // Google names the fields only by their proto names: each spelling, with or without the account, finds it.
      const id = location.profile!.name.slice(location.profile!.name.indexOf("locations/"));
      for (const n of [
        { type: "UPDATED_REVIEW", locationName: location.profile!.name },
        { location_name: id },
        { notificationType: "NEW_REVIEW", reviewName: `${id}/reviews/x` },
      ]) {
        queued = [];
        await call("POST", `${url}?token=${"t".repeat(24)}`, { body: push(n) });
        expect(queued).toEqual([{ name: REVIEWS_NEW_JOB, data: { locationId } }]);
      }
      // Not about a review, about a profile no Location links, or not a notice at all: acknowledged, nothing queued.
      for (const body of [
        push({ type: "GOOGLE_UPDATE", location: location.profile!.name }),
        push({ type: "NEW_REVIEW", location: "accounts/0/locations/0" }),
        { message: { data: "not json" } },
      ])
        expect((await call("POST", `${url}?token=${"t".repeat(24)}`, { body })).body.queued).toBe(0);
      // With Google's notices, the hourly poll does nothing.
      const polled: string[] = [];
      await reviewsPollJob(t.ctx).run({}, {
        enqueue: async (_n: string, d: Record<string, unknown>) => void polled.push(String(d.locationId)),
      } as never);
      expect(polled).toEqual([]);
    } finally {
      t.ctx.cfg.googleNotices = was;
      queued = [];
    }
    // Without them it reads every linked Location's new reviews each hour, through the same job.
    const polled: string[] = [];
    await reviewsPollJob(t.ctx).run({}, {
      enqueue: async (_n: string, d: Record<string, unknown>) => void polled.push(String(d.locationId)),
    } as never);
    expect(polled).toContain(locationId);
    // Two at once (a notice meeting the hourly run) answer each new review once: the second waits, then finds none left.
    const job = reviewsNewJob(t.ctx);
    await Promise.all([1, 2].map(() => job.run({ locationId }, { enqueue: async () => {} } as never)));
    const drafts = await t.ctx.db.select({ id: reviewDrafts.reviewId }).from(reviewDrafts).where(eq(reviewDrafts.locationId, locationId));
    expect(new Set(drafts.map((d) => d.id)).size).toBe(drafts.length);
    expect((await t.ctx.db.select().from(reviewsTable).where(eq(reviewsTable.locationId, locationId))).length).toBe(8);
    // It drafted replies to the new reviews (Ask me first): the tests below start from none.
    expect((await t.ctx.db.select().from(reviewDrafts).where(eq(reviewDrafts.locationId, locationId))).length).toBeGreaterThan(0);

    // A settings change, or linking the same profile again, keeps the reviews and drafts: only another profile's go.
    const held = async () => ({
      reviews: (await t.ctx.db.select().from(reviewsTable).where(eq(reviewsTable.locationId, locationId))).length,
      drafts: (await t.ctx.db.select().from(reviewDrafts).where(eq(reviewDrafts.locationId, locationId))).length,
    });
    const before = await held();
    expect(
      (await call("PATCH", `${base(owner)}/locations/${locationId}`, { headers: owner.headers, body: { takesEmergencies: true } })).status,
    ).toBe(200);
    expect((await call("PUT", `${base(owner)}/locations/${locationId}/profile`, { headers: owner.headers, body: {} })).status).toBe(200);
    expect(await held()).toEqual(before);
    await t.ctx.db.delete(reviewDrafts).where(eq(reviewDrafts.locationId, locationId));
  });

  test("last month's searches are asked of Google only until they're held", async () => {
    const location = await getLocation(t.ctx, owner.orgId, locationId);
    const now = new Date();
    const month = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 1, 1)).toISOString().slice(0, 10);
    const held = and(eq(profileSearchTerms.locationId, locationId), eq(profileSearchTerms.month, month));
    await t.ctx.db.delete(profileSearchTerms).where(held);
    await syncProfileMetrics(t.ctx, location);
    const first = await t.ctx.db.select().from(profileSearchTerms).where(held);
    expect(first.length).toBeGreaterThan(1);
    await t.ctx.db.delete(profileSearchTerms).where(and(held, sql`${profileSearchTerms.term} <> ${first[0]!.term}`));
    await syncProfileMetrics(t.ctx, location);
    expect(await t.ctx.db.select().from(profileSearchTerms).where(held)).toHaveLength(1);
  });

  test("reviews with no reply make one to-do that follows the count and leaves when every review has a reply", async () => {
    const reviews = `${base(owner)}/locations/${locationId}/reviews`;
    const open = async () =>
      (await call("GET", `${base(owner)}/locations/${locationId}/todos`, { headers: owner.headers })).body.open.filter(
        (x: { kind: string }) => x.kind === "review_replies",
      );
    const location = await getLocation(t.ctx, owner.orgId, locationId);
    await t.ctx.db.delete(todos).where(and(eq(todos.locationId, locationId), eq(todos.kind, "review_replies")));
    await call("GET", reviews, { headers: owner.headers }); // reading the page writes the to-do: no check cycle needed
    const [first, ...others] = await open();
    expect(others).toHaveLength(0);
    expect(first).toMatchObject({
      title: "Reply to 6 Google reviews",
      needsProfile: true,
      payload: { unanswered: 6, shown: 8, low: 2 },
    });
    expect(first.evidence[1]).toBe("2 are 1 or 2 stars.");

    // Replying to one: the same to-do, with the new count.
    const waiting = (await call("GET", `${reviews}/ids?reply=open&want=undrafted`, { headers: owner.headers })).body.ids as string[];
    expect(waiting).toHaveLength(6);
    const reply = (id: string) => call("PUT", `${reviews}/${id}/reply`, { headers: owner.headers, body: { comment: "Thank you." } });
    await reply(waiting[0]!);
    await refreshReviewReplies(t.ctx, location);
    const [again] = await open();
    expect(again.id).toBe(first.id);
    expect(again.title).toBe("Reply to 5 Google reviews");

    // Replying to the rest: it leaves.
    for (const id of waiting.slice(1)) await reply(id);
    await refreshReviewReplies(t.ctx, location);
    expect(await open()).toHaveLength(0);

    // Put the sample reviews back as they were.
    for (const id of waiting) await call("DELETE", `${reviews}/${id}/reply`, { headers: owner.headers });
  });

  test("replies are drafted for many reviews at once, kept, read, and sent together", async () => {
    const url = `${base(owner)}/locations/${locationId}/reviews`;
    const read = async (query = "") => (await call("GET", `${url}${query}`, { headers: owner.headers })).body;
    const ids = async (want: string, query = "") =>
      (await call("GET", `${url}/ids?${query}want=${want}`, { headers: owner.headers })).body.ids as string[];

    const toDraft = await ids("undrafted");
    expect(toDraft).toHaveLength(6);
    expect(await ids("undrafted", "stars=1,2&")).toHaveLength(2); // the filters choose which
    const all = await call("POST", `${url}/draft-all`, { headers: owner.headers, body: { ids: toDraft } });
    expect(all.body).toEqual({ drafted: 6, plain: 6 }); // no model here: plain wording, and it says so
    const kept = await read("?reply=open");
    expect(kept.counts.drafted).toBe(6);
    expect(
      kept.reviews.every((r: { draft: { text: string; by: string } | null }) => r.draft?.by === "template" && r.draft.text.length > 20),
    ).toBe(true);
    expect((await call("POST", `${url}/draft-all`, { headers: owner.headers, body: { ids: toDraft } })).body.drafted).toBe(0); // none left to draft
    expect(await ids("undrafted")).toHaveLength(0);
    // "Drafts ready" lists exactly the reviews with a kept draft (and the default order doesn't hide them).
    expect(await read("?reply=drafted")).toMatchObject({ matching: 6 });
    expect((await read("?reply=drafted&stars=1,2")).matching).toBe(2);
    expect(await ids("drafted", "reply=drafted&")).toHaveLength(6);

    // One is thrown away, the rest are sent as kept; an unknown id is ignored.
    const [gone, ...rest] = toDraft;
    expect((await call("DELETE", `${url}/${gone}/draft`, { headers: owner.headers })).status).toBe(200);
    expect(await ids("drafted")).toHaveLength(5);
    const sent = await call("POST", `${url}/send-drafts`, { headers: owner.headers, body: { ids: [...rest, "stub_999"] } });
    expect(sent.body).toEqual({ sent: 5, failed: [] });
    expect((await read()).counts).toMatchObject({ open: 1, drafted: 0, replied: 7 });
    expect((await call("POST", `${url}/send-drafts`, { headers: owner.headers, body: { ids: rest } })).body).toEqual({
      sent: 0,
      failed: [],
    });

    // A model, when there is one, writes them.
    t.ctx.textModel = { complete: async () => "Hi there, we're sorry about the wait. Please call us. The team" };
    try {
      expect((await call("POST", `${url}/draft-all`, { headers: owner.headers, body: { ids: [gone] } })).body).toEqual({
        drafted: 1,
        plain: 0,
      });
    } finally {
      t.ctx.textModel = undefined;
    }
    for (const id of toDraft) await call("DELETE", `${url}/${id}/reply`, { headers: owner.headers });
    await call("DELETE", `${url}/${gone}/draft`, { headers: owner.headers });
    await read(); // reviews wait again, so the to-do that left comes back
    const log = await t.ctx.db
      .select({ summary: activity.summary })
      .from(activity)
      .where(and(eq(activity.organizationId, owner.orgId), sql`${activity.summary} like '%from drafts%'`));
    expect(log.map((r) => r.summary)).toEqual([expect.stringContaining("Replied to 5 reviews")]);
  });

  test("new reviews are answered on their own as far as Auto-apply allows: drafted, and the happy ones posted", async () => {
    const location = await getLocation(t.ctx, owner.orgId, locationId);
    const url = `${base(owner)}/locations/${locationId}/reviews`;
    const waiting = and(eq(reviewsTable.locationId, locationId), sql`${reviewsTable.replyComment} is null`);
    const clearDrafts = () => t.ctx.db.delete(reviewDrafts).where(eq(reviewDrafts.locationId, locationId));
    const level = (l: "off" | "ask" | "on") => setAutoApply(t.ctx, owner.orgId, REPLY_ACTION, l, null);
    // One review is old: only the last month's are answered alone.
    const open = await t.ctx.db.select().from(reviewsTable).where(waiting);
    expect(open).toHaveLength(6);
    const old = open.find((r) => r.stars >= AUTO_STARS)!;
    await t.ctx.db.update(reviewsTable).set({ createdAt: new Date() }).where(waiting);
    await t.ctx.db
      .update(reviewsTable)
      .set({ createdAt: new Date(Date.now() - 90 * 86_400_000) })
      .where(and(waiting, eq(reviewsTable.reviewId, old.reviewId)));
    const happy = open.filter((r) => r.stars >= AUTO_STARS && r.reviewId !== old.reviewId).length;
    expect(happy).toBeGreaterThan(0);

    // Never set: ask first, so replies are drafted and nothing goes out.
    expect(await autoReply(t.ctx, location)).toEqual({ posted: 0, drafted: 5 });
    expect(await autoReply(t.ctx, location)).toEqual({ posted: 0, drafted: 0 }); // a draft is someone's to read
    expect((await call("GET", url, { headers: owner.headers })).body.autoReply).toBe("ask"); // the page is told, whoever looks
    await clearDrafts();

    await level("off");
    expect(await autoReply(t.ctx, location)).toEqual({ posted: 0, drafted: 0 });

    // On, but no model: plain wording never goes out unread.
    await level("on");
    expect(await autoReply(t.ctx, location)).toEqual({ posted: 0, drafted: 5 });
    await clearDrafts();

    // A reply that points somewhere else waits for a person too.
    t.ctx.textModel = { complete: async () => "Thanks! See www.example.com for more. The team" };
    try {
      expect(await autoReply(t.ctx, location)).toEqual({ posted: 0, drafted: 5 });
      await clearDrafts();
      // On, with a model: 4 and 5 stars are posted, lower ones are drafted for a person.
      t.ctx.textModel = { complete: async () => "So glad the visit went well. See you next time. The team" };
      expect(await autoReply(t.ctx, location)).toEqual({ posted: happy, drafted: 5 - happy });
    } finally {
      t.ctx.textModel = undefined;
    }
    const after = (await call("GET", `${url}?reply=replied&pageSize=100`, { headers: owner.headers })).body;
    const auto = after.reviews.filter((r: { reply: { auto: boolean } }) => r.reply.auto);
    expect(auto).toHaveLength(happy);
    expect(auto.every((r: { stars: number }) => r.stars >= AUTO_STARS)).toBe(true);
    const log = await t.ctx.db
      .select({ summary: activity.summary, actorType: activity.actorType })
      .from(activity)
      .where(and(eq(activity.organizationId, owner.orgId), sql`${activity.summary} like '%on its own%'`));
    expect(log).toEqual([{ summary: expect.stringContaining(`Replied to ${happy} review`), actorType: "system" }]);

    // A person changing an automatic reply makes it theirs.
    const one = auto[0].id;
    await call("PUT", `${url}/${one}/reply`, { headers: owner.headers, body: { comment: "Thank you, see you soon." } });
    const mine = (await call("GET", `${url}?reply=replied&pageSize=100`, { headers: owner.headers })).body.reviews;
    expect(mine.find((r: { id: string }) => r.id === one).reply.auto).toBe(false);

    // Put the sample reviews back as they were.
    for (const r of open) await call("DELETE", `${url}/${r.reviewId}/reply`, { headers: owner.headers });
    await clearDrafts();
    for (const r of open)
      await t.ctx.db
        .update(reviewsTable)
        .set({ createdAt: r.createdAt })
        .where(and(eq(reviewsTable.locationId, locationId), eq(reviewsTable.reviewId, r.reviewId)));
    await level("ask");
    await call("GET", url, { headers: owner.headers }); // the to-do comes back
  });

  test("in chat: reviews are read, and a reply is proposed as a Task that posts it and can be undone", async () => {
    const caller = await callerFor(t.ctx, owner.headers, owner.orgId);
    const turn = { conversationId: crypto.randomUUID(), page: null };
    const run = (name: string, input: Record<string, unknown> = {}) => {
      const tool = toolsOf(t.ctx).find((x) => x.name === name)!;
      return tool.run(t.ctx, caller, tool.input.parse(input), turn) as Promise<Record<string, any>>;
    };
    const tasks = `/api/v1/organizations/${owner.orgId}/tasks`;

    const waiting = await run("seo.reviews");
    expect(waiting).toMatchObject({ linked: true, noReply: 6, draftsWaiting: 0 });
    expect(waiting.reviews).toHaveLength(6);
    expect(waiting.reviews[0].stars).toBeLessThanOrEqual(2); // the unhappy ones first
    expect((await run("seo.reviews", { stars: [5], show: "all" })).reviews.every((r: { stars: number }) => r.stars === 5)).toBe(true);

    const pick = waiting.reviews[0];
    const r = await run("seo.reply_to_review", {
      review: pick.id,
      reply: "We're sorry about the wait. Please call us so we can put it right.",
    });
    expect(r.applied).toBe(false); // publishing asks first
    expect((await run("seo.reviews")).noReply).toBe(6);
    expect((await run("seo.reply_to_review", { review: "nope", reply: "Thank you." }).catch((e) => e)).status).toBe(404);

    expect((await call("POST", `${tasks}/${r.taskId}/apply`, { headers: owner.headers })).status).toBe(200);
    const replied = await run("seo.reviews", { show: "replied" });
    expect(replied.noReply).toBe(5);
    expect(replied.reviews.find((x: { id: string }) => x.id === pick.id).reply).toMatchObject({
      text: expect.stringContaining("sorry about the wait"),
      postedAutomatically: false,
    });
    expect((await call("POST", `${tasks}/${r.taskId}/undo`, { headers: owner.headers })).status).toBe(200);
    expect((await run("seo.reviews")).noReply).toBe(6);
  });

  test("the plays say how many to-dos each made", async () => {
    const res = await call("GET", `${base(owner)}/locations/${locationId}/plays`, { headers: owner.headers });
    expect(res.status).toBe(200);
    const byId = Object.fromEntries(res.body.map((p: { id: string; open: number }) => [p.id, p]));
    expect(byId["service-list"].open + byId["service-list"].done).toBeGreaterThan(0);
    // Each play says what it still needs to look; the To-do list groups the to-dos themselves.
    expect(byId["service-list"].blocked).toBeNull();
    expect(byId["review-replies"]).toMatchObject({ status: "built", done: 0 });
    expect(byId["review-replies"].open).toBe(1); // the sample reviews are waiting again
  });

  test("dismissed to-dos don't come back", async () => {
    const s = await call("GET", `${base(owner)}/locations/${locationId}/todos`, { headers: owner.headers });
    // Any to-do will do, but a site fix: the site audit tests after this one read theirs.
    const one = s.body.open.find((x: { kind: string }) => x.kind !== "site_fix");
    await call("POST", `${base(owner)}/todos/${one.id}/dismiss`, { headers: owner.headers });
    await generateTodos(t.ctx, owner.orgId, locationId);
    const again = await call("GET", `${base(owner)}/locations/${locationId}/todos`, { headers: owner.headers });
    expect(again.body.open.map((x: { id: string }) => x.id)).not.toContain(one.id);
  });

  test("disconnecting Google unlinks every Location, from Search settings or from Settings → Connections", async () => {
    const linkedNow = async () =>
      (await call("GET", `${base(owner)}/locations/${locationId}/overview`, { headers: owner.headers })).body.location.profileLinked;
    const relink = async () => {
      await call("POST", `/api/v1/organizations/${owner.orgId}/connections/oauth/google_business`, {
        headers: owner.headers,
        body: { returnTo: "/seo" },
      });
      await call("PUT", `${base(owner)}/locations/${locationId}/profile`, { headers: owner.headers, body: {} });
    };
    expect(await linkedNow()).toBe(true);

    const gone = await call("DELETE", `${base(owner)}/profile/connection`, { headers: owner.headers });
    expect(gone.body).toEqual({ disconnected: true });
    expect(await linkedNow()).toBe(false);
    expect((await call("GET", `${base(owner)}/profile/locations`, { headers: owner.headers })).body.connected).toBe(false);
    expect((await call("DELETE", `${base(owner)}/profile/connection`, { headers: owner.headers })).body).toEqual({ disconnected: false });

    // From Settings → Connections the Connection is revoked without SEO's route; the event unlinks the Location.
    await relink();
    expect(await linkedNow()).toBe(true);
    const conn = (await listConnections(t.ctx, owner.orgId)).find((c) => c.providerId === "google_business")!;
    await disconnect(t.ctx, owner.orgId, conn.id, owner.userId);
    await drainOutbox(t.ctx.db);
    expect(await linkedNow()).toBe(false);

    await relink(); // the tests after this one expect it linked
  });
});

describe("the site audit", () => {
  const url = () => `${base(owner)}/locations/${locationId}`;
  const siteFixes = async (code: string) =>
    (
      await t.ctx.db
        .select()
        .from(todos)
        .where(and(eq(todos.locationId, locationId), eq(todos.kind, "site_fix")))
    ).filter((s) => (s.payload as { code: string }).code === code);

  test("the first cycle audited the website: health, and each kind of issue worst first", async () => {
    const res = await call("GET", `${url()}/results/audit`, { headers: owner.headers });
    expect(res.status).toBe(200);
    const { audit, issues, history, website } = res.body;
    expect(website).toBe("mapleandmaindental.com");
    expect(audit.pagesCrawled).toBeGreaterThan(10);
    expect(audit.health).toBeGreaterThan(0);
    expect(audit.health).toBeLessThan(100);
    expect(audit.before).toBeNull();
    expect(history).toHaveLength(1);
    const codes = issues.map((i: { code: string }) => i.code);
    expect(codes).toEqual(expect.arrayContaining(["no_local_schema", "broken_page", "no_llms_txt"]));
    expect(issues[0].severity).toBe("error");
    expect(audit.errors).toBe(issues.filter((i: { severity: string }) => i.severity === "error").length);
    expect(issues.find((i: { code: string }) => i.code === "no_local_schema")).toMatchObject({
      helps: ["maps", "ai"],
      per: "site",
      count: 1,
    });
  });

  test("errors and warnings join the To-do list as site fixes; notices stay on the audit page", async () => {
    const s = await call("GET", `${url()}/todos`, { headers: owner.headers });
    const fixes = s.body.open.filter((x: { kind: string }) => x.kind === "site_fix");
    const schema = fixes.find((x: { payload: { code: string } }) => x.payload.code === "no_local_schema");
    expect(schema).toMatchObject({ source: "audit", byHand: true, helps: "maps", helpsAll: ["maps", "ai"] });
    expect(schema.payload.snippet.text).toContain("Maple & Main Dental");
    expect(fixes.some((x: { payload: { code: string } }) => x.payload.code === "no_llms_txt")).toBe(false);
    const page = await call("GET", `${url()}/results/audit`, { headers: owner.headers });
    const row = page.body.issues.find((i: { code: string }) => i.code === "no_local_schema");
    expect(row.fix).toEqual({ todoId: schema.id, state: "open" });
    // A fix moving two checks counts on both pages' headers.
    const o = await call("GET", `${url()}/overview`, { headers: owner.headers });
    expect(o.body.site.health).toBe(page.body.audit.health);
  });

  test("one issue's page: how to fix it, since when, and every page it's on", async () => {
    const res = await call("GET", `${url()}/results/audit/broken_page`, { headers: owner.headers });
    expect(res.status).toBe(200);
    expect(res.body.found.count).toBe(res.body.pages.length);
    expect(res.body.pages[0]).toMatchObject({ url: "https://mapleandmaindental.com/summer-offer", statusCode: 404 });
    expect(res.body.fix.steps.length).toBeGreaterThan(0);
    expect(res.body.planned.state).toBe("open");
    const schema = await call("GET", `${url()}/results/audit/no_local_schema`, { headers: owner.headers });
    expect(schema.body.pages.map((p: { url: string }) => p.url)).toEqual(["https://mapleandmaindental.com/"]);
    expect(schema.body.fix.snippet.label).toBe("Local business markup");
    expect((await call("GET", `${url()}/results/audit/not_an_issue`, { headers: owner.headers })).status).toBe(404);
    expect((await call("GET", `${url()}/results/audit/Bad-Code`, { headers: owner.headers })).status).toBe(422);
  });

  test("marking a site fix done is a Task, and Undo puts it back", async () => {
    const [fix] = await siteFixes("no_local_schema");
    const done = await call("POST", `${base(owner)}/todos/${fix!.id}/apply`, { headers: owner.headers, body: {} });
    expect(done.status).toBe(200);
    const [row] = await t.ctx.db.select().from(todos).where(eq(todos.id, fix!.id));
    expect(row).toMatchObject({ status: "applied" });
    expect(row!.taskId).toBeTruthy();
    expect((await call("POST", `${base(owner)}/todos/${fix!.id}/undo`, { headers: owner.headers })).status).toBe(200);
    expect((await t.ctx.db.select().from(todos).where(eq(todos.id, fix!.id)))[0]!.status).toBe("open");
  });

  test("Check now audits when asked; a scheduled cycle audits once a week; a fix still found stays one fix", async () => {
    const res = await call("POST", `${url()}/check`, { headers: owner.headers, body: { kinds: ["audit"] } });
    expect(res.status).toBe(200);
    expect(res.body.kinds).toEqual(["audit"]);
    const made = await t.ctx.db.select().from(checks).where(eq(checks.runId, res.body.runId));
    expect(made.map((c) => [c.kind, c.calls])).toEqual([["audit", 1]]);
    await drain();
    expect(await t.ctx.db.select().from(siteAudits).where(eq(siteAudits.locationId, locationId))).toHaveLength(2);
    expect(await siteFixes("no_local_schema")).toHaveLength(1);
    const status = await call("GET", `${url()}/checks`, { headers: owner.headers });
    expect(status.body).toMatchObject({ website: "mapleandmaindental.com", auditPages: 500 });

    // The schedule's cycle names no kinds: it audits only when the last audit is a week old.
    const { checkIds } = await startCycle(t.ctx, owner.orgId, locationId, { queue: "standard" });
    const scheduled = await t.ctx.db.select().from(checks).where(inArray(checks.id, checkIds));
    expect(scheduled.map((c) => c.kind)).not.toContain("audit");
    await drain();
  });

  test("a fixed issue leaves the plan; if it comes back it's a new fix, which Auto-apply never marks done", async () => {
    const [latest] = await t.ctx.db
      .select()
      .from(siteAudits)
      .where(eq(siteAudits.locationId, locationId))
      .orderBy(sql`${siteAudits.checkedAt} desc`)
      .limit(1);
    // The latest audit no longer finds the broken page: it was fixed.
    await t.ctx.db.delete(auditIssues).where(and(eq(auditIssues.checkId, latest!.checkId), eq(auditIssues.code, "broken_page")));
    await generateTodos(t.ctx, owner.orgId, locationId);
    expect((await siteFixes("broken_page")).map((s) => s.status)).toEqual(["expired"]);

    // It breaks again. Auto-apply is on for what site fixes need, but a fix done by hand is never marked done for you.
    await writeSetting(t.ctx, "organization", owner.orgId, "autopilot", { "seo.track": "on" });
    const again = await call("POST", `${url()}/check`, { headers: owner.headers, body: { kinds: ["audit"] } });
    expect(again.status).toBe(200);
    await drain();
    await writeSetting(t.ctx, "organization", owner.orgId, "autopilot", {});
    expect((await siteFixes("broken_page")).map((s) => s.status).sort()).toEqual(["expired", "open"]);
  });
});

describe("key pages", () => {
  const url = () => `${base(owner)}/locations/${locationId}`;
  const view = async () => (await call("GET", `${url()}/results/key-pages`, { headers: owner.headers })).body;
  const termId = async (term: string) => (await view()).keywords.find((k: { term: string }) => k.term === term).id as string;

  test("before any key page: the crawl's links are read, and pages are suggested from the keywords, never the home page", async () => {
    const res = await call("GET", `${url()}/results/key-pages`, { headers: owner.headers });
    expect(res.status).toBe(200);
    if (process.env.SHOW_KEY_PAGES) console.log(JSON.stringify({ ...res.body, pages: res.body.pages.length }, null, 1));
    expect(res.body.audit.links).toBeGreaterThan(10);
    expect(res.body.keyPages).toEqual([]);
    expect(res.body.ideas.length).toBeGreaterThan(0);
    expect(res.body.ideas.map((i: { path: string }) => i.path)).not.toContain("/");
    // "dentist austin" is the home page's to rank for: no page is suggested for it.
    const terms = res.body.ideas.flatMap((i: { keywords: { term: string }[] }) => i.keywords.map((k) => k.term));
    expect(terms).not.toContain("dentist austin");
    expect(res.body.pages.length).toBeGreaterThan(5);
  });

  test("making a page a key page finds the pages about its keywords that don't link to it, as one To-do list item", async () => {
    const whitening = await termId("teeth whitening austin");
    const put = await call("PUT", `${url()}/key-pages`, {
      headers: owner.headers,
      body: { path: "https://mapleandmaindental.com/services/whitening/", keywordIds: [whitening] },
    });
    expect(put.status).toBe(200);
    const v = await view();
    expect(v.keyPages).toHaveLength(1);
    const [k] = v.keyPages;
    expect(k).toMatchObject({ path: "/services/whitening", keyword: "teeth whitening austin" });
    expect(k.keywords).toEqual([{ id: whitening, term: "teeth whitening austin" }]);
    expect(k.linksIn).toBeGreaterThan(0);
    expect(k.toAdd).toMatchObject({ kind: "add_link", source: "key_pages", byHand: true, helps: "keywords" });
    expect(k.toAdd.title).toBe('Link to /services/whitening from 1 page about "teeth whitening austin"');
    expect(k.toAdd.payload.from).toEqual([
      { url: "https://mapleandmaindental.com/blog/post-2", title: "Teeth Whitening: what to know (2)" },
    ]);
    // It's no longer suggested, and neither is its keyword.
    expect(v.ideas.map((i: { path: string }) => i.path)).not.toContain("/services/whitening");
    expect(v.keywords.find((kw: { id: string }) => kw.id === whitening).keyPageId).toBe(k.id);
    const plan = await call("GET", `${url()}/todos`, { headers: owner.headers });
    expect(plan.body.open.map((s: { id: string }) => s.id)).toContain(k.toAdd.id);
  });

  test("with Search Console linked, the pages to link from are the most clicked; disconnecting drops its numbers", async () => {
    const sc = `${url()}/search-console`;
    expect((await call("GET", sc, { headers: owner.headers })).body).toMatchObject({ connected: false });
    // A stub: the app has no OAuth client in tests. It answers for the website's domain, with the stub crawl's pages.
    const start = await call("POST", `/api/v1/organizations/${owner.orgId}/connections/oauth/google_search_console`, {
      headers: owner.headers,
      body: { returnTo: "/seo/settings" },
    });
    expect(start.body.url).toBe("/seo/settings?connected=google_search_console");
    expect((await call("GET", sc, { headers: owner.headers })).body).toMatchObject({
      connected: true,
      stub: true,
      match: "sc-domain:mapleandmaindental.com",
    });
    // Another site's property is never linked: its clicks aren't for the pages the audit crawls.
    expect((await call("PUT", sc, { headers: owner.headers, body: { site: "sc-domain:other.test" } })).status).toBe(404);
    const linked = await call("PUT", sc, { headers: owner.headers, body: {} });
    expect(linked.body).toEqual({ linked: "sc-domain:mapleandmaindental.com" });
    const located = (await call("GET", url(), { headers: owner.headers })).body;
    expect(located.searchConsole.property).toBe("sc-domain:mapleandmaindental.com");
    expect(located.searchConsole.syncedAt).not.toBeNull();
    expect((await t.ctx.db.select().from(siteSearchPages)).length).toBeGreaterThan(5);

    await generateTodos(t.ctx, owner.orgId, locationId);
    const [k] = (await view()).keyPages;
    const from = k.toAdd.payload.from as { url: string; clicks: number }[];
    expect(from.length).toBeGreaterThan(0);
    expect(from.every((f) => typeof f.clicks === "number")).toBe(true);
    expect(from.map((f) => f.clicks)).toEqual(from.map((f) => f.clicks).toSorted((a, b) => b - a));
    if (from.some((f) => f.clicks > 0)) expect(k.toAdd.evidence.join(" ")).toContain("From Search Console");

    const gone = await call("DELETE", `${base(owner)}/search-console/connection`, { headers: owner.headers });
    expect(gone.body).toEqual({ disconnected: true });
    expect((await call("GET", url(), { headers: owner.headers })).body.searchConsole).toBeNull();
    expect(await t.ctx.db.select().from(siteSearchPages)).toEqual([]);
    expect(await t.ctx.db.select().from(siteSearchQueries)).toEqual([]);
    await generateTodos(t.ctx, owner.orgId, locationId); // the tests after this one read the crawl's own pages
  });

  test("a suggested page turned down isn't suggested again; the home page and others' keywords are refused", async () => {
    const [idea] = (await view()).ideas;
    expect(idea).toBeDefined();
    expect((await call("POST", `${url()}/key-pages/decline`, { headers: owner.headers, body: { path: idea.path } })).status).toBe(200);
    expect((await view()).ideas.map((i: { path: string }) => i.path)).not.toContain(idea.path);
    const home = await call("PUT", `${url()}/key-pages`, { headers: owner.headers, body: { path: "/", keywordIds: [] } });
    expect(home.status).toBe(422);
    const stranger = await call("PUT", `${url()}/key-pages`, {
      headers: owner.headers,
      body: { path: "/about", keywordIds: ["01900000-0000-7000-8000-000000000000"] },
    });
    expect(stranger.status).toBe(422);
  });

  test("a link to add is marked done by hand; the crawl that finds it takes it out of the plan", async () => {
    const [k] = (await view()).keyPages;
    const first = k.toAdd;
    expect((await call("POST", `${base(owner)}/todos/${first.id}/apply`, { headers: owner.headers, body: {} })).status).toBe(200);
    expect((await view()).keyPages[0].done.id).toBe(first.id);
    expect((await call("POST", `${base(owner)}/todos/${first.id}/undo`, { headers: owner.headers })).status).toBe(200);

    // The site adds the links: the next crawl finds them, and the open to-do leaves the plan.
    const [audit] = await t.ctx.db
      .select()
      .from(siteAudits)
      .where(eq(siteAudits.locationId, locationId))
      .orderBy(desc(siteAudits.checkedAt))
      .limit(1);
    await t.ctx.db.insert(auditLinks).values(
      first.payload.from.map((f: { url: string }) => ({
        checkId: audit!.checkId,
        fromUrl: f.url,
        toUrl: first.payload.to,
        anchor: first.payload.keyword,
      })),
    );
    await generateTodos(t.ctx, owner.orgId, locationId);
    const [row] = await t.ctx.db.select().from(todos).where(eq(todos.id, first.id));
    expect(row!.status).toBe("expired");
  });

  test("a page turned down can still be made a key page; removed, it frees its keywords and its links to add", async () => {
    const freed = await termId("emergency dentist austin");
    const { id } = (
      await call("PUT", `${url()}/key-pages`, { headers: owner.headers, body: { path: "/blog/post-1", keywordIds: [freed] } })
    ).body;
    expect((await view()).keyPages.map((k: { path: string }) => k.path)).toContain("/blog/post-1");
    const open = (await view()).keyPages.find((k: { id: string }) => k.id === id).toAdd;
    expect((await call("DELETE", `${url()}/key-pages/${id}`, { headers: owner.headers })).status).toBe(200);
    const v = await view();
    expect(v.keyPages.map((k: { id: string }) => k.id)).not.toContain(id);
    expect(v.keywords.find((kw: { id: string }) => kw.id === freed).keyPageId).toBeNull();
    if (open) {
      const [row] = await t.ctx.db.select().from(todos).where(eq(todos.id, open.id));
      expect(row!.status).toBe("expired");
    }
  });
});

describe("backlinks", () => {
  const url = () => `${base(owner)}/locations/${locationId}`;
  const view = async () => (await call("GET", `${url()}/results/backlinks`, { headers: owner.headers })).body;
  const sitesOf = async (of: string) =>
    (await call("GET", `${url()}/results/backlinks/sites?of=${encodeURIComponent(of)}`, { headers: owner.headers })).body;
  type Row = {
    domain: string;
    name: string;
    you: boolean;
    listedAt: string | null;
    referringDomains: number | null;
    notYours: number | null;
  };

  test("Check now reads yours alone: no competitor is read until picked and asked for", async () => {
    const res = await call("POST", `${url()}/check`, { headers: owner.headers, body: { kinds: ["backlinks"] } });
    expect(res.status).toBe(200);
    await drain();
    const v = await view();
    expect(v.read).toMatchObject({ domain: "mapleandmaindental.com", brokenBacklinks: 3 });
    expect(v.compare).toHaveLength(1);
    expect(v.candidates.length).toBeGreaterThan(0);
    // Your list: each website opens to its exact pages, linking to your pages.
    const mine = await sitesOf("mapleandmaindental.com");
    expect(mine.you).toBe(true);
    const site = mine.sites.find((s: { pages: unknown[] }) => s.pages.length);
    expect(site.pages[0].url).toStartWith(`https://${site.domain}/`);
    expect(site.pages[0].to[0]).toMatchObject({ url: "https://mapleandmaindental.com/", you: true });
    // No competitor read, so nothing to ask yet; the gone pages are still to redirect.
    expect(v.toDo.open.filter((s: { kind: string }) => s.kind === "get_link")).toHaveLength(0);
  });

  test("competitors are picked from the rankings or typed; their totals come with your next read", async () => {
    const v = await view();
    const [a, b] = v.candidates;
    for (const c of [a, b]) expect((await call("POST", `${url()}/backlinks/rivals`, { headers: owner.headers, body: c })).status).toBe(200);
    expect(
      (await call("POST", `${url()}/backlinks/rivals`, { headers: owner.headers, body: { domain: "mapleandmaindental.com" } })).status,
    ).toBe(400);
    expect((await call("POST", `${url()}/backlinks/rivals`, { headers: owner.headers, body: { domain: "not a site" } })).status).toBe(400);
    let after = await view();
    expect(after.compare.filter((c: Row) => !c.you).map((c: Row) => c.name)).toEqual([a.name, b.name]);
    expect(after.compare.find((c: Row) => c.domain === a.domain).referringDomains).toBeNull();
    await call("POST", `${url()}/check`, { headers: owner.headers, body: { kinds: ["backlinks"] } });
    await drain();
    after = await view();
    const rival = after.compare.find((c: Row) => c.domain === a.domain);
    expect(rival.referringDomains).toBeGreaterThan(0);
    // Counted, not read: its list waits for Read links.
    expect(rival.listedAt).toBeNull();
    expect((await sitesOf(a.domain)).sites).toEqual([]);
  });

  test("Read links reads one competitor: every website linking to it, with its pages and whether it links to you", async () => {
    const v = await view();
    const [a, b] = v.compare.filter((c: Row) => !c.you);
    for (const c of [a, b]) {
      const res = await call("POST", `${url()}/backlinks/rivals/${c.domain}/read`, { headers: owner.headers, body: {} });
      expect(res.status).toBe(200);
      await drain();
    }
    const after = await view();
    const rival = after.compare.find((c: Row) => c.domain === a.domain);
    expect(rival.listedAt).not.toBeNull();
    expect(rival.notYours).toBeGreaterThan(0);
    const list = await sitesOf(a.domain);
    expect(list.sites.length).toBeGreaterThan(0);
    const gap = list.sites.filter((s: { linksToYou: boolean; spam: boolean }) => !s.linksToYou && !s.spam);
    expect(gap.length).toBe(rival.notYours);
    // Its pages link to the competitor, named.
    const withPages = gap.find((s: { pages: unknown[] }) => s.pages.length);
    expect(withPages.pages[0].to.some((t: { name: string }) => t.name === a.name)).toBe(true);
    // Spam is kept, flagged, and never counted as worth asking.
    expect(list.sites.some((s: { spam: boolean }) => s.spam)).toBe(true);
    // Not picked: not listed.
    expect((await call("GET", `${url()}/results/backlinks/sites?of=elsewhere.com`, { headers: owner.headers })).status).toBe(404);
  });

  test("the best links to get (five at most) and each gone page to redirect join the To-do list", async () => {
    const v = await view();
    const asks = v.toDo.open.filter((s: { kind: string }) => s.kind === "get_link");
    const redirects = v.toDo.open.filter((s: { kind: string }) => s.kind === "redirect");
    expect(asks.length).toBeGreaterThan(0);
    expect(asks.length).toBeLessThanOrEqual(5);
    expect(asks[0]).toMatchObject({ source: "backlinks", byHand: true, helpsAll: ["keywords", "maps"], play: "backlink-gap" });
    // With two competitors read, each links to both; each says where (its pages that link to them).
    for (const a of asks) {
      expect(a.payload.linksTo).toHaveLength(2);
      expect(a.payload.pages[0].url).toStartWith(`https://${a.payload.domain}/`);
    }
    const [rival] = v.compare.filter((c: Row) => !c.you);
    const list = await sitesOf(rival.domain);
    for (const a of asks) expect(list.sites.find((s: { domain: string }) => s.domain === a.payload.domain).state).toBe("open");
    expect(redirects.map((s: { payload: { path: string } }) => s.payload.path).toSorted()).toEqual([
      "/specials-2024",
      "/teeth-whitening-offer",
    ]);
    const gone = redirects.find((s: { payload: { path: string } }) => s.payload.path === "/specials-2024");
    expect(gone.play).toBe("broken-backlinks");
    expect(gone.title).toBe("Redirect /specials-2024: 2 websites link to a page that's gone");
    expect(gone.payload.to).toBe("/");
    // The whitening offer goes to the whitening page (a key page from the tests above, and the closest by name).
    expect(redirects.find((s: { payload: { path: string } }) => s.payload.path === "/teeth-whitening-offer").payload.to).toBe(
      "/services/whitening",
    );
  });

  test("a link marked done shows as done; removing a competitor takes its asks off the list", async () => {
    const v = await view();
    const [done] = v.toDo.open.filter((s: { kind: string }) => s.kind === "get_link");
    expect((await call("POST", `${base(owner)}/todos/${done.id}/apply`, { headers: owner.headers, body: {} })).status).toBe(200);
    const [a, b] = v.compare.filter((c: Row) => !c.you);
    expect((await sitesOf(a.domain)).sites.find((s: { domain: string }) => s.domain === done.payload.domain).state).toBe("done");
    // One competitor left: an ask needs only it, and the ones that leaned on the other expire.
    expect((await call("DELETE", `${url()}/backlinks/rivals/${b.domain}`, { headers: owner.headers })).status).toBe(200);
    await generateTodos(t.ctx, owner.orgId, locationId);
    const after = await view();
    expect(after.compare.map((c: Row) => c.domain)).not.toContain(b.domain);
    const open = await t.ctx.db
      .select()
      .from(todos)
      .where(and(eq(todos.locationId, locationId), eq(todos.kind, "get_link")));
    const kept = new Set(
      (await sitesOf(a.domain)).sites.filter((s: { linksToYou: boolean }) => !s.linksToYou).map((s: { domain: string }) => s.domain),
    );
    for (const s of open.filter((x) => x.status === "open")) expect(kept.has((s.payload as { domain: string }).domain)).toBe(true);
  });
});

describe("the worker's fallback and the costs page", () => {
  test("a check left running with nothing waiting is found and filed", async () => {
    const [c] = await t.ctx.db.select().from(checks).where(eq(checks.locationId, locationId)).limit(1);
    await t.ctx.db
      .update(checks)
      .set({ status: "running", queuedAt: new Date(Date.now() - 10 * 60_000) })
      .where(eq(checks.id, c!.id));
    expect(await dueChecks(t.ctx)).toContain(c!.id);
    await t.ctx.db.update(checks).set({ status: "done" }).where(eq(checks.id, c!.id));
    expect(await dueChecks(t.ctx)).not.toContain(c!.id);
  });

  test("app admins see each Location's monthly cost from what it tracks", async () => {
    const admin = await adminSession(t.ctx);
    const res = await call("GET", "/api/v1/admin/seo/costs", { headers: admin.headers });
    expect(res.status).toBe(200);
    const loc = res.body.locations.find((l: { id: string }) => l.id === locationId);
    const kws = await t.ctx.db
      .select()
      .from(keywords)
      .where(and(eq(keywords.locationId, locationId), eq(keywords.active, true)));
    expect(loc.keywords).toBe(kws.length);
    expect(loc.estimate.total).toBeGreaterThan(0);
    expect(res.body.thisMonth.find((o: { organizationId: string }) => o.organizationId === owner.orgId).costMicros).toBeGreaterThan(0);
    expect((await call("GET", "/api/v1/admin/seo/costs", { headers: owner.headers })).status).toBe(403);
  });
});

describe("who may do what", () => {
  test("a Viewer sees the pages and changes nothing; an Editor tracks and publishes but can't add Locations", async () => {
    const viewer = await userSession(t.ctx);
    await addMember(t.ctx, owner.orgId, viewer.userId, "viewer");
    const v = { ...viewer, orgId: owner.orgId };
    expect((await call("GET", `${base(v)}/locations/${locationId}/overview`, { headers: v.headers })).status).toBe(200);
    expect(
      (await call("POST", `${base(v)}/locations/${locationId}/keywords`, { headers: v.headers, body: { terms: ["x dentist"] } })).status,
    ).toBe(403);
    expect((await call("POST", `${base(v)}/locations/${locationId}/launch`, { headers: v.headers })).status).toBe(403);

    const editor = await userSession(t.ctx);
    await addMember(t.ctx, owner.orgId, editor.userId, "editor");
    const e = { ...editor, orgId: owner.orgId };
    expect(
      (await call("POST", `${base(e)}/locations/${locationId}/keywords`, { headers: e.headers, body: { terms: ["kids dentist austin"] } }))
        .status,
    ).toBe(200);
    expect((await call("POST", `${base(e)}/locations`, { headers: e.headers, body: { name: "X", lat: 1, lng: 1 } })).status).toBe(403);
  });

  test("another Organization can't see or touch this one's Locations", async () => {
    const other = await ownerSession(t.ctx, { orgName: "Other" });
    await assignPlanManually(t.ctx, other.orgId, "local");
    expect((await call("GET", `${base(other)}/locations/${locationId}/overview`, { headers: other.headers })).status).toBe(404);
    expect((await call("GET", `/api/v1/organizations/${owner.orgId}/seo/locations`, { headers: other.headers })).status).toBe(403);
    const [kw] = await t.ctx.db.select().from(keywords).where(eq(keywords.locationId, locationId));
    expect((await call("DELETE", `${base(other)}/locations/${locationId}/keywords/${kw!.id}`, { headers: other.headers })).status).toBe(
      404,
    );
  });

  test("without SEO in the Plan, nothing answers", async () => {
    const other = await ownerSession(t.ctx, { orgName: "No SEO" });
    await upsertPlan(t.ctx, { id: "none", name: "None", entitlements: {}, meters: [] });
    await assignPlanManually(t.ctx, other.orgId, "none");
    expect((await call("GET", `${base(other)}/locations`, { headers: other.headers })).status).toBe(403);
  });

  test("the pingback must carry the check's signature", async () => {
    const [c] = await t.ctx.db.select().from(checks).limit(1);
    expect((await call("GET", `/api/v1/seo/checks/${c!.id}/ready?sig=nope&task=1`)).status).toBe(401);
  });
});
