// SEO's routes. Everything a Member does is under /api/v1/organizations/:orgId/seo and checks two things first: the
// Role allows the action (access.ts), and SEO is on for the Organization (feature, Plan and module). Three more:
//   GET /api/v1/seo/checks/:checkId/ready   the provider's pingback: a task is ready (signed, no session)
//   POST /api/v1/seo/google/notices         Google's notice of a new review, by Pub/Sub push (a token, no session)
//   GET /api/v1/admin/seo/costs             what search data costs, for app admins

import { Elysia, t } from "elysia";
import { weekdays } from "@app/integrations";
import { AppError, ids, invalid, safeEqual, type AppContext } from "@app/kernel";
import { requireAllowed, type Caller } from "@app/shared";
import { assertFeatureOn } from "@app/features";
import { FEATURE, planLimits, SEO, type SeoAction } from "./access";
import { costs } from "./admin/costs";
import { bareDomain, COLLECT_JOB, pingbackSignature, startCycle } from "./checks/cycle";
import { queueScopedCheck } from "./checks/jobs";
import { checkStatus, idleKinds, rankingKinds } from "./checks/status";
import { createLocation, getLocation, getLocationView, linkProfile, listLocations, setStatus, updateLocation } from "./locations/service";
import {
  detailsFor,
  findBusiness,
  ideasFor,
  launch,
  nearbyCompetitors,
  progressOf,
  searchCategories,
  searchCityList,
} from "./onboarding/service";
import { profileHealth } from "./profile/completeness";
import {
  changeDetails,
  changeHours,
  disconnectGoogle,
  linkLocationProfile,
  readProfile,
  profileLocations,
  syncProfileMetrics,
} from "./profile/service";
import { suggestDescription, suggestServices } from "./profile/suggest";
import { disconnectSearchConsole, linkSearchConsole, searchProperties } from "./search-console/service";
import {
  discardDraft,
  DRAFT_BATCH,
  draftMany,
  draftReply,
  listReviews,
  removeReply,
  reviewCounts,
  replyToReview,
  reviewIds,
  SEND_BATCH,
  sendDrafts,
} from "./reviews/service";
import type { ReviewFilter } from "./reviews/query";
import { aiPage } from "./results/ai";
import { competitorsPage } from "./results/competitors";
import { competitorGaps, gapsAcross, topCompetitors } from "./results/gaps";
import { keywordsPage } from "./results/keywords";
import { mapsKeyword, mapsSummary } from "./results/maps";
import { overview } from "./results/overview";
import { placeInsight } from "./results/place";
import { auditIssue, auditPage } from "./audit/results";
import { declineKeyPage, keyPagesView, removeKeyPage, setKeyPage } from "./key-pages/service";
import { addRival, backlinkSitesView, backlinksView, pickedRivals, removeRival } from "./backlinks/service";
import { plays } from "./plays";
import { receiveNotice, type PushBody } from "./reviews/notices";
import { refreshEmergency, refreshLinksToAdd, refreshReviewReplies, todosFromPlace } from "./plays/run";
import { actionFor, applyTodo, dismissTodo, listTodos, openTotal, playsFor, undoTodo } from "./todos/service";
import {
  addKeywords,
  addQuestions,
  listKeywords,
  listOverrides,
  listQuestions,
  removeKeyword,
  removeOverride,
  removeQuestion,
  setOverride,
} from "./tracking/service";

const place = t.Object({
  placeId: t.String({ minLength: 1 }),
  name: t.String({ minLength: 1, maxLength: 200 }),
  address: t.String({ maxLength: 300 }),
  lat: t.Number(),
  lng: t.Number(),
  countryCode: t.Nullable(t.String()),
  city: t.Nullable(t.String()),
  timezone: t.Nullable(t.String()),
  website: t.Nullable(t.String()),
  phone: t.Nullable(t.String()),
  category: t.Nullable(t.String()),
  rating: t.Nullable(t.Number()),
  reviewCount: t.Nullable(t.Number()),
});
const coordinates = t.Object({ lat: t.Number(), lng: t.Number() });
const every = t.Union([t.Literal("daily"), t.Literal("weekly"), t.Literal("monthly")]);
const engine = t.Union([t.Literal("chatgpt"), t.Literal("google_ai"), t.Literal("perplexity")]);
const source = t.Union([t.Literal("onboarding"), t.Literal("manual")]);
const status = t.Union([t.Literal("active"), t.Literal("paused"), t.Literal("archived")]);
const channel = t.Union([t.Literal("maps"), t.Literal("google"), t.Literal("ai")]);
const checkKind = t.Union([t.Literal("maps"), t.Literal("organic"), t.Literal("ai"), t.Literal("audit"), t.Literal("backlinks")]);
const overrideAction = t.Union([t.Literal("added"), t.Literal("hidden")]);

