// `site.searches` through Google Search Console: the properties (sites) the signed-in account can read, and for one of
// them the clicks, views and average position each page got from Google search, and the searches behind them. Read
// only (the `webmasters.readonly` scope), free, and open to any Cloud project with the Search Console API switched on.
//
// Google keeps 16 months and gives a day's numbers two or three days late. Searches too rare to name without giving
// someone away are left out of the by-search rows, so a page's own row counts more clicks than its searches add up to.
//
// The stub answers for any domain it's asked about (`hint`), with the pages the stub site audit crawls (stub-world.ts),
// so the clicks land on pages the app knows.

import { AppError } from "@app/kernel";
import type { Adapter, CallContext } from "../types";
import { hash, stubAudit } from "../search/stub-world";

/** One site the account can read: a whole domain (`sc-domain:example.com`) or one address and what's under it. */
export type SearchProperty = {
  /** Google's name for it: `sc-domain:example.com` or `https://www.example.com/`. */
  site: string;
  /** The domain, without `www.`. */
  domain: string;
  kind: "domain" | "prefix";
  access: "owner" | "full" | "restricted";
};

/** What one page got from Google search over the range. `position` is the average, 1 at the top. */
export type SearchPage = { url: string; clicks: number; impressions: number; position: number };
/** One search that showed a page. */
export type SearchQuery = SearchPage & { query: string };

export type SiteSearchInput =
  /** `hint`: the domains the caller is looking for. The stub answers as if the account had them; live ignores it. */
  | { op: "sites"; hint?: string[] }
  /** From and to are YYYY-MM-DD, both included. */
  | { op: "pages"; site: string; from: string; to: string }
  /** The searches by page, most clicked first, up to `limit`. */
  | { op: "queries"; site: string; from: string; to: string; limit: number };

export type SiteSearchOutput = { sites: SearchProperty[] } | { pages: SearchPage[] } | { queries: SearchQuery[] };

const API = "https://www.googleapis.com/webmasters/v3";
/** The most rows Google gives in one answer. */
const PAGE_ROWS = 25_000;

type GoogleError = { error?: { status?: string; message?: string; details?: { reason?: string }[] } };

