// DataForSEO: Google Maps, Google search, AI answers and site audits (two steps: post, collect), keyword data and
// backlinks (at once).
// Live calls follow DataForSEO's v3 API; they have not been run against a real account in this repository yet, so
// parsing is defensive and a shape we don't recognise is a failed task, not a crash. The stub answers from
// stub-world.ts and costs what the live call would (unit prices below), so cost pages read true in development.
//
// Prices (USD per request, standard queue, Sep 2026; check GET /v3/appendix/user_data): Maps 0.0006, organic 0.0006,
// ChatGPT scraper 0.0012, AI Overview via organic 0.0012, Perplexity ~0.04 (live only), search volume 0.09 per
// request (up to 1,000 keywords), Labs 0.012 + 0.00012 per row, business details 0.0054 (an estimate: check it). Priority doubles the SERP price.

import { AppError } from "@app/kernel";
import type { CapabilityId } from "@app/shared";
import type { Adapter, CallContext, CallResult } from "../types";
import {
  domainOf,
  type AiEngine,
  type AiQuery,
  type AiResult,
  AUDIT_LINKS,
  BROKEN_ROWS,
  LINKS_PER_SITE,
  LINKS_PER_TARGET,
  SITES_PER_TARGET,
  type AuditLink,
  type AuditPage,
  type AuditQuery,
  type AuditResult,
  type BacklinksQuery,
  type Backlink,
  type BacklinksResult,
  type BrokenBacklink,
  type ReferringSite,
  type BusinessDetails,
  type Collected,
  type CategoriesOutput,
  type LocationsInput,
  type LocationsOutput,
  type PlaceLocation,
  type CollectInput,
  type DetailsInput,
  type KeywordIdea,
  type KeywordMetric,
  type KeywordsInput,
  type MapsItem,
  type MapsQuery,
  type OrganicQuery,
  type OrganicResult,
  type Posted,
  type PostInput,
  type SearchInput,
} from "./contract";
import {
  stubAi,
  stubAudit,
  stubBacklinks,
  stubCategories,
  stubDetails,
  stubLocations,
  stubIdeas,
  stubMaps,
  stubOrganic,
  stubVolume,
} from "./stub-world";

const BASE = "https://api.dataforseo.com/v3";
const micros = (usd: number) => Math.round(usd * 1_000_000);

/**
 * DataForSEO's own prices on the standard queue (dataforseo.com/pricing, checked 2026-11-23). The priority queue costs
 * twice as much for SERP tasks. What one of our requests costs is `searchPriceUsd`, which knows what we ask for.
 */
export const unitPriceUsd = {
  /** One Google results page of 10; also each extra: async AI Overview, the poisoned-page check. */
  serpPage: 0.0006,
  /** One Google Maps list of up to 100 places. */
  mapsList: 0.0006,
  /** ChatGPT's scraper, per answer (we post it without priority). */
  chatgpt: 0.0012,
  /** Perplexity: $0.0006 plus the model's tokens, so it varies; this is a typical answer. The real cost comes back. */
  perplexity: 0.0065,
  /** Google Ads volumes, live, per request of up to 1,000 keywords. */
  volume: 0.09,
  labsTask: 0.012,
  labsRow: 0.00012,
  details: 0.0054,
  /** On-Page API, per page crawled without JavaScript (an estimate: check it). */
  auditPage: 0.000125,
  /** Backlinks API, live: per request, and per row it returns. Pay as you go, no monthly minimum (since 2026). */
  backlinksRequest: 0.02,
  backlinksRow: 0.00003,
} as const;

/** What one site audit costs at most: its page budget. DataForSEO bills the pages it crawls. */
export const auditPriceUsd = (maxPages: number) => unitPriceUsd.auditPage * maxPages;

/** Requests a read makes: the site's summary and broken links; one for every count; two for each domain read in full. */
const backlinksRequests = (q: BacklinksQuery) => (q.site ? 2 : 0) + (q.counts.length ? 2 : 0) + 2 * q.full.length;
/** The most a read costs: every list full (a smaller business's lists cost less). */
export const backlinksPriceUsd = (q: BacklinksQuery) =>
  unitPriceUsd.backlinksRequest * backlinksRequests(q) +
  unitPriceUsd.backlinksRow * (q.full.length * (SITES_PER_TARGET + LINKS_PER_TARGET) + (q.site ? BROKEN_ROWS : 0) + q.counts.length * 2);

type Kind = "maps" | "organic" | "ai";
const kindOf: Partial<Record<CapabilityId, Kind>> = { "search.maps": "maps", "search.organic": "organic", "search.ai": "ai" };

/** Pages of Google results a Google AI Overview question reads: the first only. */
const AI_OVERVIEW_DEPTH = 10;

/**
 * What one request costs, as `taskFor` builds it. A Google search is billed per 10 results, plus a page for loading the
 * AI Overview and a page for the poisoned-page check; a Google AI Overview question is one page plus its AI Overview;
 * Maps is billed per 100 places.
 */