export function seoRoutes(ctx: AppContext) {
  /** The Role allows it, and SEO is on for this Organization. */
  const gate = async (caller: Caller, action: SeoAction) => {
    requireAllowed(caller, SEO, action);
    await assertFeatureOn(ctx, caller.orgId, FEATURE);
  };
  const dayType = t.UnionEnum([...weekdays]);
  // The filters of the Reviews page, as they arrive in a query string ("stars=1,2").
  const reviewFilterQuery = {
    // Not UnionEnum: it fills in its first value when the query leaves the filter out.
    reply: t.Optional(t.Union([t.Literal("open"), t.Literal("drafted"), t.Literal("replied"), t.Literal("all")])),
    stars: t.Optional(t.String({ pattern: "^[1-5](,[1-5]){0,4}$" })),
    since: t.Optional(t.Integer({ minimum: 1, maximum: 3650 })),
    q: t.Optional(t.String({ maxLength: 100 })),
  };
  const reviewFilter = (q: { reply?: ReviewFilter["reply"]; stars?: string; since?: number; q?: string }): ReviewFilter => ({
    reply: q.reply ?? "all",
    stars: q.stars ? q.stars.split(",").map(Number) : [],
    sinceDays: q.since ?? null,
    q: q.q ?? "",
  });
  const loc = ids("locationId");
  // A review's id is Google's own, not a UUID; only plain id characters are let through.
  const reviewParams = t.Object({ ...loc.properties, reviewId: t.String({ pattern: "^[A-Za-z0-9_-]{1,200}$" }) });
  const actor = (caller: Caller) => ({ organizationId: caller.orgId, userId: caller.userId, actorType: "member" as const });

  const member = new Elysia({ name: "seo" }).group("/api/v1/organizations/:orgId/seo", (g) =>
    g
      .use(ctx.orgGuard!)
      // ---------- Plays ----------
      .get(
        "/plays",
        async ({ caller }) => {
          await gate(caller, "view");
          return plays;
        },
        { detail: { summary: "The plays: the ways to rank better the app knows, and how far each is built" } },
      )
      .get(
        "/locations/:locationId/plays",
        async ({ caller, params }) => {
          await gate(caller, "view");
          return playsFor(ctx, caller.orgId, params.locationId);
        },
        { params: loc, detail: { summary: "The plays, with how many to-dos each made for this location" } },
      )

      // ---------- Locations ----------
      .get(
        "/locations",
        async ({ caller }) => {
          await gate(caller, "view");
          return listLocations(ctx, caller.orgId);
        },
        { params: ids(), detail: { summary: "The Organization's Locations in SEO" } },
      )
      .post(
        "/locations",
        async ({ caller, body }) => {
          await gate(caller, "manage");
          return { id: await createLocation(ctx, caller.orgId, caller.userId, body) };
        },
        {
          params: ids(),
          body: t.Object({
            place: t.Optional(t.Nullable(place)),
            name: t.String({ minLength: 1, maxLength: 200 }),
            lat: t.Number(),
            lng: t.Number(),
            address: t.Optional(t.Nullable(t.String())),
            city: t.Optional(t.Nullable(t.String())),
            timezone: t.Optional(t.Nullable(t.String())),
            countryCode: t.Optional(t.Nullable(t.String({ minLength: 2, maxLength: 2 }))),
            website: t.Optional(t.Nullable(t.String())),
            services: t.Optional(t.Array(t.String({ maxLength: 80 }), { maxItems: 40 })),
          }),
          detail: { summary: "Add a Location as a draft (nothing is checked until it's launched)" },
        },
      )
      .get(
        "/locations/:locationId",
        async ({ caller, params }) => {
          await gate(caller, "view");
          return getLocationView(ctx, caller.orgId, params.locationId);
        },
        { params: loc, detail: { summary: "One Location" } },
      )
      .patch(
        "/locations/:locationId",
        async ({ caller, params, body }) => {
          await gate(caller, "manage");
          await updateLocation(ctx, caller.orgId, caller.userId, params.locationId, body);
          // A yes writes the emergency to-dos now, from what's stored: no wait for the next check, and no paid search.
          // The answer is saved either way, so a failure here only delays them to the next check.
          if (body.takesEmergencies === true)
            await refreshEmergency(ctx, caller.orgId, params.locationId).catch((err) =>
              console.error(`seo emergency ${params.locationId}:`, err),
            );
          return getLocationView(ctx, caller.orgId, params.locationId);
        },
        {
          params: loc,
          body: t.Object({
            name: t.Optional(t.String({ minLength: 1, maxLength: 200 })),
            website: t.Optional(t.Nullable(t.String())),
            services: t.Optional(t.Array(t.String({ maxLength: 80 }), { maxItems: 40 })),
            /** Google's categories and places to track, as picked at Setup. */
            categories: t.Optional(t.Array(t.String({ maxLength: 120 }), { maxItems: 10 })),
            cities: t.Optional(t.Array(t.String({ maxLength: 120 }), { maxItems: 10 })),
            /** Whether the business takes emergency or same-day work: the emergency play runs only on a yes. */
            takesEmergencies: t.Optional(t.Boolean()),
            gridSize: t.Optional(t.Number()),
            gridRadiusM: t.Optional(t.Number()),
            checkEvery: t.Optional(every),
            engines: t.Optional(t.Array(engine)),
          }),
          detail: { summary: "Change a Location: name, website, services, and how its checks run (within the Plan)" },
        },
      )
      .post(
        "/locations/:locationId/launch",
        async ({ caller, params }) => {
          await gate(caller, "manage");
          return launch(ctx, caller.orgId, caller.userId, params.locationId);
        },
        { params: loc, detail: { summary: "Start a Location's checks: the first one runs now" } },
      )
      .post(
        "/locations/:locationId/status",
        async ({ caller, params, body }) => {
          await gate(caller, "manage");
          await setStatus(ctx, caller.orgId, caller.userId, params.locationId, body.status);
          return { ok: true };
        },
        { params: loc, body: t.Object({ status }), detail: { summary: "Pause, resume or remove a Location" } },
      )
      .post(
        "/locations/:locationId/check",
        async ({ caller, params, body }) => {
          await gate(caller, "manage");
          const l = await getLocation(ctx, caller.orgId, params.locationId);
          if (l.status !== "active") throw new AppError(409, "conflict", "Start this location's checks first.");
          const kinds = await idleKinds(ctx, l.id, body.kinds ?? rankingKinds);
          if (!kinds.length) throw new AppError(409, "conflict", "Already checking. Results come in over the next few minutes.");
          const { runId } = await startCycle(ctx, caller.orgId, l.id, { queue: "standard", kinds, trigger: "manual", by: caller.userId });
          return { runId, kinds };
        },
        {
          params: loc,
          body: t.Object({ kinds: t.Optional(t.Array(checkKind, { minItems: 1, uniqueItems: true })) }),
          detail: {
            summary:
              "Check a Location now, outside its schedule: the kinds named (`audit` crawls its website, `backlinks` reads who links to it), or its rankings (a kind already running is skipped)",
          },
        },
      )
      .get(
        "/locations/:locationId/checks",
        async ({ caller, params }) => {
          await gate(caller, "view");
          return checkStatus(ctx, caller.orgId, params.locationId);
        },
        { params: loc, detail: { summary: "Each kind of check: when it last finished, and whether one is running" } },
      )
      .get(
        "/locations/:locationId/runs/:runId",
        async ({ caller, params }) => {
          await gate(caller, "view");
          return progressOf(ctx, caller.orgId, params.locationId, params.runId);
        },
        { params: ids("locationId", "runId"), detail: { summary: "How far a check cycle has got" } },
      )
      .get(
        "/limits",
        async ({ caller }) => {
          await gate(caller, "view");
          return planLimits(ctx, caller.orgId);
        },
        { params: ids(), detail: { summary: "What the Plan allows in SEO (null is unlimited)" } },
      )
      // ---------- Onboarding ----------
      .post(
        "/find",
        async ({ caller, body }) => {
          await gate(caller, "manage");
          return findBusiness(ctx, caller.orgId, body.query, body.near ?? null);
        },
        {
          params: ids(),
          body: t.Object({ query: t.String({ maxLength: 200 }), near: t.Optional(t.Nullable(coordinates)) }),
          detail: { summary: "Find a business on Google" },
        },
      )
      .get(
        "/categories",
        async ({ caller, query }) => {
          await gate(caller, "manage");
          return searchCategories(ctx, caller.orgId, query.q ?? "");
        },
        {
          query: t.Object({ q: t.Optional(t.String({ maxLength: 100 })) }),
          detail: { summary: "Google's business categories matching what's typed" },
        },
      )
      .get(
        "/locations/:locationId/cities",
        async ({ caller, params, query }) => {
          await gate(caller, "manage");
          return searchCityList(ctx, caller.orgId, params.locationId, query.q ?? "");
        },
        {
          params: loc,
          query: t.Object({ q: t.Optional(t.String({ maxLength: 100 })) }),
          detail: { summary: "Google's cities and towns matching what's typed, the business's own state first" },
        },
      )
      .get(
        "/locations/:locationId/details",
        async ({ caller, params }) => {
          await gate(caller, "manage");
          return detailsFor(ctx, caller.orgId, params.locationId);
        },
        { params: loc, detail: { summary: "The business's full Google Business Profile: categories and cities to pick from" } },
      )
      .get(
        "/locations/:locationId/ideas",
        async ({ caller, params, query }) => {
          await gate(caller, "manage");
          const list = (v?: string) => (v ? v.split("|").slice(0, 10) : []);
          return ideasFor(ctx, caller.orgId, params.locationId, { categories: list(query.categories), cities: list(query.cities) });
        },
        {
          params: loc,
          // Lists are joined with "|": a name can hold a comma, never a bar.
          query: t.Object({ categories: t.Optional(t.String({ maxLength: 1000 })), cities: t.Optional(t.String({ maxLength: 1000 })) }),
          detail: { summary: "What to track, suggested from the business and the categories and cities picked" },
        },
      )
      // ---------- Tracking ----------
      .get(
        "/locations/:locationId/keywords",
        async ({ caller, params }) => {
          await gate(caller, "view");
          return listKeywords(ctx, caller.orgId, params.locationId);
        },
        { params: loc, detail: { summary: "The keywords a Location tracks" } },
      )
      .post(
        "/locations/:locationId/keywords",
        async ({ caller, params, body }) => {
          await gate(caller, "track");
          const where = { maps: body.maps ?? true, organic: body.organic ?? true };
          if (!where.maps && !where.organic) throw invalid("Say where to search the keywords: Google Maps, Google search or both.");
          const added = await addKeywords(
            ctx,
            caller.orgId,
            caller.userId,
            params.locationId,
            body.terms,
            body.source ?? "manual",
            null,
            where,
          );
          await queueScopedCheck(ctx, caller.orgId, params.locationId, { keywordIds: added });
          return { added };
        },
        {
          params: loc,
          body: t.Object({
            terms: t.Array(t.String({ maxLength: 120 }), { minItems: 1, maxItems: 100 }),
            source: t.Optional(source),
            /** Searched on Google Maps from the grid, and on Google search; both when left out. */
            maps: t.Optional(t.Boolean()),
            organic: t.Optional(t.Boolean()),
          }),
          detail: { summary: "Track keywords (checked straight away when the Location is active)" },
        },
      )
      .delete(
        "/locations/:locationId/keywords/:keywordId",
        async ({ caller, params, query }) => {
          await gate(caller, "track");
          await removeKeyword(ctx, caller.orgId, caller.userId, params.locationId, params.keywordId, query.from);
          return { ok: true };
        },
        {
          params: ids("locationId", "keywordId"),
          // From one place only, or everywhere when left out.
          query: t.Object({ from: t.Optional(t.Union([t.Literal("maps"), t.Literal("organic")])) }),
          detail: { summary: "Stop tracking a keyword on Google Maps, Google search, or both (its history is kept)" },
        },
      )
      .get(
        "/locations/:locationId/questions",
        async ({ caller, params }) => {
          await gate(caller, "view");
          return listQuestions(ctx, caller.orgId, params.locationId);
        },
        { params: loc, detail: { summary: "The questions a Location asks the AI assistants" } },
      )
      .post(
        "/locations/:locationId/questions",
        async ({ caller, params, body }) => {
          await gate(caller, "track");
          const added = await addQuestions(ctx, caller.orgId, caller.userId, params.locationId, body.texts, body.source ?? "manual");
          await queueScopedCheck(ctx, caller.orgId, params.locationId, { questionIds: added });
          return { added };
        },
        {
          params: loc,
          body: t.Object({ texts: t.Array(t.String({ maxLength: 300 }), { minItems: 1, maxItems: 50 }), source: t.Optional(source) }),
          detail: { summary: "Ask the AI assistants questions (asked straight away when the Location is active)" },
        },
      )
      .delete(
        "/locations/:locationId/questions/:questionId",
        async ({ caller, params }) => {
          await gate(caller, "track");
          await removeQuestion(ctx, caller.orgId, caller.userId, params.locationId, params.questionId);
          return { ok: true };
        },
        { params: ids("locationId", "questionId"), detail: { summary: "Stop asking a question (its history is kept)" } },
      )
      .get(
        "/locations/:locationId/competitors/nearby",
        async ({ caller, params }) => {
          await gate(caller, "manage");
          return nearbyCompetitors(ctx, caller.orgId, params.locationId);
        },
        { params: loc, detail: { summary: "The businesses nearest to the Location in its main category, to pick competitors at setup" } },
      )
      .post(
        "/locations/:locationId/competitors/find",
        async ({ caller, params, body }) => {
          await gate(caller, "track");
          const l = await getLocation(ctx, caller.orgId, params.locationId);
          return findBusiness(ctx, caller.orgId, body.query, { lat: l.lat, lng: l.lng });
        },
        {
          params: loc,
          body: t.Object({ query: t.String({ maxLength: 200 }) }),
          detail: { summary: "Find a business near the Location, to add as a competitor" },
        },
      )
      .get(
        "/locations/:locationId/competitors/overrides",
        async ({ caller, params }) => {
          await gate(caller, "view");
          return listOverrides(ctx, caller.orgId, params.locationId);
        },
        { params: loc, detail: { summary: "Competitors added by hand, and ones hidden" } },
      )
      .post(
        "/locations/:locationId/competitors/overrides",
        async ({ caller, params, body }) => {
          await gate(caller, "track");
          const input =
            body.action === "added"
              ? { action: "added" as const, place: body.place! }
              : { action: "hidden" as const, placeId: body.placeId! };
          if ((input.action === "added" && !body.place) || (input.action === "hidden" && !body.placeId))
            throw new AppError(422, "invalid", "Name the business to add or hide.");
          return { id: await setOverride(ctx, caller.orgId, caller.userId, params.locationId, input) };
        },
        {
          params: loc,
          body: t.Object({ action: overrideAction, place: t.Optional(place), placeId: t.Optional(t.String({ format: "uuid" })) }),
          detail: { summary: "Add a competitor by hand, or hide one that was found" },
        },
      )
      .delete(
        "/locations/:locationId/competitors/overrides/:overrideId",
        async ({ caller, params }) => {
          await gate(caller, "track");
          await removeOverride(ctx, caller.orgId, params.locationId, params.overrideId);
          return { ok: true };
        },
        { params: ids("locationId", "overrideId"), detail: { summary: "Undo adding or hiding a competitor" } },
      )
      // ---------- Results ----------
      .get(
        "/locations/:locationId/overview",
        async ({ caller, params }) => {
          await gate(caller, "view");
          return overview(ctx, caller.orgId, params.locationId);
        },
        { params: loc, detail: { summary: "Where the Location stands: one number per check, and its Google Business Profile's results" } },
      )
      .get(
        "/locations/:locationId/results/maps",
        async ({ caller, params }) => {
          await gate(caller, "view");
          return mapsSummary(ctx, caller.orgId, params.locationId);
        },
        { params: loc, detail: { summary: "Google Maps ranking: every keyword's grid" } },
      )
      .get(
        "/locations/:locationId/results/maps/:keywordId",
        async ({ caller, params }) => {
          await gate(caller, "view");
          return mapsKeyword(ctx, caller.orgId, params.locationId, params.keywordId);
        },
        {
          params: ids("locationId", "keywordId"),
          detail: { summary: "One keyword's grid now and a month ago, who's ahead, and the last 90 days" },
        },
      )
      .get(
        "/locations/:locationId/places/:placeId",
        async ({ caller, params }) => {
          await gate(caller, "view");
          return placeInsight(ctx, caller.orgId, params.locationId, params.placeId);
        },
        {
          params: ids("locationId", "placeId"),
          detail: { summary: "One business up close: profile, reviews over 90 days, and where it stands on each Maps keyword" },
        },
      )
      .post(
        "/locations/:locationId/places/:placeId/suggest",
        async ({ caller, params }) => {
          await gate(caller, "track");
          return todosFromPlace(ctx, caller.orgId, params.locationId, params.placeId);
        },
        {
          params: ids("locationId", "placeId"),
          detail: {
            summary: "To-dos from one competitor: its categories you don't list, and services its customers mention, each to tick",
          },
        },
      )
      .get(
        "/locations/:locationId/results/search",
        async ({ caller, params }) => {
          await gate(caller, "view");
          return keywordsPage(ctx, caller.orgId, params.locationId);
        },
        { params: loc, detail: { summary: "Google search: positions and the first page per keyword" } },
      )
      .get(
        "/locations/:locationId/results/ai",
        async ({ caller, params }) => {
          await gate(caller, "view");
          return aiPage(ctx, caller.orgId, params.locationId);
        },
        { params: loc, detail: { summary: "AI answers: who each assistant names, per question" } },
      )
      .get(
        "/locations/:locationId/results/competitors",
        async ({ caller, params, query }) => {
          await gate(caller, "view");
          return competitorsPage(ctx, caller.orgId, params.locationId, query.channel ?? "maps");
        },
        {
          params: loc,
          query: t.Object({ channel: t.Optional(channel) }),
          detail: { summary: "Competitors in one channel, keyword by keyword" },
        },
      )
      .get(
        "/locations/:locationId/results/competitors/top",
        async ({ caller, params }) => {
          await gate(caller, "view");
          return topCompetitors(ctx, caller.orgId, params.locationId);
        },
        {
          params: loc,
          detail: { summary: "The few competitors ahead of you most across every channel, each with what they have that you don't" },
        },
      )
      .get(
        "/locations/:locationId/results/competitors/gaps",
        async ({ caller, params }) => {
          await gate(caller, "view");
          return gapsAcross(ctx, caller.orgId, params.locationId);
        },
        { params: loc, detail: { summary: "What the competitors ahead of you have that you don't, one row per thing compared" } },
      )
      .get(
        "/locations/:locationId/results/competitors/:placeId/gaps",
        async ({ caller, params }) => {
          await gate(caller, "view");
          return competitorGaps(ctx, caller.orgId, params.locationId, params.placeId);
        },
        { params: ids("locationId", "placeId"), detail: { summary: "One competitor's Google Business Profile beside yours" } },
      )
      .get(
        "/locations/:locationId/results/audit",
        async ({ caller, params }) => {
          await gate(caller, "view");
          return auditPage(ctx, caller.orgId, params.locationId);
        },
        { params: loc, detail: { summary: "Site audit: the website's health and each kind of issue, against the audit before" } },
      )
      .get(
        "/locations/:locationId/results/audit/:code",
        async ({ caller, params }) => {
          await gate(caller, "view");
          return auditIssue(ctx, caller.orgId, params.locationId, params.code);
        },
        {
          params: t.Object({ ...loc.properties, code: t.String({ pattern: "^[a-z_]{2,40}$" }) }),
          detail: { summary: "One kind of site issue: how to fix it, since when, and every page it's on" },
        },
      )
      // ---------- Backlinks ----------
      .get(
        "/locations/:locationId/results/backlinks",
        async ({ caller, params }) => {
          await gate(caller, "view");
          return backlinksView(ctx, caller.orgId, params.locationId);
        },
        {
          params: loc,
          detail: { summary: "Backlinks: you beside the competitors picked, competitors to pick, and the links worth getting" },
        },
      )
      .get(
        "/locations/:locationId/results/backlinks/sites",
        async ({ caller, params, query }) => {
          await gate(caller, "view");
          return backlinkSitesView(ctx, caller.orgId, params.locationId, query.of);
        },
        {
          params: loc,
          query: t.Object({ of: t.String({ minLength: 3, maxLength: 253 }) }),
          detail: { summary: "Every website linking to one business (yours or a picked competitor's), with its exact pages" },
        },
      )
      .post(
        "/locations/:locationId/backlinks/rivals",
        async ({ caller, params, body }) => {
          await gate(caller, "manage");
          return addRival(ctx, caller.orgId, params.locationId, body);
        },
        {
          params: loc,
          body: t.Object({ domain: t.String({ minLength: 3, maxLength: 253 }), name: t.Optional(t.String({ maxLength: 200 })) }),
          detail: { summary: "Pick a competitor to compare backlinks with (nothing is read until asked)" },
        },
      )
      .delete(
        "/locations/:locationId/backlinks/rivals/:domain",
        async ({ caller, params }) => {
          await gate(caller, "manage");
          await removeRival(ctx, caller.orgId, params.locationId, params.domain);
          return { ok: true };
        },
        {
          params: t.Object({ ...loc.properties, domain: t.String({ minLength: 3, maxLength: 253 }) }),
          detail: { summary: "Stop comparing backlinks with a competitor" },
        },
      )
      .post(
        "/locations/:locationId/backlinks/rivals/:domain/read",
        async ({ caller, params }) => {
          await gate(caller, "manage");
          const l = await getLocation(ctx, caller.orgId, params.locationId);
          if (l.status !== "active") throw new AppError(409, "conflict", "Start this location's checks first.");
          const domain = bareDomain(params.domain);
          if (!(await pickedRivals(ctx.db, l.id)).some((r) => r.domain === domain))
            throw new AppError(404, "not_found", "Pick that competitor first.");
          if (!(await idleKinds(ctx, l.id, ["backlinks"])).length)
            throw new AppError(409, "conflict", "Already reading backlinks. Try again in a minute.");
          const { runId } = await startCycle(ctx, caller.orgId, l.id, {
            queue: "standard",
            kinds: ["backlinks"],
            backlinksOf: domain,
            trigger: "manual",
            by: caller.userId,
          });
          return { runId, kinds: ["backlinks"] as const };
        },
        {
          params: t.Object({ ...loc.properties, domain: t.String({ minLength: 3, maxLength: 253 }) }),
          detail: { summary: "Read a picked competitor's links now: every website linking to it, with its pages" },
        },
      )
      // ---------- Key pages ----------
      .get(
        "/locations/:locationId/results/key-pages",
        async ({ caller, params }) => {
          await gate(caller, "view");
          return keyPagesView(ctx, caller.orgId, params.locationId);
        },
        {
          params: loc,
          detail: { summary: "Key pages: each with its keywords, links in and links to add, and the pages worth making key pages" },
        },
      )
      .put(
        "/locations/:locationId/key-pages",
        async ({ caller, params, body }) => {
          await gate(caller, "track");
          const r = await setKeyPage(ctx, caller.orgId, caller.userId, params.locationId, body);
          await refreshLinksToAdd(ctx, caller.orgId, params.locationId);
          return r;
        },
        {
          params: loc,
          body: t.Object({
            path: t.String({ minLength: 1, maxLength: 2000 }),
            keywordIds: t.Array(t.String({ format: "uuid" }), { maxItems: 100 }),
          }),
          detail: { summary: "Make a page a key page for some tracked keywords, or change its keywords" },
        },
      )
      .post(
        "/locations/:locationId/key-pages/decline",
        async ({ caller, params, body }) => {
          await gate(caller, "track");
          await declineKeyPage(ctx, caller.orgId, caller.userId, params.locationId, body.path);
          return { ok: true };
        },
        {
          params: loc,
          body: t.Object({ path: t.String({ minLength: 1, maxLength: 2000 }) }),
          detail: { summary: "Turn down a page suggested as a key page" },
        },
      )
      .delete(
        "/locations/:locationId/key-pages/:keyPageId",
        async ({ caller, params }) => {
          await gate(caller, "track");
          await removeKeyPage(ctx, caller.orgId, params.locationId, params.keyPageId);
          await refreshLinksToAdd(ctx, caller.orgId, params.locationId);
          return { ok: true };
        },
        {
          params: ids("locationId", "keyPageId"),
          detail: { summary: "Stop a page being a key page" },
        },
      )
      // ---------- To-dos ----------
      .get(
        "/locations/:locationId/todos",
        async ({ caller, params }) => {
          await gate(caller, "view");
          return listTodos(ctx, caller.orgId, params.locationId);
        },
        { params: loc, detail: { summary: "What to do next, and what was done in the last 30 days" } },
      )
      .get(
        "/locations/:locationId/counts",
        async ({ caller, params }) => {
          await gate(caller, "view");
          const l = await getLocation(ctx, caller.orgId, params.locationId);
          // Kept reviews only: this never waits on Google, so the sidebar can ask on every page.
          const [todos, reviews] = await Promise.all([openTotal(ctx, l.id), reviewCounts(ctx, l.id)]);
          return { todos, reviews: l.profile ? reviews.open : 0 };
        },
        { params: loc, detail: { summary: "What is waiting, for the sidebar: open to-dos and reviews without a reply" } },
      )
      .post(
        "/todos/:todoId/apply",
        async ({ caller, params, body }) => {
          await gate(caller, await actionFor(ctx, caller.orgId, params.todoId));
          await applyTodo(ctx, actor(caller), params.todoId, body ?? undefined);
          return { ok: true };
        },
        {
          params: ids("todoId"),
          body: t.Optional(
            t.Object({
              text: t.Optional(t.String({ maxLength: 1500 })),
              keep: t.Optional(t.Array(t.String({ minLength: 1, maxLength: 140 }), { maxItems: 20 })),
            }),
          ),
          detail: {
            summary: "Apply a to-do (a post's text can be edited first; one taken from a competitor adds only the names in `keep`)",
          },
        },
      )
      .post(
        "/todos/:todoId/dismiss",
        async ({ caller, params }) => {
          await gate(caller, "track");
          await dismissTodo(ctx, caller.orgId, caller.userId, params.todoId);
          return { ok: true };
        },
        { params: ids("todoId"), detail: { summary: "Not now: the to-do leaves the list" } },
      )
      .post(
        "/todos/:todoId/undo",
        async ({ caller, params }) => {
          await gate(caller, await actionFor(ctx, caller.orgId, params.todoId));
          await undoTodo(ctx, actor(caller), params.todoId);
          return { ok: true };
        },
        { params: ids("todoId"), detail: { summary: "Undo an applied to-do" } },
      )
      // ---------- Google Business Profile ----------
      .get(
        "/profile/locations",
        async ({ caller }) => {
          await gate(caller, "manage");
          return profileLocations(ctx, caller.orgId);
        },
        { params: ids(), detail: { summary: "The Google Business Profile locations the connected account manages" } },
      )
      .get(
        "/locations/:locationId/profile",
        async ({ caller, params }) => {
          await gate(caller, "view");
          return { profile: await readProfile(ctx, await getLocation(ctx, caller.orgId, params.locationId)) };
        },
        { params: loc, detail: { summary: "The Location's Google Business Profile as Google has it now (null when not linked)" } },
      )
      .get(
        "/locations/:locationId/profile/health",
        async ({ caller, params }) => {
          await gate(caller, "view");
          return profileHealth(ctx, await getLocation(ctx, caller.orgId, params.locationId));
        },
        {
          params: loc,
          detail: { summary: "How complete the linked Google Business Profile is: each check, what was found, and its open to-do" },
        },
      )
      .post(
        "/locations/:locationId/profile/suggest",
        async ({ caller, params, body }) => {
          await gate(caller, "publish");
          const l = await getLocation(ctx, caller.orgId, params.locationId);
          const profile = await readProfile(ctx, l);
          if (!profile) throw new AppError(409, "needs_connection", "Link this location's Google Business Profile first.");
          return body.field === "description"
            ? { field: "description" as const, ...(await suggestDescription(ctx, l, profile)) }
            : { field: "services" as const, ...(await suggestServices(ctx, l, profile)) };
        },
        {
          params: loc,
          body: t.Object({ field: t.Union([t.Literal("description"), t.Literal("services")]) }),
          detail: {
            summary: "A draft description or list of services for the profile, written by a model when one is set up (nothing is changed)",
          },
        },
      )
      .get(
        "/locations/:locationId/reviews",
        async ({ caller, params, query }) => {
          await gate(caller, "view");
          const l = await getLocation(ctx, caller.orgId, params.locationId);
          const view = await listReviews(ctx, l, {
            filter: reviewFilter(query),
            sort: query.sort ?? "newest",
            page: query.page ?? 1,
            pageSize: query.pageSize ?? 25,
            refresh: query.refresh === "1",
          });
          // The reviews were just brought up to date, so the to-do list can say the same without waiting for the next cycle.
          await refreshReviewReplies(ctx, l).catch((err) => console.error("seo.reviews to-do:", err));
          return view;
        },
        {
          params: loc,
          query: t.Object({
            ...reviewFilterQuery,
            // Not UnionEnum: it fills in its first value when the query leaves the order out.
            sort: t.Optional(
              t.Union([t.Literal("attention"), t.Literal("newest"), t.Literal("oldest"), t.Literal("lowest"), t.Literal("highest")]),
            ),
            page: t.Optional(t.Integer({ minimum: 1, maximum: 1000 })),
            pageSize: t.Optional(t.Integer({ minimum: 1, maximum: 100 })),
            refresh: t.Optional(t.Literal("1")),
          }),
          detail: {
            summary:
              "A page of the linked profile's Google reviews with the business's replies, filtered and ordered (kept in the database, brought up to date from Google first)",
          },
        },
      )
      .get(
        "/locations/:locationId/reviews/ids",
        async ({ caller, params, query }) => {
          await gate(caller, "publish");
          return { ids: await reviewIds(ctx, await getLocation(ctx, caller.orgId, params.locationId), reviewFilter(query), query.want) };
        },
        {
          params: loc,
          query: t.Object({ ...reviewFilterQuery, want: t.UnionEnum(["drafted", "undrafted"]) }),
          detail: {
            summary: "The ids of the reviews with no reply that match the filters, with or without a kept draft: what a batch acts on",
          },
        },
      )
      .post(
        "/locations/:locationId/reviews/draft-all",
        async ({ caller, params, body }) => {
          await gate(caller, "publish");
          return draftMany(ctx, await getLocation(ctx, caller.orgId, params.locationId), body.ids);
        },
        {
          params: loc,
          body: t.Object({ ids: t.Array(t.String({ pattern: "^[A-Za-z0-9_-]{1,200}$" }), { minItems: 1, maxItems: DRAFT_BATCH }) }),
          detail: { summary: "Draft replies for these reviews (reviews with a reply or a draft are left); nothing is sent" },
        },
      )
      .post(
        "/locations/:locationId/reviews/send-drafts",
        async ({ caller, params, body }) => {
          await gate(caller, "publish");
          return sendDrafts(ctx, await getLocation(ctx, caller.orgId, params.locationId), caller.userId, body.ids);
        },
        {
          params: loc,
          body: t.Object({ ids: t.Array(t.String({ pattern: "^[A-Za-z0-9_-]{1,200}$" }), { minItems: 1, maxItems: SEND_BATCH }) }),
          detail: { summary: "Send the kept drafts for these reviews to Google, as they are kept; those that can't be sent are reported" },
        },
      )
      .delete(
        "/locations/:locationId/reviews/:reviewId/draft",
        async ({ caller, params }) => {
          await gate(caller, "publish");
          await discardDraft(ctx, await getLocation(ctx, caller.orgId, params.locationId), params.reviewId);
          return { ok: true };
        },
        { params: reviewParams, detail: { summary: "Throw away the kept draft reply to a review" } },
      )
      .post(
        "/locations/:locationId/reviews/:reviewId/draft",
        async ({ caller, params, body }) => {
          await gate(caller, "publish");
          return draftReply(ctx, await getLocation(ctx, caller.orgId, params.locationId), params.reviewId, body?.note);
        },
        {
          params: reviewParams,
          body: t.Optional(t.Object({ note: t.Optional(t.String({ maxLength: 500 })) })),
          detail: { summary: "A draft reply to one review, written by a model when one is set up (nothing is sent)" },
        },
      )
      .put(
        "/locations/:locationId/reviews/:reviewId/reply",
        async ({ caller, params, body }) => {
          await gate(caller, "publish");
          await replyToReview(ctx, await getLocation(ctx, caller.orgId, params.locationId), caller.userId, params.reviewId, body.comment);
          return { ok: true };
        },
        {
          params: reviewParams,
          body: t.Object({ comment: t.String({ maxLength: 5000 }) }),
          detail: { summary: "Reply to a review on Google, or replace the reply it has; it goes out under the business's name at once" },
        },
      )
      .delete(
        "/locations/:locationId/reviews/:reviewId/reply",
        async ({ caller, params }) => {
          await gate(caller, "publish");
          await removeReply(ctx, await getLocation(ctx, caller.orgId, params.locationId), caller.userId, params.reviewId);
          return { ok: true };
        },
        { params: reviewParams, detail: { summary: "Take down the business's reply to a review; the review stays" } },
      )
      .put(
        "/locations/:locationId/profile/details",
        async ({ caller, params, body }) => {
          await gate(caller, "publish");
          await changeDetails(ctx, await getLocation(ctx, caller.orgId, params.locationId), caller.userId, body);
          return { ok: true };
        },
        {
          params: loc,
          body: t.Object({
            primaryCategory: t.Optional(t.String({ maxLength: 200 })),
            additionalCategories: t.Optional(t.Array(t.String({ maxLength: 200 }), { maxItems: 20 })),
            description: t.Optional(t.String({ maxLength: 2000 })),
            services: t.Optional(
              t.Array(t.Object({ label: t.String({ maxLength: 300 }), description: t.String({ maxLength: 1000 }) }), { maxItems: 200 }),
            ),
            website: t.Optional(t.String({ maxLength: 500 })),
            phone: t.Optional(t.String({ maxLength: 50 })),
          }),
          detail: {
            summary:
              "Set the profile's main and more categories, description, services, website and/or phone on the Google Business Profile",
          },
        },
      )
      .put(
        "/locations/:locationId/profile/hours",
        async ({ caller, params, body }) => {
          await gate(caller, "publish");
          await changeHours(ctx, await getLocation(ctx, caller.orgId, params.locationId), caller.userId, body);
          return { ok: true };
        },
        {
          params: loc,
          body: t.Object({
            hours: t.Optional(
              t.Array(t.Object({ day: dayType, open: t.String(), close: t.String(), closeDay: dayType }), { maxItems: 28 }),
            ),
            specialHours: t.Optional(
              t.Array(t.Object({ date: t.String(), closed: t.Boolean(), open: t.Nullable(t.String()), close: t.Nullable(t.String()) }), {
                maxItems: 100,
              }),
            ),
          }),
          detail: { summary: "Set the usual weekly opening hours and/or one-off dates on the Google Business Profile" },
        },
      )
      .delete(
        "/profile/connection",
        async ({ caller }) => {
          await gate(caller, "manage");
          return { disconnected: await disconnectGoogle(ctx, caller.orgId, caller.userId) };
        },
        {
          params: ids(),
          detail: { summary: "Disconnect the Google account: withdraws its access at Google and unlinks every Location that used it" },
        },
      )
      .get(
        "/locations/:locationId/search-console",
        async ({ caller, params }) => {
          await gate(caller, "view");
          return searchProperties(ctx, caller.orgId, params.locationId);
        },
        {
          params: loc,
          detail: {
            summary: "The Search Console properties the connected Google account can read, and the one that is this Location's website",
          },
        },
      )
      .put(
        "/locations/:locationId/search-console",
        async ({ caller, params, body }) => {
          await gate(caller, "manage");
          const linked = await linkSearchConsole(ctx, caller.orgId, caller.userId, params.locationId, body.site);
          if (body.site !== null && !linked)
            throw new AppError(
              404,
              "not_found",
              "Only this location's own website can be linked, and the connected Google account can't read that property of it in Search Console.",
            );
          return { linked };
        },
        {
          params: loc,
          body: t.Object({ site: t.Optional(t.Nullable(t.String())) }),
          detail: {
            summary:
              "Link the Location's website to its Search Console property (by name, or matched by domain) and bring its clicks in, or unlink it (null)",
          },
        },
      )
      .delete(
        "/search-console/connection",
        async ({ caller }) => {
          await gate(caller, "manage");
          return { disconnected: await disconnectSearchConsole(ctx, caller.orgId, caller.userId) };
        },
        {
          params: ids(),
          detail: { summary: "Disconnect Search Console: withdraws its access at Google and unlinks every website that used it" },
        },
      )
      .put(
        "/locations/:locationId/profile",
        async ({ caller, params, body }) => {
          await gate(caller, "manage");
          if (body.name === null) {
            await linkProfile(ctx, caller.orgId, caller.userId, params.locationId, null);
            return { linked: null };
          }
          const linked = await linkLocationProfile(ctx, caller.orgId, caller.userId, params.locationId, body.name);
          if (!linked) throw new AppError(404, "not_found", "That Google Business Profile isn't one the connected account manages.");
          const l = await getLocation(ctx, caller.orgId, params.locationId);
          await syncProfileMetrics(ctx, l).catch(() => undefined);
          return { linked };
        },
        {
          params: loc,
          body: t.Object({ name: t.Optional(t.Nullable(t.String())) }),
          detail: { summary: "Link a Location to its Google Business Profile (by name, or matched by place), or unlink it (null)" },
        },
      ),
  );

  // The provider's pingback: a task is ready. Signed per check, so only the provider we gave the address to can call.
  const pingback = new Elysia({ name: "seo.pingback" }).get(
    "/api/v1/seo/checks/:checkId/ready",
    async ({ params, query }) => {
      if (!safeEqual(query.sig, pingbackSignature(ctx, params.checkId)))
        throw new AppError(401, "unauthorized", "Signature doesn't match.");
      await ctx.enqueue?.(COLLECT_JOB, { checkId: params.checkId, task: query.task ?? null });
      return { ok: true };
    },
    {
      params: t.Object({ checkId: t.String({ format: "uuid" }) }),
      query: t.Object({ sig: t.String(), task: t.Optional(t.String()) }),
      detail: { summary: "The search-data provider says a task is ready" },
    },
  );

  // Google's notice of a new or changed review, pushed by the app's Pub/Sub subscription (reviews/notices.ts). The
  // token in the address is the subscription's; no session.
  const notices = new Elysia({ name: "seo.notices" }).post(
    "/api/v1/seo/google/notices",
    async ({ query, body }) => ({ queued: await receiveNotice(ctx, query.token, body as PushBody) }),
    {
      query: t.Object({ token: t.Optional(t.String()) }),
      body: t.Object(
        { message: t.Optional(t.Object({ data: t.Optional(t.String()) }, { additionalProperties: true })) },
        { additionalProperties: true },
      ),
      detail: { summary: "Google says a review came in or changed (Cloud Pub/Sub push)" },
    },
  );

  const admin = new Elysia({ name: "seo.admin" }).group("/api/v1/admin/seo", (g) =>
    g.use(ctx.adminGuard!).get("/costs", () => costs(ctx), {
      detail: { summary: "What SEO's search data costs: this month per Organization, and per Location a month" },
    }),
  );

  return new Elysia({ name: "seo.all" }).use(member).use(pingback).use(notices).use(admin);
}