async function google<T>(c: CallContext, method: string, url: string, body?: unknown): Promise<T> {
  const res = await fetch(url, {
    method,
    headers: { authorization: `Bearer ${await c.accessToken()}`, "content-type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (res.ok) return (await res.json()) as T;
  const err = ((await res.json().catch(() => ({}))) as GoogleError).error;
  const reason = err?.details?.find((d) => d.reason)?.reason;
  if (res.status === 401) throw new AppError(409, "needs_connection", "Google refused: connect Search Console again.");
  if (res.status === 403 && (reason === "SERVICE_DISABLED" || reason === "API_KEY_SERVICE_BLOCKED"))
    throw new AppError(502, "provider_failed", "The Search Console API isn't switched on for the app's Google Cloud project.", { reason });
  if (res.status === 403)
    throw new AppError(409, "needs_connection", "This Google account can't read that site in Search Console. Connect one that can.");
  if (res.status === 429) throw new AppError(429, "rate_limited", "Search Console's limit was reached. Try again in a minute.");
  throw new AppError(502, "provider_failed", `Search Console answered ${res.status}${err?.message ? `: ${err.message}` : "."}`);
}

const bare = (host: string) => host.toLowerCase().replace(/^www\./, "");

/** Google's name for a site, read: which domain, and whether it's the whole domain. */
export function readProperty(site: string, permissionLevel: string): SearchProperty | null {
  const access = ({ siteOwner: "owner", siteFullUser: "full", siteRestrictedUser: "restricted" } as const)[permissionLevel];
  // An unverified site's numbers can't be read.
  if (!access) return null;
  if (site.startsWith("sc-domain:")) return { site, domain: bare(site.slice("sc-domain:".length)), kind: "domain", access };
  try {
    return { site, domain: bare(new URL(site).hostname), kind: "prefix", access };
  } catch {
    return null;
  }
}

type Row = { keys: string[]; clicks: number; impressions: number; position: number };

async function liveRows(c: CallContext, site: string, from: string, to: string, dimensions: string[], limit: number): Promise<Row[]> {
  const rows: Row[] = [];
  while (rows.length < limit) {
    const out = await google<{ rows?: Row[] }>(c, "POST", `${API}/sites/${encodeURIComponent(site)}/searchAnalytics/query`, {
      startDate: from,
      endDate: to,
      dimensions,
      type: "web",
      rowLimit: Math.min(PAGE_ROWS, limit - rows.length),
      startRow: rows.length,
    });
    const got = out.rows ?? [];
    rows.push(...got);
    if (got.length < PAGE_ROWS) break;
  }
  return rows;
}

const round1 = (n: number) => Math.round(n * 10) / 10;

// ---------- Stub ----------

function stubPages(site: string, from: string): SearchPage[] {
  const domain = readProperty(site, "siteOwner")?.domain ?? "example.com";
  const { pages } = stubAudit({ domain, maxPages: 200 });
  return pages
    .map((p, i) => {
      const k = `${p.url}|${from.slice(0, 7)}`;
      // The home page draws the most; a few posts draw well, most pages little.
      const impressions = Math.round((i === 0 ? 2400 : 40) + hash(`imp|${k}`) * (i === 0 ? 1800 : 900));
      const rate = 0.005 + hash(`ctr|${k}`) * (i === 0 ? 0.08 : 0.05);
      return { url: p.url, clicks: Math.round(impressions * rate), impressions, position: round1(2 + hash(`pos|${k}`) * 25) };
    })
    .filter((p) => p.impressions > 0);
}

function stubQueries(site: string, from: string, limit: number): SearchQuery[] {
  const words = (url: string) => new URL(url).pathname.split(/[/-]/).filter((w) => w && !/^\d+$/.test(w) && w !== "blog" && w !== "post");
  return stubPages(site, from)
    .flatMap((p) => {
      const topic = words(p.url).join(" ") || "dentist";
      const searches = [`${topic} austin`, `${topic} near me`, topic];
      return searches.slice(0, 1 + Math.floor(hash(`n|${p.url}`) * 3)).map((query, i) => {
        const share = i === 0 ? 0.6 : 0.2;
        return { ...p, query, clicks: Math.round(p.clicks * share), impressions: Math.round(p.impressions * share) };
      });
    })
    .toSorted((a, b) => b.clicks - a.clicks || b.impressions - a.impressions)
    .slice(0, limit);
}

function stubCall(input: SiteSearchInput): SiteSearchOutput {
  switch (input.op) {
    case "sites":
      return { sites: (input.hint ?? []).map((d) => ({ site: `sc-domain:${bare(d)}`, domain: bare(d), kind: "domain", access: "owner" })) };
    case "pages":
      return { pages: stubPages(input.site, input.from) };
    case "queries":
      return { queries: stubQueries(input.site, input.from, input.limit) };
  }
}

export const googleSearchConsole: Adapter = {
  provider: "google_search_console",
  capabilities: ["site.searches"],
  call: async (_capability, raw, c) => {
    const input = raw as SiteSearchInput;
    if (c.mode === "stub") return { output: stubCall(input), quantity: 0, costMicros: 0 };
    let output: SiteSearchOutput;
    switch (input.op) {
      case "sites": {
        const out = await google<{ siteEntry?: { siteUrl: string; permissionLevel: string }[] }>(c, "GET", `${API}/sites`);
        output = { sites: (out.siteEntry ?? []).flatMap((s) => readProperty(s.siteUrl, s.permissionLevel) ?? []) };
        break;
      }
      case "pages": {
        const rows = await liveRows(c, input.site, input.from, input.to, ["page"], PAGE_ROWS);
        output = {
          pages: rows.map((r) => ({ url: r.keys[0]!, clicks: r.clicks, impressions: r.impressions, position: round1(r.position) })),
        };
        break;
      }
      case "queries": {
        const rows = await liveRows(c, input.site, input.from, input.to, ["page", "query"], input.limit);
        output = {
          queries: rows.map((r) => ({
            url: r.keys[0]!,
            query: r.keys[1]!,
            clicks: r.clicks,
            impressions: r.impressions,
            position: round1(r.position),
          })),
        };
        break;
      }
    }
    return { output, quantity: 0, costMicros: 0 };
  },
};
