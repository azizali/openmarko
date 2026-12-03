// `profile.manage` through Google's Business Profile APIs: list the locations the signed-in account manages, read a
// profile, change its categories, description or services, publish and delete posts, and read daily calls and clicks and the
// searches that showed it, and send word of new reviews to the app's Pub/Sub topic. Free to call; Google grants access per Cloud project (an application, reviewed by hand).
//
// Live calls follow Google's documented APIs but have not been run against an approved project yet. The stub answers
// from the stub market (stub-world.ts): every stub business is a location the account manages.

import { AppError } from "@app/kernel";
import type { Adapter, CallContext } from "../types";
import { hash, stubBusinesses, stubPlaceId } from "../search/stub-world";
import {
  weekdays,
  type DailyMetrics,
  type OpenPeriod,
  type Profile,
  type ProfileChange,
  type ProfileInput,
  type ProfileLocation,
  type ProfileOutput,
  type Review,
  type ReviewsPage,
  type ServiceItem,
  type SpecialDay,
} from "./contract";

const INFO = "https://mybusinessbusinessinformation.googleapis.com/v1";
const ACCOUNTS = "https://mybusinessaccountmanagement.googleapis.com/v1";
const V4 = "https://mybusiness.googleapis.com/v4";
const PERF = "https://businessprofileperformance.googleapis.com/v1";
const NOTIFY = "https://mybusinessnotifications.googleapis.com/v1";

/** What Google is asked to tell the app about: reviews only. */
const NOTICES = ["NEW_REVIEW", "UPDATED_REVIEW"];

type GoogleError = {
  error?: {
    status?: string;
    message?: string;
    details?: {
      reason?: string;
      fieldViolations?: { field?: string; description?: string }[];
    }[];
  };
};

/** Wait before retrying a rate-limited call. Overridable so tests don't sleep. */
export const retryDelay = { ms: 2000 };

/**
 * One call to a Business Profile API. Google's refusals have different causes that need different fixes, so the
 * error says which: the sign-in is no longer good (401), the Cloud project has no access (a quota of zero) or the API isn't
 * switched on (403 with a reason), the account may not touch this profile (403), or the project's per-minute quota
 * is used up (429, retried twice after a pause, because quota is per minute).
 */