export function searchPriceUsd(kind: Kind, query: { depth?: number; engine?: AiEngine }, priority: boolean): number {
  const x = priority ? 2 : 1;
  const p = unitPriceUsd;
  if (kind === "maps") return p.mapsList * Math.ceil((query.depth ?? 100) / 100) * x;
  if (kind === "organic") return p.serpPage * (Math.ceil((query.depth ?? 10) / 10) + 2) * x;
  if (query.engine === "google_ai") return p.serpPage * (Math.ceil(AI_OVERVIEW_DEPTH / 10) + 1) * x;
  return query.engine === "perplexity" ? p.perplexity : p.chatgpt;
}

// ---------- HTTP ----------

type Envelope = { status_code: number; status_message: string; cost?: number; tasks?: Task[] };
type Task = {
  id: string;
  status_code: number;
  status_message: string;
  cost?: number;
  data?: Record<string, unknown>;
  result?: any[] | null;
};

async function request(c: CallContext, method: "GET" | "POST", path: string, body?: unknown): Promise<Envelope> {
  const login = c.settings.login;
  const { password } = await c.secrets();
  if (!login || !password) throw new AppError(409, "needs_connection", "DataForSEO needs its login and password.");
  const res = await fetch(`${BASE}/${path}`, {
    method,
    headers: { authorization: `Basic ${btoa(`${login}:${password}`)}`, "content-type": "application/json" },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  if (!res.ok) throw new AppError(502, "provider_failed", `DataForSEO answered ${res.status}.`);
  const json = (await res.json()) as Envelope;
  if (json.status_code !== 20000) throw new AppError(502, "provider_failed", `DataForSEO: ${json.status_message}`);
  // Every task that came back with results is kept whole (ADR 0035): we read a small part of it.
  for (const t of json.tasks ?? []) if (t.result) c.keep?.({ ref: t.id, body: t });
  return json;
}

// ---------- Posting tasks ----------

const coordinate = (q: { at: { lat: number; lng: number } }, suffix: string) => `${q.at.lat.toFixed(7)},${q.at.lng.toFixed(7)},${suffix}`;

/** The endpoint and body for one query. Google AI answers are a Google search with its AI Overview loaded. */
function taskFor(kind: Kind, query: any, priority: boolean): { path: string; body: Record<string, unknown> } | { live: true } {
  const common = { language_code: query.languageCode, priority: priority ? 2 : 1 };
  if (kind === "maps") {
    const q = query as MapsQuery;
    return {
      path: "serp/google/maps",
      body: {
        ...common,
        keyword: q.keyword,
        location_coordinate: coordinate(q, `${q.zoom}z`),
        depth: q.depth,
        // On by default, it lets Google move the search to another place it reads in the query, which a grid of
        // spots must not: each spot is asked from where it stands.
        search_places: false,
      },
    };
  }
  if (kind === "organic") {
    const q = query as OrganicQuery;
    return {
      path: "serp/google/organic",
      body: {
        ...common,
        keyword: q.keyword,
        location_coordinate: coordinate(q, "1000"),
        depth: q.depth,
        load_async_ai_overview: true,
        // Google serves scrapers "poisoned" pages: the usual layout with most organic results swapped for loosely
        // related ones (a business's own site at #57 for its own name). DataForSEO checks the first page against
        // Google's Web-only results and, when poisoned, takes the organic results from there. Costs one page more.
        resolve_poisoned_results: true,
        // Google wraps result links in its own redirect; DataForSEO follows them only on the standard queue unless
        // asked (free; some stay wrapped under Google's limits, and `siteOf` reads those from the breadcrumb).
        resolve_goto_urls: true,
      },
    };
  }
  const q = query as AiQuery;
  if (q.engine === "perplexity") return { live: true };
  if (q.engine === "google_ai")
    return {
      path: "serp/google/organic",
      // Only the AI Overview is read, so the poisoned-page check (organic results only) isn't asked for.
      body: {
        ...common,
        keyword: q.question,
        location_coordinate: coordinate(q, "1000"),
        depth: AI_OVERVIEW_DEPTH,
        load_async_ai_overview: true,
      },
    };
  return {
    path: "ai_optimization/chat_gpt/llm_scraper",
    // ChatGPT's scraper takes a country, not coordinates: the question names the city.
    body: { language_code: q.languageCode, keyword: q.question, location_code: locationCode(q.countryCode) },
  };
}

/** Live-only engines are answered as they're posted; their id is ours, their result comes back with it. */
async function postLive(c: CallContext, kind: Kind, tag: string, query: AiQuery): Promise<Posted<AiResult>> {
  const json = await request(c, "POST", "ai_optimization/perplexity/llm_responses/live", [
    { user_prompt: query.question.slice(0, 500), model_name: "sonar" },
  ]);
  const task = json.tasks?.[0];
  if (!task || task.status_code !== 20000) throw new AppError(502, "provider_failed", `DataForSEO: ${task?.status_message ?? "no task"}`);
  return { tag, externalId: `live_${task.id}`, costMicros: micros(task.cost ?? 0), result: parseAi("perplexity", task) };
}

async function post(kind: Kind, input: PostInput<unknown>, c: CallContext): Promise<CallResult<{ posted: Posted<unknown>[] }>> {
  const priority = input.queue === "priority";
  if (c.mode === "stub") {
    const posted = input.queries.map(({ tag, query }) => ({
      tag,
      externalId: `stub_${crypto.randomUUID()}`,
      costMicros: micros(searchPriceUsd(kind, query as { depth?: number; engine?: AiEngine }, priority)),
    }));
    return { output: { posted }, quantity: posted.length, costMicros: posted.reduce((n, p) => n + p.costMicros, 0) };
  }
  const posted: Posted<unknown>[] = [];
  // Grouped by endpoint: one request takes up to 100 tasks.
  const groups = new Map<string, { tag: string; body: Record<string, unknown> }[]>();
  for (const { tag, query } of input.queries) {
    const t = taskFor(kind, query, priority);
    if ("live" in t) {
      posted.push(await postLive(c, kind, tag, query as AiQuery));
      continue;
    }
    const body = { ...t.body, tag, ...(input.pingbackUrl ? { pingback_url: input.pingbackUrl.replace("{id}", "$id") } : {}) };
    groups.set(t.path, [...(groups.get(t.path) ?? []), { tag, body }]);
  }
  for (const [path, tasks] of groups)
    for (let i = 0; i < tasks.length; i += 100) {
      const json = await request(
        c,
        "POST",
        `${path}/task_post`,
        tasks.slice(i, i + 100).map((t) => t.body),
      );
      for (const task of json.tasks ?? []) {
        if (task.status_code !== 20100) throw new AppError(502, "provider_failed", `DataForSEO refused a task: ${task.status_message}`);
        posted.push({ tag: String(task.data?.tag ?? ""), externalId: `${path}|${task.id}`, costMicros: micros(task.cost ?? 0) });
      }
    }
  return { output: { posted }, quantity: posted.length, costMicros: posted.reduce((n, p) => n + p.costMicros, 0) };
}

// ---------- Collecting results ----------

const PENDING = new Set([40601, 40602]); // handed to a worker; in the queue

async function collect(kind: Kind, input: CollectInput<unknown>, c: CallContext): Promise<CallResult<{ collected: Collected<unknown>[] }>> {
  if (c.mode === "stub") {
    const collected = input.tasks.map(({ externalId, query }) => ({
      externalId,
      status: "ready" as const,
      result: stubAnswer(kind, query),
    }));
    return { output: { collected }, quantity: 0, costMicros: 0 };
  }
  const collected: Collected<unknown>[] = [];
  for (const { externalId, query } of input.tasks) {
    const [path, id] = externalId.split("|");
    if (!path || !id) {
      collected.push({ externalId, status: "failed", error: "Not a task we posted." });
      continue;
    }
    const json = await request(c, "GET", `${path}/task_get/advanced/${id}`);
    const task = json.tasks?.[0];
    if (!task || PENDING.has(task.status_code)) collected.push({ externalId, status: "pending" });
    else if (task.status_code !== 20000) collected.push({ externalId, status: "failed", error: task.status_message });
    else {
      const result =
        kind === "maps" ? { items: parseMaps(task) } : kind === "organic" ? parseOrganic(task) : parseAi((query as AiQuery).engine, task);
      collected.push({ externalId, status: "ready", result });
    }
  }
  return { output: { collected }, quantity: 0, costMicros: 0 };
}

function stubAnswer(kind: Kind, query: unknown) {
  if (kind === "maps") return { items: stubMaps(query as MapsQuery) };
  if (kind === "organic") return stubOrganic(query as OrganicQuery);
  return stubAi(query as AiQuery);
}

// ---------- Parsing (defensive: DataForSEO adds fields often) ----------

/** Every item of a task's result blocks (some endpoints put the seed in the first block and the items in the next). */
const items = (task: Task): any[] => (task.result ?? []).flatMap((r) => (r?.items as any[] | null | undefined) ?? []);
/** The AI Overview block of a Google search: its type name varies between result formats. */
const isOverview = (i: any) => typeof i?.type === "string" && i.type.includes("ai_overview") && !i.type.endsWith("_element");
const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : null);
const str = (v: unknown) => (typeof v === "string" && v.trim() ? v.trim() : null);

/** Google's own wrappers for a result: a redirect (`/goto`, `/url`) or its viewer for a business profile. */
const isGoogleLink = (url: string | null) => !!url && /^https?:\/\/(www\.)?google\.[a-z.]+\/(goto|url|searchviewer)\b/i.test(url);
const looksLikeDomain = (s: string | null) => !!s && /^[a-z0-9-]+(\.[a-z0-9-]+)+$/i.test(s);

/**
 * The site a result or citation really points at. Google now wraps links in its own redirect, and DataForSEO passes
 * that on as both `url` and `domain` (google.com); the real site is then only in the breadcrumb ("https://site.com ›
 * path") or, for an AI Overview citation, a `source` that is sometimes a domain. Null when it can't be told.
 */
function siteOf(i: any): { domain: string; url: string } | null {
  const url = str(i.url);
  if (!isGoogleLink(url)) {
    const domain = domainOf(str(i.domain) ?? url);
    return domain ? { domain, url: url ?? "" } : null;
  }
  const crumb = str(i.breadcrumb)?.split("›")[0]?.trim() ?? null;
  const fromCrumb = domainOf(crumb);
  if (fromCrumb) return { domain: fromCrumb, url: /^https?:\/\//.test(crumb!) ? crumb! : `https://${fromCrumb}` };
  const source = str(i.source);
  if (looksLikeDomain(source)) return { domain: domainOf(source)!, url: `https://${domainOf(source)}` };
  return null;
}

function parseMaps(task: Task): MapsItem[] {
  return items(task)
    .filter((i) => i.type === "maps_search")
    .map((i, n) => ({
      position: num(i.rank_group) ?? n + 1,
      placeId: str(i.place_id),
      cid: str(i.cid),
      name: str(i.title) ?? "Unnamed business",
      domain: domainOf(str(i.domain) ?? str(i.url)),
      category: str(i.category),
      categories: [str(i.category), ...((i.additional_categories as unknown[]) ?? []).map(str)].filter((x): x is string => !!x),
      rating: num(i.rating?.value),
      reviewCount: num(i.rating?.votes_count),
      isClaimed: typeof i.is_claimed === "boolean" ? i.is_claimed : null,
      address: str(i.address),
      lat: num(i.latitude),
      lng: num(i.longitude),
      phone: str(i.phone),
    }));
}

function parseOrganic(task: Task): OrganicResult {
  const all = items(task);
  const overview = all.find(isOverview);
  return {
    items: all
      .filter((i) => i.type === "organic")
      .flatMap((i, n) => {
        const site = siteOf(i);
        return site ? [{ position: num(i.rank_group) ?? n + 1, ...site, title: str(i.title) ?? "" }] : [];
      }),
    mapPack: all.some((i) => i.type === "local_pack" || i.type === "map"),
    aiOverview: { shown: !!overview, citedDomains: referencesOf(overview).map((r) => r.domain) },
    peopleAlsoAsk: all
      .filter((i) => i.type === "people_also_ask")
      .flatMap((i) => (i.items as any[] | undefined) ?? [])
      .map((q) => str(q.title))
      .filter((x): x is string => !!x),
  };
}

function referencesOf(node: any): { domain: string; url: string }[] {
  const out = new Map<string, { domain: string; url: string }>();
  const walk = (n: any) => {
    if (!n || typeof n !== "object") return;
    if (Array.isArray(n)) return n.forEach(walk);
    const site = n.url ? siteOf(n) : null;
    if (site && !out.has(site.domain)) out.set(site.domain, site);
    for (const k of ["references", "sources", "annotations", "items", "sections"]) walk(n[k]);
  };
  walk(node);
  return [...out.values()];
}

function textOf(node: any): string {
  if (!node || typeof node !== "object") return "";
  if (Array.isArray(node)) return node.map(textOf).filter(Boolean).join("\n");
  const own = str(node.markdown) ?? str(node.text) ?? "";
  return own || textOf(node.items ?? node.sections ?? []);
}

function parseAi(engine: AiQuery["engine"], task: Task): AiResult {
  const result = task.result?.[0] ?? {};
  const node = engine === "google_ai" ? items(task).find(isOverview) : result;
  const text = textOf(node)
    .replace(/[*_#>`]/g, "")
    .replace(/\[(.*?)\]\([^)]*\)/g, "$1")
    .trim();
  return { text, citations: referencesOf(node) };
}

// ---------- Site audit (On-Page API) ----------

async function postAudit(input: PostInput<AuditQuery>, c: CallContext): Promise<CallResult<{ posted: Posted<unknown>[] }>> {
  if (c.mode === "stub") {
    const posted = input.queries.map(({ tag, query }) => ({
      tag,
      externalId: `stub_${crypto.randomUUID()}`,
      costMicros: micros(auditPriceUsd(query.maxPages)),
    }));
    return { output: { posted }, quantity: posted.length, costMicros: posted.reduce((n, p) => n + p.costMicros, 0) };
  }
  const json = await request(
    c,
    "POST",
    "on_page/task_post",
    input.queries.map(({ tag, query }) => ({
      target: query.domain,
      max_crawl_pages: query.maxPages,
      tag,
      // Plain HTML: what search engines and AI crawlers read first, at the lowest price.
      enable_javascript: false,
      load_resources: false,
      ...(input.pingbackUrl ? { pingback_url: input.pingbackUrl.replace("{id}", "$id") } : {}),
    })),
  );
  const posted: Posted<unknown>[] = [];
  for (const task of json.tasks ?? []) {
    if (task.status_code !== 20100) throw new AppError(502, "provider_failed", `DataForSEO refused a task: ${task.status_message}`);
    posted.push({ tag: String(task.data?.tag ?? ""), externalId: `on_page|${task.id}`, costMicros: micros(task.cost ?? 0) });
  }
  return { output: { posted }, quantity: posted.length, costMicros: posted.reduce((n, p) => n + p.costMicros, 0) };
}

async function collectAudit(input: CollectInput<AuditQuery>, c: CallContext): Promise<CallResult<{ collected: Collected<unknown>[] }>> {
  if (c.mode === "stub") {
    const collected = input.tasks.map(({ externalId, query }) => ({ externalId, status: "ready" as const, result: stubAudit(query) }));
    return { output: { collected }, quantity: 0, costMicros: 0 };
  }
  const collected: Collected<unknown>[] = [];
  for (const { externalId, query } of input.tasks) {
    const id = externalId.split("|")[1];
    if (!id) {
      collected.push({ externalId, status: "failed", error: "Not a task we posted." });
      continue;
    }
    const summary = (await request(c, "GET", `on_page/summary/${id}`)).tasks?.[0];
    if (!summary || PENDING.has(summary.status_code)) {
      collected.push({ externalId, status: "pending" });
      continue;
    }
    if (summary.status_code !== 20000) {
      collected.push({ externalId, status: "failed", error: summary.status_message });
      continue;
    }
    const s = summary.result?.[0];
    if (s?.crawl_progress !== "finished") {
      collected.push({ externalId, status: "pending" });
      continue;
    }
    collected.push({ externalId, status: "ready", result: await readAudit(c, id, query, s) });
  }
  return { output: { collected }, quantity: 0, costMicros: 0 };
}

/** A finished crawl: its pages, then the home page's structured data and text, then robots.txt and llms.txt. */
async function readAudit(c: CallContext, id: string, query: AuditQuery, summary: any): Promise<AuditResult> {
  const pagesTask = (await request(c, "POST", "on_page/pages", [{ id, limit: 1000 }])).tasks?.[0];
  const pages = items(pagesTask ?? ({} as Task))
    .map(parseAuditPage)
    .filter((p): p is AuditPage => !!p);
  const home = pages.find((p) => p.depth === 0)?.url ?? `https://${query.domain}/`;
  const micro = (await request(c, "POST", "on_page/microdata", [{ id, url: home }]).catch(() => null))?.tasks?.[0];
  const schemaTypes = [
    ...new Set(
      items(micro ?? ({} as Task))
        .flatMap((i: any) => (Array.isArray(i?.types) ? i.types : [i?.type]))
        .filter((t: unknown): t is string => typeof t === "string")
        .map((t: string) => t.replace(/^https?:\/\/schema\.org\//, "")),
    ),
  ];
  const parsed = (await request(c, "POST", "on_page/content_parsing", [{ id, url: home }]).catch(() => null))?.tasks?.[0];
  const phones = [...new Set(JSON.stringify(parsed?.result ?? "").match(/\+?1?[\s.-]?\(?\d{3}\)?[\s.-]\d{3}[\s.-]\d{4}/g) ?? [])].slice(
    0,
    5,
  );
  return {
    pagesCrawled: num(summary?.crawl_status?.pages_crawled) ?? pages.length,
    links: await readLinks(c, id),
    site: {
      homeUrl: home,
      schemaTypes,
      phones,
      robotsTxt: await fetchText(`https://${query.domain}/robots.txt`),
      llmsTxt: !!(await fetchText(`https://${query.domain}/llms.txt`)),
    },
    pages,
  };
}

function parseAuditPage(i: any): AuditPage | null {
  const url = str(i?.url);
  if (!url) return null;
  const meta = i.meta ?? {};
  return {
    url,
    statusCode: num(i.status_code) ?? 0,
    depth: num(i.click_depth),
    title: str(meta.title),
    description: str(meta.description),
    h1: str(meta.htags?.h1?.[0]),
    wordCount: num(meta.content?.plain_text_word_count),
    imagesMissingAlt: typeof i.checks?.no_image_alt === "boolean" ? i.checks.no_image_alt : null,
    loadMs: num(i.page_timing?.duration_time),
    linksIn: num(meta.inbound_links_count),
  };
}

/** The crawl's links between the site's own pages, a page of a thousand at a time, up to AUDIT_LINKS. */
async function readLinks(c: CallContext, id: string): Promise<AuditLink[]> {
  const links: AuditLink[] = [];
  for (let offset = 0; offset < AUDIT_LINKS; offset += 1000) {
    const task = (
      await request(c, "POST", "on_page/links", [{ id, filters: [["direction", "=", "internal"]], limit: 1000, offset }]).catch(() => null)
    )?.tasks?.[0];
    const got = items(task ?? ({} as Task));
    for (const i of got) {
      const from = str(i?.link_from);
      const to = str(i?.link_to);
      // Anchors only: a stylesheet or script isn't a link a person follows.
      if (from && to && from !== to && (i?.type ?? "anchor") === "anchor")
        links.push({ from, to: to.split("#")[0]!, anchor: str(i?.text)?.trim() || null });
    }
    if (got.length < 1000) break;
  }
  return links.slice(0, AUDIT_LINKS);
}

/** A small text file from the site itself (robots.txt, llms.txt). Null when it isn't there. */
async function fetchText(url: string): Promise<string | null> {
  try {
    const res = await fetch(url, { redirect: "follow", signal: AbortSignal.timeout(10_000) });
    if (!res.ok || !(res.headers.get("content-type") ?? "text/plain").startsWith("text/")) return null;
    return (await res.text()).slice(0, 20_000);
  } catch {
    return null;
  }
}

// ---------- Keyword data ----------

/** DataForSEO's location codes for the countries we expect first; others fall back to the United States. */
const countryCodes: Record<string, number> = {
  US: 2840,
  GB: 2826,
  CA: 2124,
  AU: 2036,
  IE: 2372,
  NZ: 2554,
  IN: 2356,
  DE: 2276,
  FR: 2250,
  ES: 2724,
};
const locationCode = (country: string) => countryCodes[country.toUpperCase()] ?? 2840;

async function keywords(
  input: KeywordsInput,
  c: CallContext,
): Promise<CallResult<{ metrics: KeywordMetric[] } | { ideas: KeywordIdea[] }>> {
  if (input.op === "volume") {
    const terms = [...new Set(input.terms.map((t) => t.trim().toLowerCase()).filter(Boolean))];
    if (!terms.length) return { output: { metrics: [] }, quantity: 0, costMicros: 0 };
    const requests = Math.ceil(terms.length / 1000);
    if (c.mode === "stub")
      return { output: { metrics: terms.map(stubVolume) }, quantity: requests, costMicros: micros(unitPriceUsd.volume * requests) };
    const metrics: KeywordMetric[] = [];
    let cost = 0;
    for (let i = 0; i < terms.length; i += 1000) {
      const json = await request(c, "POST", "keywords_data/google_ads/search_volume/live", [
        { keywords: terms.slice(i, i + 1000), location_code: locationCode(input.countryCode), language_code: input.languageCode },
      ]);
      cost += json.cost ?? 0;
      for (const r of json.tasks?.[0]?.result ?? [])
        metrics.push({
          term: String(r.keyword),
          monthlySearches: num(r.search_volume),
          cpc: num(r.cpc),
          competition: num(r.competition_index) === null ? null : r.competition_index / 100,
          trend: ((r.monthly_searches as any[] | null) ?? [])
            .slice(0, 12)
            .reverse()
            .map((m) => num(m.search_volume) ?? 0),
        });
    }
    return { output: { metrics }, quantity: requests, costMicros: micros(cost) };
  }

  const seeds = input.seeds.map((s) => s.trim()).filter(Boolean);
  const requests = (input.domain ? 1 : 0) + seeds.length;
  if (c.mode === "stub") {
    const ideas = stubIdeas(input.domain, seeds, input.limit);
    return {
      output: { ideas },
      quantity: requests,
      costMicros: micros(unitPriceUsd.labsTask * requests + unitPriceUsd.labsRow * ideas.length),
    };
  }
  const common = { location_code: locationCode(input.countryCode), language_code: input.languageCode, limit: input.limit };
  const ideas = new Map<string, KeywordIdea>();
  let cost = 0;
  if (input.domain) {
    const json = await request(c, "POST", "dataforseo_labs/google/ranked_keywords/live", [{ ...common, target: input.domain }]);
    cost += json.cost ?? 0;
    for (const i of items(json.tasks?.[0] ?? ({} as Task))) {
      const term = str(i.keyword_data?.keyword);
      if (term)
        ideas.set(term, {
          term,
          monthlySearches: num(i.keyword_data?.keyword_info?.search_volume),
          position: num(i.ranked_serp_element?.serp_item?.rank_group),
        });
    }
  }
  for (const seed of seeds) {
    const json = await request(c, "POST", "dataforseo_labs/google/keyword_suggestions/live", [{ ...common, keyword: seed }]);
    cost += json.cost ?? 0;
    for (const i of items(json.tasks?.[0] ?? ({} as Task))) {
      const term = str(i.keyword);
      if (term && !ideas.has(term)) ideas.set(term, { term, monthlySearches: num(i.keyword_info?.search_volume), position: null });
    }
  }
  return { output: { ideas: [...ideas.values()].slice(0, input.limit) }, quantity: requests, costMicros: micros(cost) };
}

/**
 * A business's full Google profile (Business Data, My Business Info, live): every category, its attributes, and the
 * topics customers mention. Unverified against a real account, like the rest of this file: a shape we don't
 * recognise gives no details rather than a failure, and the setup carries on without them.
 */
/** "pest_control_service" as Google shows it: "Pest control service". */
const categoryName = (id: string) => {
  const t = id.replace(/_/g, " ").trim();
  return t.charAt(0).toUpperCase() + t.slice(1);
};

/**
 * Google's list of business categories (Business Data, Business Listings, categories): one request, free. It answers
 * one entry per category, `{ category_name: "pest_control_service", business_count }` (about 5,300), with the name as an
 * id: shown as Google shows it.
 */
async function categories(c: CallContext): Promise<CallResult<CategoriesOutput>> {
  if (c.mode === "stub") return { output: { categories: stubCategories }, quantity: 0, costMicros: 0 };
  const json = await request(c, "GET", "business_data/business_listings/categories");
  const byName = new Map<string, number>();
  for (const r of (json.tasks?.[0]?.result ?? []) as any[]) {
    const id = str(r?.category_name);
    if (!id) continue;
    const name = categoryName(id);
    byName.set(name, Math.max(byName.get(name) ?? 0, num(r?.business_count) ?? 0));
  }
  const list = [...byName].map(([name, businesses]) => ({ name, businesses })).sort((a, b) => b.businesses - a.businesses);
  return { output: { categories: list }, quantity: 0, costMicros: 0 };
}

/** The places Google can search from in a country (SERP, locations): one request, free, tens of thousands of rows. */
async function locations(input: LocationsInput, c: CallContext): Promise<CallResult<LocationsOutput>> {
  if (c.mode === "stub") return { output: { locations: stubLocations(input.countryCode) }, quantity: 0, costMicros: 0 };
  const json = await request(c, "GET", `serp/google/locations/${input.countryCode.toLowerCase()}`);
  const list: PlaceLocation[] = [];
  for (const r of (json.tasks?.[0]?.result ?? []) as any[]) {
    const code = num(r?.location_code);
    const name = str(r?.location_name);
    if (code !== null && name) list.push({ code, name, type: str(r?.location_type) ?? "" });
  }
  return { output: { locations: list }, quantity: 0, costMicros: 0 };
}

async function details(input: DetailsInput, c: CallContext): Promise<CallResult<{ details: BusinessDetails | null }>> {
  const price = micros(unitPriceUsd.details);
  if (c.mode === "stub") return { output: { details: stubDetails(input) }, quantity: 1, costMicros: price };
  const json = await request(c, "POST", "business_data/google/my_business_info/live", [
    { keyword: `place_id:${input.placeId}`, language_code: input.languageCode, location_code: locationCode(input.countryCode) },
  ]);
  const i = items(json.tasks?.[0] ?? ({} as Task))[0];
  const cost = micros(json.cost ?? unitPriceUsd.details);
  if (!i) return { output: { details: null }, quantity: 1, costMicros: cost };
  const primary = str(i.category);
  const categories = [primary, ...((i.additional_categories as unknown[] | null) ?? []).map(str)].filter((x): x is string => !!x);
  const available = (i.attributes?.available_attributes ?? {}) as Record<string, unknown>;
  const topics = Object.entries((i.place_topics ?? {}) as Record<string, unknown>)
    .map(([term, mentions]) => ({ term, mentions: num(mentions) ?? 0 }))
    .sort((a, b) => b.mentions - a.mentions);
  return {
    output: {
      details: {
        primaryCategory: primary,
        categories,
        description: str(i.description),
        attributes: Object.values(available)
          .flatMap((v) => (Array.isArray(v) ? v.map(str) : []))
          .filter((x): x is string => !!x),
        topics,
        questions: [],
        nearby: ((i.people_also_search as unknown[] | null) ?? []).map((p: any) => str(p?.title)).filter((x): x is string => !!x),
      },
    },
    quantity: 1,
    costMicros: cost,
  };
}

// ---------- Backlinks (Backlinks API, live) ----------

/** The domain DataForSEO wants: no scheme, no www. */
const bare = (domain: string) =>
  domain
    .replace(/^https?:\/\//, "")
    .replace(/^www\./, "")
    .replace(/\/.*$/, "");

/** One backlink item to `target`, or null without both ends. */
function backlinkOf(i: any, target: string): Backlink | null {
  const from = str(i?.url_from);
  const to = str(i?.url_to);
  if (!from || !to) return null;
  return {
    target,
    from,
    to,
    domainFrom: bare(str(i.domain_from) ?? from),
    title: str(i.page_from_title),
    anchor: str(i.anchor),
    dofollow: i.dofollow !== false,
    rank: num(i.page_from_rank),
    firstSeen: str(i.first_seen),
  };
}

/**
 * Reads what a backlinks query names, at once (the Backlinks API is live only, one task per request): the site's
 * summary and links to its pages that answer with an error; every counted domain's authority and count of linking
 * websites; and for each domain read in full, its linking websites (the strongest, up to SITES_PER_TARGET) and its
 * links (a few a website). Which websites link to competitors and not to the site is worked out by the module. Each result is the one task's; an id of our own stands for the read. Ranks are
 * asked on the 0 to 100 scale.
 */
async function postBacklinks(input: PostInput<BacklinksQuery>, c: CallContext): Promise<CallResult<{ posted: Posted<unknown>[] }>> {
  if (c.mode === "stub") {
    const posted = input.queries.map(({ tag, query }) => {
      const result = stubBacklinks(query);
      const rows = result.sites.length + result.links.length + result.broken.length;
      return {
        tag,
        externalId: `stub_${crypto.randomUUID()}`,
        costMicros: micros(unitPriceUsd.backlinksRequest * backlinksRequests(query) + unitPriceUsd.backlinksRow * rows),
        result,
      };
    });
    const quantity = input.queries.reduce((n, q) => n + backlinksRequests(q.query), 0);
    return { output: { posted }, quantity, costMicros: posted.reduce((n, p) => n + p.costMicros, 0) };
  }
  const posted: Posted<unknown>[] = [];
  let quantity = 0;
  for (const { tag, query } of input.queries) {
    let cost = 0;
    const one = async (path: string, body: Record<string, unknown>) => {
      quantity++;
      const json = await request(c, "POST", `backlinks/${path}/live`, [{ ...body, rank_scale: "one_hundred" }]);
      const task = json.tasks?.[0];
      if (!task || task.status_code !== 20000)
        throw new AppError(502, "provider_failed", `DataForSEO: ${task?.status_message ?? "no task"}`);
      cost += task.cost ?? 0;
      return task;
    };
    // The links themselves are extras: a request the API refuses leaves them out rather than lose the whole read.
    const extra = async (bodies: [string, Record<string, unknown>][]) => {
      for (const [path, body] of bodies) {
        try {
          return items(await one(path, body));
        } catch (e) {
          console.warn(`DataForSEO backlinks/${path}: ${e instanceof Error ? e.message : e}`);
        }
      }
      return [];
    };
    const site = query.site ? bare(query.site) : null;
    const full = [...new Set(query.full.map(bare))].filter(Boolean);
    const counted = [...new Set(query.counts.map(bare))].filter(Boolean).slice(0, 1000);
    const [summaryTask, countsTask, ranksTask, brokenTask] = await Promise.all([
      site ? one("summary", { target: site }) : null,
      counted.length ? one("bulk_referring_domains", { targets: counted }) : null,
      counted.length ? one("bulk_ranks", { targets: counted }) : null,
      site
        ? one("backlinks", { target: site, filters: ["is_broken", "=", true], order_by: ["domain_from_rank,desc"], limit: BROKEN_ROWS })
        : null,
    ]);
    const perTarget = await Promise.all(
      full.map(async (t) => {
        const order = { order_by: ["domain_from_rank,desc", "page_from_rank,desc"], limit: LINKS_PER_TARGET };
        const [sites, links] = await Promise.all([
          one("referring_domains", { target: t, limit: SITES_PER_TARGET, order_by: ["rank,desc"] }).then(items),
          // A few links a website (grouped by the linking domain); if the API refuses that grouping, one a website.
          extra([
            ["backlinks", { target: t, custom_mode: { field: "domain_from", value: LINKS_PER_SITE }, ...order }],
            ["backlinks", { target: t, mode: "one_per_domain", ...order }],
          ]),
        ]);
        return {
          sites: sites.flatMap((i): ReferringSite[] => {
            const domain = str(i?.domain);
            return domain
              ? [
                  {
                    target: t,
                    domain: bare(domain),
                    rank: num(i.rank),
                    backlinks: num(i.backlinks),
                    firstSeen: str(i.first_seen),
                    spamScore: num(i.backlinks_spam_score),
                  },
                ]
              : [];
          }),
          links: links.flatMap((i) => backlinkOf(i, t) ?? []),
        };
      }),
    );
    const summary = summaryTask?.result?.[0];
    const counts = countsTask ? items(countsTask) : [];
    const ranks = ranksTask ? items(ranksTask) : [];
    const of = (list: any[], d: string) => list.find((x) => bare(str(x?.target) ?? "") === d);
    const result: BacklinksResult = {
      summary: summary
        ? {
            rank: num(summary.rank),
            backlinks: num(summary.backlinks) ?? 0,
            referringDomains: num(summary.referring_domains) ?? 0,
            brokenBacklinks: num(summary.broken_backlinks) ?? 0,
          }
        : null,
      counts: counted.map((domain) => ({
        domain,
        rank: num(of(ranks, domain)?.rank),
        referringDomains: num(of(counts, domain)?.referring_domains) ?? 0,
      })),
      sites: perTarget.flatMap((p) => p.sites),
      links: perTarget.flatMap((p) => p.links),
      broken: (brokenTask ? items(brokenTask) : []).flatMap((i): BrokenBacklink[] => {
        const url = str(i?.url_to);
        const from = str(i?.url_from);
        return url && from
          ? [{ url, statusCode: num(i.url_to_status_code), from, domainFrom: str(i.domain_from) ?? bare(from), anchor: str(i.anchor) }]
          : [];
      }),
    };
    posted.push({ tag, externalId: `live_${crypto.randomUUID()}`, costMicros: micros(cost), result });
  }
  return { output: { posted }, quantity, costMicros: posted.reduce((n, p) => n + p.costMicros, 0) };
}

export const dataforseo: Adapter = {
  provider: "dataforseo",
  capabilities: ["search.maps", "search.organic", "search.ai", "search.keywords", "site.audit", "site.backlinks", "places.details"],
  estimate: (capability, input) =>
    capability === "search.keywords" || capability === "places.details" ? 1 : input?.op === "post" ? (input.queries?.length ?? 1) : 0,
  call: async (capability, input, c) => {
    if (capability === "search.keywords") return keywords(input as KeywordsInput, c);
    if (capability === "places.details") {
      const op = (input as { op?: string }).op;
      if (op === "categories") return categories(c);
      if (op === "locations") return locations(input as LocationsInput, c);
      return details(input as DetailsInput, c);
    }
    if (capability === "site.backlinks") {
      const i = input as SearchInput<BacklinksQuery>;
      // Answered as it's posted: nothing is ever left to collect.
      return i.op === "post" ? postBacklinks(i, c) : { output: { collected: [] }, quantity: 0, costMicros: 0 };
    }
    if (capability === "site.audit") {
      const i = input as SearchInput<AuditQuery>;
      return i.op === "post" ? postAudit(i, c) : collectAudit(i, c);
    }
    const kind = kindOf[capability];
    if (!kind) throw new AppError(501, "not_implemented", `DataForSEO doesn't do ${capability}.`);
    const i = input as SearchInput<unknown>;
    return i.op === "post" ? post(kind, i, c) : collect(kind, i, c);
  },
};