async function google<T>(c: CallContext, method: string, url: string, body?: unknown, attempt = 0): Promise<T> {
  const res = await fetch(url, {
    method,
    headers: {
      authorization: `Bearer ${await c.accessToken()}`,
      "content-type": "application/json",
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (res.ok) return (res.status === 204 ? {} : await res.json()) as T;
  const err = ((await res.json().catch(() => ({}))) as GoogleError).error;
  // A project without approved access has a quota of zero: waiting never helps.
  const noAccess = res.status === 429 && /limit:?\s*0\b|0 per minute/i.test(err?.message ?? "");
  if (res.status === 429 && !noAccess && attempt < 2) {
    await new Promise((r) => setTimeout(r, retryDelay.ms * (attempt + 1)));
    return google<T>(c, method, url, body, attempt + 1);
  }
  if (noAccess)
    throw new AppError(502, "provider_failed", "The app's Google Cloud project doesn't have Business Profile API access yet.", {
      reason: err?.status,
    });
  const reason = err?.details?.find((d) => d.reason)?.reason;
  if (res.status === 401) throw new AppError(409, "needs_connection", "Google refused: connect the Google profile again.");
  if (res.status === 429)
    throw new AppError(429, "rate_limited", "Google's per-minute limit for this app was reached. Try again in a minute.");
  if (res.status === 403 && (reason === "SERVICE_DISABLED" || reason === "API_KEY_SERVICE_BLOCKED"))
    throw new AppError(502, "provider_failed", "A Business Profile API isn't switched on for the app's Google Cloud project.", { reason });
  if (res.status === 403)
    throw new AppError(409, "needs_connection", "This Google account can't change that profile. Connect an account that manages it.");
  if (res.status === 404) throw new AppError(404, "not_found", "Google has no such profile, post or review.");
  // A 400 says only "invalid argument"; which field and why is in the details.
  const why = err?.details
    ?.flatMap((d) => d.fieldViolations ?? [])
    .map((v) => [v.field, v.description].filter(Boolean).join(": "))
    .filter(Boolean)
    .join("; ");
  throw new AppError(
    502,
    "provider_failed",
    `Google answered ${res.status}${err?.message ? `: ${err.message}` : "."}${why ? ` (${why})` : ""}`,
  );
}

/** `accounts/1/locations/2` → `locations/2`, what the v1 APIs take. */
const v1Name = (location: string) => location.slice(location.indexOf("locations/"));

// ---------- Live ----------

type ApiLocation = {
  name: string;
  title?: string;
  storefrontAddress?: { addressLines?: string[]; locality?: string };
  metadata?: { placeId?: string; hasPendingEdits?: boolean };
  categories?: {
    primaryCategory?: { name?: string; displayName?: string };
    additionalCategories?: { name?: string; displayName?: string }[];
  };
  profile?: { description?: string };
  websiteUri?: string;
  phoneNumbers?: { primaryPhone?: string; additionalPhones?: string[] };
  regularHours?: { periods?: ApiPeriod[] };
  specialHours?: { specialHourPeriods?: ApiSpecialPeriod[] };
  serviceItems?: ApiServiceItem[];
};

type ApiTime = { hours?: number; minutes?: number };
type ApiDate = { year: number; month: number; day: number };
type ApiPeriod = {
  openDay: string;
  openTime?: ApiTime;
  closeDay: string;
  closeTime?: ApiTime;
};
type ApiSpecialPeriod = {
  startDate: ApiDate;
  endDate?: ApiDate;
  closed?: boolean;
  openTime?: ApiTime;
  closeTime?: ApiTime;
};

const pad = (n: number) => String(n).padStart(2, "0");
/** Google's `{hours, minutes}` as "HH:MM"; an absent field is zero. */
const clock = (t?: ApiTime) => `${pad(t?.hours ?? 0)}:${pad(t?.minutes ?? 0)}`;
const apiTime = (hhmm: string): ApiTime => {
  const [hours, minutes] = hhmm.split(":").map(Number);
  return { hours, minutes };
};
const isoDate = (d: ApiDate) => `${d.year}-${pad(d.month)}-${pad(d.day)}`;
const apiDate = (iso: string): ApiDate => {
  const [year, month, day] = iso.split("-").map(Number);
  return { year: year!, month: month!, day: day! };
};

const readPeriods = (l: ApiLocation): OpenPeriod[] =>
  (l.regularHours?.periods ?? []).flatMap((p) => {
    const day = weekdays.find((d) => d === p.openDay);
    const closeDay = weekdays.find((d) => d === p.closeDay);
    return day && closeDay ? [{ day, open: clock(p.openTime), close: clock(p.closeTime), closeDay }] : [];
  });

/** A holiday period over several dates is listed one date at a time. Only dates from `today` on are kept. */
const readSpecial = (l: ApiLocation, today: string): SpecialDay[] =>
  (l.specialHours?.specialHourPeriods ?? []).flatMap((p) => {
    const first = isoDate(p.startDate);
    const last = p.endDate ? isoDate(p.endDate) : first;
    const out: SpecialDay[] = [];
    for (let d = new Date(`${first}T00:00:00Z`); d <= new Date(`${last}T00:00:00Z`) && out.length < 366; d.setUTCDate(d.getUTCDate() + 1)) {
      const date = d.toISOString().slice(0, 10);
      if (date >= today)
        out.push({
          date,
          closed: !!p.closed,
          open: p.closed ? null : clock(p.openTime),
          close: p.closed ? null : clock(p.closeTime),
        });
    }
    return out;
  });

/** A service as Google has it: a fixed type (`structuredServiceItem`) or one the owner wrote (`freeFormServiceItem`). */
type ApiServiceItem = {
  structuredServiceItem?: unknown;
  freeFormServiceItem?: {
    category?: string;
    label?: { displayName?: string; description?: string };
  };
};

async function liveLocations(c: CallContext): Promise<ProfileLocation[]> {
  const { accounts = [] } = await google<{ accounts?: { name: string }[] }>(c, "GET", `${ACCOUNTS}/accounts?pageSize=20`);
  const out: ProfileLocation[] = [];
  for (const a of accounts) {
    let page = "";
    do {
      const json = await google<{
        locations?: ApiLocation[];
        nextPageToken?: string;
      }>(
        c,
        "GET",
        `${INFO}/${a.name}/locations?readMask=name,title,storefrontAddress,metadata&pageSize=100${page && `&pageToken=${encodeURIComponent(page)}`}`,
      );
      for (const l of json.locations ?? [])
        out.push({
          name: `${a.name}/${l.name}`,
          title: l.title ?? "",
          address: [...(l.storefrontAddress?.addressLines ?? []), l.storefrontAddress?.locality].filter(Boolean).join(", ") || null,
          placeId: l.metadata?.placeId ?? null,
        });
      page = json.nextPageToken ?? "";
    } while (page);
  }
  return out;
}

async function liveRead(c: CallContext, location: string): Promise<Profile> {
  const l = await google<ApiLocation>(
    c,
    "GET",
    `${INFO}/${v1Name(location)}?readMask=title,categories,profile,websiteUri,phoneNumbers,regularHours,specialHours,serviceItems,metadata`,
  );
  return {
    title: l.title ?? "",
    primaryCategory: l.categories?.primaryCategory?.displayName ?? null,
    additionalCategories: (l.categories?.additionalCategories ?? []).map((x) => x.displayName ?? "").filter(Boolean),
    description: l.profile?.description ?? null,
    services: (l.serviceItems ?? []).flatMap((s): ServiceItem[] => {
      const label = s.freeFormServiceItem?.label;
      return label?.displayName ? [{ label: label.displayName, description: label.description ?? "" }] : [];
    }),
    website: l.websiteUri ?? null,
    phone: l.phoneNumbers?.primaryPhone ?? null,
    pendingEdits: !!l.metadata?.hasPendingEdits,
    hours: readPeriods(l),
    specialHours: readSpecial(l, new Date().toISOString().slice(0, 10)),
  };
}

/**
 * Google names categories by id (`categories/gcid:dentist`); a change names them as people read them. Google's list takes
 * one word as its `displayName` filter (a phrase is refused), so the name's first word is looked up and the list is read
 * until the full name turns up.
 */
async function categoryIds(c: CallContext, names: string[]): Promise<{ name: string }[]> {
  const out: { name: string }[] = [];
  for (const displayName of names) {
    const word = displayName.trim().split(/\s+/)[0]!;
    let hit: { name: string } | undefined;
    for (let page = "", pages = 0; !hit && pages < 10; pages++) {
      const q = `regionCode=US&languageCode=en&view=BASIC&pageSize=100&filter=${encodeURIComponent(`displayName=${word}`)}${page && `&pageToken=${encodeURIComponent(page)}`}`;
      const res = await google<{
        categories?: { name: string; displayName: string }[];
        nextPageToken?: string;
      }>(c, "GET", `${INFO}/categories?${q}`);
      hit = res.categories?.find((x) => x.displayName.toLowerCase() === displayName.trim().toLowerCase());
      if (!res.nextPageToken) break;
      page = res.nextPageToken;
    }
    if (!hit) throw new AppError(422, "invalid", `Google has no category called "${displayName}".`);
    out.push({ name: hit.name });
  }
  return out;
}

async function liveUpdate(c: CallContext, location: string, change: ProfileChange): Promise<void> {
  const mask: string[] = [];
  const body: Record<string, unknown> = {};
  if (change.primaryCategory || change.additionalCategories) {
    const current = await google<ApiLocation>(c, "GET", `${INFO}/${v1Name(location)}?readMask=categories`);
    // Google takes both together; what isn't being changed is sent as it is.
    // Only the id of each is sent: what else a read returns (display names, service types) is Google's own to set.
    const currentPrimary = current.categories?.primaryCategory?.name;
    const primary = change.primaryCategory
      ? (await categoryIds(c, [change.primaryCategory]))[0]
      : currentPrimary
        ? { name: currentPrimary }
        : undefined;
    const wanted = change.additionalCategories
      ? await categoryIds(c, change.additionalCategories)
      : (current.categories?.additionalCategories ?? []).flatMap((x) => (x.name ? [{ name: x.name }] : []));
    // The main category isn't also a "more" one, and none is listed twice.
    const additional = wanted.filter((x, i) => x.name !== primary?.name && wanted.findIndex((y) => y.name === x.name) === i);
    body.categories = {
      ...(primary && { primaryCategory: primary }),
      additionalCategories: additional,
    };
    mask.push("categories");
  }
  if (change.description !== undefined) {
    body.profile = { description: change.description };
    mask.push("profile.description");
  }
  if (change.website !== undefined) {
    body.websiteUri = change.website;
    mask.push("websiteUri");
  }
  if (change.phone !== undefined) {
    const current = await google<ApiLocation>(c, "GET", `${INFO}/${v1Name(location)}?readMask=phoneNumbers`);
    body.phoneNumbers = {
      primaryPhone: change.phone,
      additionalPhones: current.phoneNumbers?.additionalPhones ?? [],
    };
    mask.push("phoneNumbers");
  }
  if (change.services) {
    const current = await google<ApiLocation>(c, "GET", `${INFO}/${v1Name(location)}?readMask=categories,serviceItems`);
    // A written service belongs to a category: the primary one. Google's own service types stay as they are.
    const category = current.categories?.primaryCategory?.name;
    if (!category) throw new AppError(422, "invalid", "Set a main category on the profile before adding services.");
    body.serviceItems = [
      ...(current.serviceItems ?? []).filter((s) => s.structuredServiceItem),
      ...change.services.map((s) => ({
        freeFormServiceItem: {
          category,
          label: { displayName: s.label, description: s.description },
        },
      })),
    ];
    mask.push("serviceItems");
  }
  if (change.hours) {
    body.regularHours = {
      periods: change.hours.map((p) => ({
        openDay: p.day,
        openTime: apiTime(p.open),
        closeDay: p.closeDay,
        closeTime: apiTime(p.close),
      })),
    };
    mask.push("regularHours");
  }
  if (change.specialHours) {
    body.specialHours = {
      specialHourPeriods: change.specialHours.map((d) => ({
        startDate: apiDate(d.date),
        endDate: apiDate(d.date),
        closed: d.closed,
        ...(d.closed
          ? {}
          : {
              openTime: apiTime(d.open ?? "00:00"),
              closeTime: apiTime(d.close ?? "00:00"),
            }),
      })),
    };
    mask.push("specialHours");
  }
  if (!mask.length) return;
  await google(c, "PATCH", `${INFO}/${v1Name(location)}?updateMask=${mask.join(",")}`, body);
}

const ymd = (iso: string) => {
  const [y, m, d] = iso.split("-").map(Number);
  return { y: y!, m: m!, d: d! };
};

async function livePerformance(c: CallContext, location: string, from: string, to: string): Promise<DailyMetrics[]> {
  // Each of Google's measures, and the columns it adds to: a view on a phone counts in its total and its phone part.
  const metrics = {
    CALL_CLICKS: ["calls"],
    WEBSITE_CLICKS: ["websiteClicks"],
    BUSINESS_DIRECTION_REQUESTS: ["directionRequests"],
    BUSINESS_CONVERSATIONS: ["messages"],
    BUSINESS_BOOKINGS: ["bookings"],
    BUSINESS_IMPRESSIONS_DESKTOP_MAPS: ["impressionsMaps"],
    BUSINESS_IMPRESSIONS_MOBILE_MAPS: ["impressionsMaps", "impressionsMapsMobile"],
    BUSINESS_IMPRESSIONS_DESKTOP_SEARCH: ["impressionsSearch"],
    BUSINESS_IMPRESSIONS_MOBILE_SEARCH: ["impressionsSearch", "impressionsSearchMobile"],
  } as const satisfies Record<string, readonly Exclude<keyof DailyMetrics, "day">[]>;
  const a = ymd(from);
  const b = ymd(to);
  const q = new URLSearchParams([
    ...Object.keys(metrics).map((m) => ["dailyMetrics", m]),
    ["dailyRange.startDate.year", String(a.y)],
    ["dailyRange.startDate.month", String(a.m)],
    ["dailyRange.startDate.day", String(a.d)],
    ["dailyRange.endDate.year", String(b.y)],
    ["dailyRange.endDate.month", String(b.m)],
    ["dailyRange.endDate.day", String(b.d)],
  ]);
  type Series = {
    dailyMetric: keyof typeof metrics;
    timeSeries?: {
      datedValues?: {
        date: { year: number; month: number; day: number };
        value?: string;
      }[];
    };
  };
  const json = await google<{
    multiDailyMetricTimeSeries?: { dailyMetricTimeSeries?: Series[] }[];
  }>(c, "GET", `${PERF}/${v1Name(location)}:fetchMultiDailyMetricsTimeSeries?${q}`);
  const days = new Map<string, DailyMetrics>();
  for (const group of json.multiDailyMetricTimeSeries ?? [])
    for (const s of group.dailyMetricTimeSeries ?? [])
      for (const v of s.timeSeries?.datedValues ?? []) {
        const day = `${v.date.year}-${String(v.date.month).padStart(2, "0")}-${String(v.date.day).padStart(2, "0")}`;
        const row = days.get(day) ?? {
          day,
          calls: 0,
          websiteClicks: 0,
          directionRequests: 0,
          messages: 0,
          bookings: 0,
          impressionsMaps: 0,
          impressionsSearch: 0,
          impressionsMapsMobile: 0,
          impressionsSearchMobile: 0,
        };
        for (const column of metrics[s.dailyMetric] ?? []) row[column] += Number(v.value ?? 0);
        days.set(day, row);
      }
  return [...days.values()].sort((x, y) => x.day.localeCompare(y.day));
}

async function liveSearchTerms(c: CallContext, location: string, month: string) {
  const { y, m } = ymd(`${month}-01`);
  const q = new URLSearchParams({
    "monthlyRange.startMonth.year": String(y),
    "monthlyRange.startMonth.month": String(m),
    "monthlyRange.endMonth.year": String(y),
    "monthlyRange.endMonth.month": String(m),
    pageSize: "100",
  });
  type Count = {
    searchKeyword: string;
    insightsValue?: { value?: string; threshold?: string };
  };
  const terms: { term: string; impressions: number }[] = [];
  let page = "";
  do {
    if (page) q.set("pageToken", page);
    const json = await google<{
      searchKeywordsCounts?: Count[];
      nextPageToken?: string;
    }>(c, "GET", `${PERF}/${v1Name(location)}/searchkeywords/impressions/monthly?${q}`);
    // Google gives small counts as "fewer than N": we keep N as an upper bound.
    for (const k of json.searchKeywordsCounts ?? [])
      terms.push({
        term: k.searchKeyword,
        impressions: Number(k.insightsValue?.value ?? k.insightsValue?.threshold ?? 0),
      });
    page = json.nextPageToken ?? "";
  } while (page && terms.length < 500);
  return terms;
}

// ---------- Reviews ----------

const starsOf = { ONE: 1, TWO: 2, THREE: 3, FOUR: 4, FIVE: 5 } as const;

type ApiReview = {
  name: string;
  reviewer?: { displayName?: string; isAnonymous?: boolean };
  starRating?: keyof typeof starsOf | "STAR_RATING_UNSPECIFIED";
  comment?: string;
  createTime: string;
  updateTime?: string;
  reviewReply?: { comment: string; updateTime: string };
};

/** One page of reviews, 50 at most (Google's limit), most recently changed first. */
async function liveReviews(c: CallContext, location: string, pageToken?: string): Promise<ReviewsPage> {
  const q = new URLSearchParams({
    pageSize: "50",
    orderBy: "updateTime desc",
    ...(pageToken && { pageToken }),
  });
  const json = await google<{
    reviews?: ApiReview[];
    averageRating?: number;
    totalReviewCount?: number;
    nextPageToken?: string;
  }>(c, "GET", `${V4}/${location}/reviews?${q}`);
  const reviews: Review[] = [];
  for (const r of json.reviews ?? []) {
    const stars = r.starRating && r.starRating !== "STAR_RATING_UNSPECIFIED" ? starsOf[r.starRating] : null;
    if (!stars) continue;
    reviews.push({
      name: r.name,
      reviewer: r.reviewer?.displayName ?? "A Google user",
      anonymous: !!r.reviewer?.isAnonymous,
      stars,
      comment: r.comment?.trim() || null,
      createdAt: r.createTime,
      updatedAt: r.updateTime ?? r.createTime,
      reply: r.reviewReply
        ? {
            comment: r.reviewReply.comment,
            updatedAt: r.reviewReply.updateTime,
          }
        : null,
    });
  }
  return {
    reviews,
    average: json.averageRating ?? null,
    total: json.totalReviewCount ?? reviews.length,
    next: json.nextPageToken ?? null,
  };
}

// ---------- Stub ----------

const stubLocationName = (slug: string) => `accounts/stub/locations/${slug}`;
const stubBiz = (location: string) => {
  const b = stubBusinesses.find((x) => stubLocationName(x.slug) === location);
  if (!b) throw new AppError(404, "not_found", "Google profile not found");
  return b;
};

/** What a stub profile was given, so a change reads back as it does from Google. Lost on restart, like all stub state. */
const stubEdits = new Map<string, Partial<Profile>>();
const weekdayHours = (): OpenPeriod[] => weekdays.slice(0, 5).map((day) => ({ day, open: "09:00", close: "17:00", closeDay: day }));

/** Sample reviews, newest first: stars, how many days ago, who, what they said, and whether the business already replied. */
const stubReviewSeeds: {
  stars: Review["stars"];
  days: number;
  who: string;
  text: string | null;
  reply?: string;
}[] = [
  {
    stars: 5,
    days: 2,
    who: "Priya N.",
    text: "Friendly team and I was seen right on time. Would recommend to anyone nearby.",
  },
  {
    stars: 1,
    days: 5,
    who: "Marcus T.",
    text: "Waited well past my appointment and nobody told me why. Disappointing.",
  },
  {
    stars: 4,
    days: 9,
    who: "Dana K.",
    text: "Good service, a bit pricey, but the result was worth it.",
  },
  { stars: 5, days: 14, who: "Sam R.", text: null },
  {
    stars: 3,
    days: 21,
    who: "Lee W.",
    text: "Fine overall. Parking is hard to find.",
    reply: "Thank you for the feedback, Lee. We'll add clearer parking directions.",
  },
  {
    stars: 5,
    days: 33,
    who: "Ana G.",
    text: "Second visit and just as good as the first. Thank you!",
    reply: "Thank you, Ana! We're glad to see you again.",
  },
  {
    stars: 2,
    days: 47,
    who: "Chris P.",
    text: "The quote changed after I arrived.",
  },
  {
    stars: 5,
    days: 60,
    who: "Jo H.",
    text: "Quick, clean, and kind to my kids.",
  },
];
/** Replies written to the sample reviews, by review name; lost on restart like the rest of the stub's state. */
const stubReplies = new Map<string, { comment: string; updatedAt: string } | null>();

function stubReviews(location: string): ReviewsPage {
  stubBiz(location);
  // Times are measured from the start of today, so asking twice in a day gives the same times (a sync can tell nothing changed).
  const today = Date.parse(new Date().toISOString().slice(0, 10));
  const reviews: Review[] = stubReviewSeeds.map((r, i) => {
    const name = `${location}/reviews/stub_${i}`;
    const written = stubReplies.get(name);
    const base = r.reply
      ? {
          comment: r.reply,
          updatedAt: new Date(today - (r.days - 1) * 86_400_000).toISOString(),
        }
      : null;
    return {
      name,
      reviewer: r.who,
      anonymous: false,
      stars: r.stars,
      comment: r.text,
      createdAt: new Date(today - r.days * 86_400_000).toISOString(),
      updatedAt: new Date(today - r.days * 86_400_000).toISOString(),
      reply: written === undefined ? base : written,
    };
  });
  const average = Math.round((reviews.reduce((n, r) => n + r.stars, 0) / reviews.length) * 10) / 10;
  return { reviews, average, total: reviews.length, next: null };
}

function stubCall(input: ProfileInput): ProfileOutput {
  switch (input.op) {
    case "locations":
      return {
        locations: stubBusinesses.map((b) => ({
          name: stubLocationName(b.slug),
          title: b.name,
          address: b.address,
          placeId: stubPlaceId(b),
        })),
      };
    case "read": {
      const b = stubBiz(input.location);
      return {
        profile: {
          title: b.name,
          primaryCategory: b.categories[0] ?? b.category,
          additionalCategories: b.categories.slice(1),
          description: `${b.name} is a ${b.category.toLowerCase()} in Austin.`,
          services: [],
          website: b.domain ? `https://${b.domain}/` : null,
          phone: b.phone,
          hours: hash(`hours|${b.slug}`) > 0.3 ? weekdayHours() : [],
          specialHours: [],
          pendingEdits: false,
          ...stubEdits.get(input.location),
        },
      };
    }
    case "update": {
      stubBiz(input.location);
      const { change } = input;
      const edits: Partial<Profile> = {
        ...(change.primaryCategory !== undefined && {
          primaryCategory: change.primaryCategory,
        }),
        ...(change.additionalCategories && {
          additionalCategories: change.additionalCategories,
        }),
        ...(change.description !== undefined && {
          description: change.description,
        }),
        ...(change.services && { services: change.services }),
        ...(change.website !== undefined && { website: change.website }),
        ...(change.phone !== undefined && { phone: change.phone }),
        ...(change.hours && { hours: change.hours }),
        ...(change.specialHours && { specialHours: change.specialHours }),
        // Google holds a main category change for review, so the stub says so, like the real one can.
        ...(change.primaryCategory !== undefined && { pendingEdits: true }),
      };
      stubEdits.set(input.location, {
        ...stubEdits.get(input.location),
        ...edits,
      });
      return { ok: true };
    }
    case "post":
      return {
        post: `${input.location}/localPosts/stub_${crypto.randomUUID()}`,
      };
    case "deletePost":
      return { ok: true };
    case "reviews":
      return stubReviews(input.location);
    case "reply":
      stubReplies.set(input.review, {
        comment: input.comment,
        updatedAt: new Date().toISOString(),
      });
      return { ok: true };
    case "deleteReply":
      stubReplies.set(input.review, null);
      return { ok: true };
    case "notifications":
      return { ok: true };
    case "performance": {
      const b = stubBiz(input.location);
      const days: DailyMetrics[] = [];
      for (let d = new Date(`${input.from}T00:00:00Z`); d <= new Date(`${input.to}T00:00:00Z`); d.setUTCDate(d.getUTCDate() + 1)) {
        const day = d.toISOString().slice(0, 10);
        const n = (k: string, max: number) => Math.round(hash(`${k}|${b.slug}|${day}`) * max);
        days.push({
          day,
          calls: n("c", 9),
          websiteClicks: n("w", 14),
          directionRequests: n("d", 11),
          messages: n("g", 2),
          bookings: n("b", 3),
          impressionsMaps: 40 + n("m", 120),
          impressionsSearch: 20 + n("s", 60),
          impressionsMapsMobile: 30 + n("m", 90),
          impressionsSearchMobile: 14 + n("s", 40),
        });
      }
      return { days };
    }
    case "searchTerms": {
      const b = stubBiz(input.location);
      const terms = [
        "dentist near me",
        `${b.category.toLowerCase()} austin`,
        b.name.toLowerCase(),
        "teeth whitening",
        "emergency dentist",
        "dentist open saturday",
      ];
      return {
        terms: terms.map((term) => ({
          term,
          impressions: 15 + Math.round(hash(`t|${b.slug}|${term}|${input.month}`) * 400),
        })),
      };
    }
  }
}

export const googleBusinessProfile: Adapter = {
  provider: "google_business",
  capabilities: ["profile.manage"],
  call: async (_capability, raw, c) => {
    const input = raw as ProfileInput;
    if (c.mode === "stub") return { output: stubCall(input), quantity: 0, costMicros: 0 };
    let output: ProfileOutput;
    switch (input.op) {
      case "locations":
        output = { locations: await liveLocations(c) };
        break;
      case "read":
        output = { profile: await liveRead(c, input.location) };
        break;
      case "update":
        await liveUpdate(c, input.location, input.change);
        output = { ok: true };
        break;
      case "post": {
        const post = await google<{ name: string }>(c, "POST", `${V4}/${input.location}/localPosts`, {
          languageCode: "en-US",
          summary: input.text,
          topicType: "STANDARD",
        });
        output = { post: post.name };
        break;
      }
      case "deletePost":
        await google(c, "DELETE", `${V4}/${input.post}`);
        output = { ok: true };
        break;
      case "reviews":
        output = await liveReviews(c, input.location, input.pageToken);
        break;
      case "reply":
        await google(c, "PUT", `${V4}/${input.review}/reply`, {
          comment: input.comment,
        });
        output = { ok: true };
        break;
      case "deleteReply":
        await google(c, "DELETE", `${V4}/${input.review}/reply`);
        output = { ok: true };
        break;
      case "performance":
        output = {
          days: await livePerformance(c, input.location, input.from, input.to),
        };
        break;
      case "searchTerms":
        output = {
          terms: await liveSearchTerms(c, input.location, input.month),
        };
        break;
      case "notifications": {
        const account = input.location.slice(0, input.location.indexOf("/locations/"));
        await google(c, "PATCH", `${NOTIFY}/${account}/notificationSetting?updateMask=pubsubTopic,notificationTypes`, {
          name: `${account}/notificationSetting`,
          pubsubTopic: input.topic ?? "",
          notificationTypes: input.topic ? NOTICES : [],
        });
        output = { ok: true };
        break;
      }
    }
    return { output, quantity: 0, costMicros: 0 };
  },
};
