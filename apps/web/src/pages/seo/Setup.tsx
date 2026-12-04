// Setting up SEO for a business (/seo/setup), in four steps and a launch:
//   Find       look it up on Google by website or name, and pick it (a draft Location is made)
//   Review     a scan reads its Google Business Profile, the businesses nearest to it, and what people search, then shows it all
//              on one screen to change: the business, its categories, areas and services, competitors, what to track
//   Connect    optionally link its Google Business Profile
//   Approvals   what Marko may do on its own, then the first check starts
//   Launch     the first check's progress, and a first look
// The draft Location and the step are in the address (?location=…&step=…), so a reload or the round trip through
// Google's sign-in carries on where it was. What was picked on Review is kept for the tab until launch.
import { useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from "react";
import { Link, Navigate, useNavigate, useSearchParams } from "react-router";
import { ArrowLeft, ArrowRight, Check, ChevronRight, Loader2, Plus, Search, Star, Store, X } from "lucide-react";
import { Badge, Button, Card, Checkbox, Field, Input, Progress, StatusMark, Tabs, cn, fmt } from "../../components/ui";
import { Feedback, LoadError, useFeedback, useToast } from "../../components/Feedback";
import { GoogleTile } from "../../components/GoogleMarks";
import { messageOf } from "../../lib/api";
import { useLoad } from "../../lib/useLoad";
import { useOrg, useSession } from "../../lib/session";
import { Logo } from "../../components/Logo";
import { locationApi, seoApi, type Details, type Ideas, type Limits, type Place } from "./api";
import {
  CategoriesField,
  ChecksFields,
  CitiesField,
  GridFields,
  ServicesField,
  allowedGridSize,
  checkSummary,
  connectGoogle,
  engines,
  everyLabel,
  nearestReach,
  useOAuthError,
  type Checks,
  type Every,
} from "./fields";
import { miles } from "./distance";
import { EmergencyField, type Emergency } from "./EmergencyField";
import { AutoApplyRows, autoApplyRows, useAutoApply, withDefaults, type Levels } from "./autoApply";
import { forgetSite, pendingSite } from "../../lib/startSite";

type Step = "start" | "review" | "connect" | "autopilot" | "launch";
const steps: { id: Exclude<Step, "launch">; name: string }[] = [
  { id: "start", name: "Find" },
  { id: "review", name: "Review" },
  { id: "connect", name: "Connect" },
  { id: "autopilot", name: "Approvals" },
];
/** Links from before the steps were merged still land on the right one. */
const renamed: Record<string, Step> = { found: "review", track: "review" };

/**
 * The business's full profile costs a request, and ideas cost a request or two: each is asked once per draft while this
 * page is open, shared by the steps that use them. A failed request isn't kept. Ideas are built from the categories,
 * cities and services saved on the Location, so they're asked again when those change.
 */
type Asked<T> = Promise<{ data: T | null; error: unknown }>;
const detailsCache = new Map<string, Asked<Details>>();
const ideasCache = new Map<string, Asked<Ideas>>();
const nearbyCache = new Map<string, Asked<Place[]>>();
function cached<T>(cache: Map<string, Asked<T>>, locationId: string, ask: () => Asked<T>) {
  if (!cache.has(locationId))
    cache.set(
      locationId,
      ask().then((r) => {
        if (r.error) cache.delete(locationId);
        return r;
      }),
    );
  return cache.get(locationId)!;
}
const detailsFor = (orgId: string, locationId: string) =>
  cached(detailsCache, locationId, () => locationApi(orgId, locationId).details.get());
const ideasFor = (orgId: string, locationId: string) => cached(ideasCache, locationId, () => locationApi(orgId, locationId).ideas.get());
const nearbyFor = (orgId: string, locationId: string) =>
  cached(nearbyCache, locationId, () => locationApi(orgId, locationId).competitors.nearby.get());
const forget = (locationId: string) => {
  detailsCache.delete(locationId);
  ideasCache.delete(locationId);
  nearbyCache.delete(locationId);
  picks.drop(locationId);
};

/**
 * What was picked on Review, per draft, kept for the browser tab: going Back, connecting Google or reloading comes back
 * to the same picks, and Auto-apply's Start reads them. Storage that's blocked just means starting from the suggestions.
 */
type Item = { text: string; note?: string };
type Picks = {
  maps: Item[];
  organic: Item[];
  questions: string[];
  mapsSel: string[];
  organicSel: string[];
  qSel: string[];
  checks: Checks;
  rivals: Place[];
};
const picksKey = (locationId: string) => `seo-setup-picks-${locationId}`;
const picks = {
  get(locationId: string): Picks | null {
    try {
      const raw = sessionStorage.getItem(picksKey(locationId));
      const p = raw ? (JSON.parse(raw) as Picks) : null;
      return p && Array.isArray(p.rivals) ? p : null;
    } catch {
      return null;
    }
  },
  set(locationId: string, p: Picks) {
    try {
      sessionStorage.setItem(picksKey(locationId), JSON.stringify(p));
    } catch {
      // Blocked: the picks last while the page is open.
    }
  },
  drop(locationId: string) {
    try {
      sessionStorage.removeItem(picksKey(locationId));
    } catch {
      // Nothing kept to drop.
    }
  },
};
const sameList = (a: string[], b: string[]) => a.join("|") === b.join("|");

export default function Setup() {
  const { can, caller, features, loading, me, org } = useSession();
  const [params, setParams] = useSearchParams();
  const locationId = params.get("location");
  const asked = params.get("step") ?? "";
  const named = (renamed[asked] ?? asked) as Step;
  const step: Step = locationId && (steps.some((s) => s.id === named) || named === "launch") ? named : locationId ? "review" : "start";
  const go = (next: Step, extra: Record<string, string> = {}) =>
    setParams(Object.fromEntries(Object.entries({ location: locationId ?? "", ...extra, step: next }).filter(([, v]) => v)));

  // This page sits outside the app layout (no menu), so it does the layout's sign-in checks itself.
  if (loading) return null;
  if (!me) return <Navigate replace to="/sign-in" state={{ from: "/seo/setup" }} />;
  if (!org) return <Navigate replace to="/onboarding" />;
  // Permissions load after the Organization is chosen: wait for them rather than refuse on a stale answer.
  if (!caller) return null;
  if (features.seo && !features.seo.on) return <Navigate replace to="/" />;
  if (!can("seo", "manage"))
    return (
      <SetupFrame step="start">
        <Card className="max-w-xl">
          <p className="text-[14px] font-medium">Only people who manage SEO can set it up</p>
          <p className="mt-1 text-[13.5px] text-muted">
            Ask an admin of this organization. <Link to="/">Back to the dashboard</Link>
          </p>
        </Card>
      </SetupFrame>
    );

  return (
    <SetupFrame step={step} action={step !== "launch" ? <CancelSetup locationId={locationId} /> : <LeaveSetup locationId={locationId} />}>
      {step === "start" || !locationId ? (
        <StartStep onMade={(id) => go("review", { location: id })} />
      ) : step === "review" ? (
        <ReviewStep locationId={locationId} onNext={() => go("connect")} onRestart={() => setParams({})} />
      ) : step === "connect" ? (
        <ConnectStep locationId={locationId} onBack={() => go("review")} onNext={() => go("autopilot")} />
      ) : step === "autopilot" ? (
        <AutoApplyStep
          locationId={locationId}
          onBack={() => go("connect")}
          onReview={() => go("review")}
          onLaunched={(run) => go("launch", { run })}
        />
      ) : (
        <LaunchStep locationId={locationId} runId={params.get("run")} />
      )}
    </SetupFrame>
  );
}

/**
 * Setup's own full screen: the brand and a way out on top, no app menu, so the person stays on the steps. The steps are
 * a numbered rail beside the content; on a phone the rail is hidden and the step's number and name sit above it.
 */
function SetupFrame({ step, children, action }: { step: Step; children: ReactNode; action?: ReactNode }) {
  const at = step === "launch" ? steps.length : steps.findIndex((s) => s.id === step);
  const current = steps[at];
  return (
    <div className="min-h-full">
      <header className="flex items-center justify-between gap-3 px-4 py-4 sm:px-8">
        <Link to="/" aria-label="Dashboard">
          <Logo size={22} />
        </Link>
        {/* Once launched, the Location is real: it's paused or removed from Settings, not cancelled. */}
        {action}
      </header>
      <main className="mx-auto w-full max-w-[1100px] px-4 pt-6 pb-16 sm:px-8">
        <div className="grid gap-8 md:grid-cols-[180px_minmax(0,1fr)]">
          <nav aria-label="Setup steps" className="hidden md:block">
            <ol className="sticky top-6 space-y-1">
              {steps.map((s, i) => (
                <li
                  key={s.id}
                  aria-current={i === at ? "step" : undefined}
                  className={cn("flex items-center gap-2.5 px-1 py-1.5 text-[13px]", i === at ? "font-medium" : "text-muted")}
                >
                  <span
                    className={cn(
                      "grid size-5 shrink-0 place-items-center rounded-full border text-[11px]",
                      i < at ? "border-ink bg-ink text-on-ink" : i === at ? "border-ink" : "border-line-strong",
                    )}
                  >
                    {i < at ? <Check size={11} strokeWidth={3} aria-hidden /> : i + 1}
                  </span>
                  {s.name}
                </li>
              ))}
            </ol>
          </nav>
          <div className="min-w-0">
            {current && (
              <p className="mb-2 text-[12.5px] text-muted">
                Step {at + 1} of {steps.length}
                {/* The rail beside names the steps; on a phone it's hidden, so the step's name is said here. */}
                <span className="md:hidden"> · {current.name}</span>
              </p>
            )}
            {children}
          </div>
        </div>
      </main>
    </div>
  );
}

/** Once launched the checks run on our side: the person can go to SEO (or anywhere) and come back to results. */
function LeaveSetup({ locationId }: { locationId: string | null }) {
  const navigate = useNavigate();
  return (
    <Button variant="ghost" size="sm" onClick={() => navigate(locationId ? `/?location=${locationId}` : "/")}>
      Leave, we'll keep going
    </Button>
  );
}

/** Leaves setup for good: a draft is removed (nothing was launched or charged), and the person goes to the dashboard. */
function CancelSetup({ locationId }: { locationId: string | null }) {
  const org = useOrg();
  const navigate = useNavigate();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const cancel = async () => {
    setBusy(true);
    if (locationId) {
      const r = await locationApi(org.id, locationId).status.post({ status: "archived" });
      if (r.error) {
        setBusy(false);
        return toast.error(messageOf(r.error), "Could not cancel setup");
      }
      forget(locationId);
    }
    navigate("/", { replace: true });
  };
  return (
    <Button variant="ghost" size="sm" disabled={busy} onClick={() => void cancel()}>
      {busy ? "Cancelling…" : "Cancel"}
    </Button>
  );
}

function Title({ children, sub }: { children: ReactNode; sub?: ReactNode }) {
  return (
    <div className="mb-8">
      <h1 className="font-serif text-[30px] leading-[1.1] tracking-[-0.02em] sm:text-[36px]">{children}</h1>
      {sub && <p className="mt-2 text-[14px] text-muted">{sub}</p>}
    </div>
  );
}

/** The bar at the foot of a step, kept in view: what it comes to on the left, its message and buttons on the right. */
function Footer({ fb, note, children }: { fb?: ReturnType<typeof useFeedback>; note?: ReactNode; children: ReactNode }) {
  return (
    <div className="sticky bottom-0 z-10 mt-10 -mx-4 border-t border-line bg-bg/95 px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] backdrop-blur sm:-mx-8 sm:px-8">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        {note && <p className="min-w-0 flex-1 basis-72 text-[13px] text-muted">{note}</p>}
        <div className="ml-auto flex flex-1 flex-wrap items-center justify-end gap-2 sm:flex-none">
          {fb && <Feedback {...fb.props} />}
          {children}
        </div>
      </div>
    </div>
  );
}

// ---------- Find ----------

function StartStep({ onMade }: { onMade: (id: string) => void }) {
  const org = useOrg();
  const navigate = useNavigate();
  const toast = useToast();
  // The website typed on the marketing site, if any (lib/startSite.ts): the search starts with it, once.
  const [query, setQuery] = useState(() => pendingSite() ?? "");
  const [found, setFound] = useState<Place[] | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const fb = useFeedback();
  const find = async (q: string) => {
    setBusy("search");
    fb.clear();
    const r = await seoApi(org.id).find.post({ query: q });
    setBusy(null);
    if (r.error) return fb.fail(messageOf(r.error), "Could not search");
    setFound(r.data);
  };
  const search = (e: FormEvent) => {
    e.preventDefault();
    void find(query);
  };
  const started = useRef(false);
  useEffect(() => {
    const site = pendingSite();
    if (started.current || !site) return;
    started.current = true;
    forgetSite();
    void find(site);
    // Runs once, on arrival.
    // oxlint-disable-next-line react/exhaustive-deps
  }, []);
  const pick = async (p: Place) => {
    setBusy(p.placeId);
    const r = await seoApi(org.id).locations.post({ place: p, name: p.name, lat: p.lat, lng: p.lng });
    setBusy(null);
    if (r.error) {
      // Already set up: carry on with its draft, or open it.
      const existing = (r.error.value as { details?: { locationId?: string; status?: string } } | undefined)?.details;
      if ((r.error as { status: number }).status === 409 && existing?.locationId) {
        if (existing.status === "draft") return onMade(existing.locationId);
        toast.success(`${p.name} is already set up`, "Here's where it stands.");
        return navigate(`/?location=${existing.locationId}`);
      }
      return fb.fail(messageOf(r.error), "Could not add it");
    }
    onMade(r.data.id);
  };
  return (
    <div className="max-w-xl">
      <Title>Find your business</Title>
      <form onSubmit={search}>
        <Field label="Website or Google business name">
          <div className="flex flex-col gap-2 sm:flex-row">
            <Input
              size="lg"
              icon={<Search size={16} />}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="mapleandmaindental.com"
              autoFocus
            />
            <Button type="submit" variant="primary" className="h-10" disabled={busy === "search" || query.trim().length < 2}>
              {busy === "search" ? "Looking…" : "Find it"}
            </Button>
          </div>
        </Field>
      </form>
      <Feedback {...fb.props} className="mt-3" />
      {found && (
        <div className="mt-6">
          <p className="mb-2 text-[13px] font-medium">{found.length ? "Which one is it?" : "Nothing found. Try its address or website."}</p>
          <ul className="divide-y divide-line rounded-xl border border-line bg-surface">
            {found.map((p) => (
              <li key={p.placeId}>
                <button
                  type="button"
                  disabled={!!busy}
                  onClick={() => void pick(p)}
                  className="flex w-full items-start gap-3 px-4 py-3 text-left hover:bg-hover disabled:opacity-60"
                >
                  <Store size={16} className="mt-0.5 shrink-0 text-muted" aria-hidden />
                  <span className="min-w-0 flex-1">
                    <span className="block text-[14px] font-medium">{p.name}</span>
                    <span className="block truncate text-[12.5px] text-muted">{[p.category, p.address].filter(Boolean).join(" · ")}</span>
                  </span>
                  {p.rating !== null && <Rating rating={p.rating} reviews={p.reviewCount} />}
                  {busy === p.placeId ? (
                    <Loader2 size={15} className="mt-0.5 animate-spin text-muted" aria-hidden />
                  ) : (
                    <ChevronRight size={15} className="mt-0.5 shrink-0 text-subtle" aria-hidden />
                  )}
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

function Rating({ rating, reviews }: { rating: number; reviews: number | null }) {
  return (
    <span className="num inline-flex shrink-0 items-center gap-1 text-[12.5px] text-muted">
      <Star size={12} className="fill-current text-warn" aria-hidden />
      {rating.toFixed(1)}
      {reviews !== null && <span className="text-subtle">({fmt(reviews)})</span>}
    </span>
  );
}

// ---------- Review ----------

type Part = "profile" | "competitors" | "keywords" | "questions";
type PartState = "waiting" | "running" | "done" | "failed";
const scanLines: { id: Part; label: string }[] = [
  { id: "profile", label: "Your Google Business Profile" },
  { id: "competitors", label: "Competitors nearby" },
  { id: "keywords", label: "Keywords people search" },
  { id: "questions", label: "Questions people ask AI" },
];

type Form = { name: string; website: string; categories: string[]; cities: string[]; services: string[]; emergency: Emergency };
type Basis = { categories: string[]; cities: string[]; services: string[]; emergency: Emergency };
type Track = Omit<Picks, "checks" | "rivals">;

const ideaItem = (k: { term: string; monthlySearches: number | null }): Item => ({
  text: k.term,
  note: k.monthlySearches ? `${fmt(k.monthlySearches)}/mo` : undefined,
});
const addTo = (items: Item[], text: string) => (items.some((k) => k.text === text) ? items : [...items, { text }]);
const toggle = (list: string[], v: string) => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);

/** What to track from fresh ideas: the most searched ticked within the Plan, about six of each, plus anything typed in. */
function trackFrom(i: Ideas, l: Limits, extraQuestions: string[], kept?: Track): Track {
  const room = l.keywords ?? Infinity;
  // One keyword limit covers both lists (a term on both counts once). Maps costs a search per spot, so fewer.
  const maps = i.maps.slice(0, Math.min(6, room)).map((k) => k.term);
  const organic: string[] = [];
  for (const k of i.organic) {
    if (organic.length >= 8 || maps.length + organic.length >= room) break;
    if (!maps.includes(k.term)) organic.push(k.term);
  }
  // What the person typed themselves stays, ticked.
  const own = (items: Item[], from: { term: string }[]) => items.filter((x) => !from.some((k) => k.term === x.text));
  const ownMaps = kept ? own(kept.maps, i.maps) : [];
  const ownOrganic = kept ? own(kept.organic, i.organic) : [];
  const questions = [...new Set([...i.questions, ...extraQuestions])];
  const ownQ = kept ? kept.questions.filter((q) => !questions.includes(q)) : [];
  return {
    maps: [...i.maps.map(ideaItem), ...ownMaps],
    organic: [...i.organic.map(ideaItem), ...ownOrganic],
    questions: [...questions, ...ownQ],
    mapsSel: [...maps, ...ownMaps.map((x) => x.text)],
    organicSel: [...organic, ...ownOrganic.map((x) => x.text)],
    qSel: [...i.questions.slice(0, Math.min(6, l.questions ?? 6)), ...ownQ],
  };
}

/**
 * One screen of everything we found, to change before the first check. A scan reads it first, each part ticked off as
 * it arrives: the Google Business Profile (its categories and areas are saved as the starting point, so ideas are built from
 * them), the businesses nearest to it in its category, and the ideas for what to track.
 */
function ReviewStep({ locationId, onNext, onRestart }: { locationId: string; onNext: () => void; onRestart: () => void }) {
  const org = useOrg();
  const navigate = useNavigate();
  const here = locationApi(org.id, locationId);
  const [parts, setParts] = useState<Record<Part, PartState>>({
    profile: "running",
    competitors: "waiting",
    keywords: "waiting",
    questions: "waiting",
  });
  const [failed, setFailed] = useState<unknown>(null);
  const [address, setAddress] = useState<string | null>(null);
  const [center, setCenter] = useState<{ lat: number; lng: number } | null>(null);
  const [details, setDetails] = useState<Details | null>(null);
  const [limits, setLimits] = useState<Limits | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [form, setForm] = useState<Form | null>(null);
  const [basis, setBasis] = useState<Basis | null>(null);
  const [nearby, setNearby] = useState<Place[]>([]);
  const [rivals, setRivals] = useState<Place[]>([]);
  const [track, setTrack] = useState<Track | null>(null);
  const [checks, setChecks] = useState<Checks | null>(null);
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState<"save" | "ideas" | null>(null);
  const fb = useFeedback();

  useEffect(() => {
    let live = true;
    const mark = (p: Part, s: PartState) => live && setParts((x) => ({ ...x, [p]: s }));
    void (async () => {
      const first = await here.get();
      if (!live) return;
      if (first.error) return setFailed(first.error);
      let l = first.data;
      if (l.status !== "draft") return navigate(`/?location=${l.id}`, { replace: true });
      mark("competitors", "running");
      const [d, near, lim] = await Promise.all([
        detailsFor(org.id, locationId).then((r) => (mark("profile", r.error ? "failed" : "done"), r)),
        nearbyFor(org.id, locationId).then((r) => (mark("competitors", r.error ? "failed" : "done"), r)),
        seoApi(org.id).limits.get(),
      ]);
      if (!live) return;
      if (lim.error) return setFailed(lim.error);
      // A first visit starts from the profile: its first three categories and its own city.
      if (!l.categories.length && !l.cities.length && d.data) {
        const r = await here.patch({ categories: d.data.categories.slice(0, 3), cities: d.data.cities.slice(0, 1) });
        if (r.data) {
          l = r.data;
          ideasCache.delete(locationId);
        }
      }
      mark("keywords", "running");
      mark("questions", "running");
      const i = await ideasFor(org.id, locationId);
      if (!live) return;
      mark("keywords", i.error ? "failed" : "done");
      mark("questions", i.error ? "failed" : "done");
      if (i.error || !i.data) return setFailed(i.error ?? { value: "No ideas came back." });
      const ideas = i.data;
      // Services start from the ideas' own, and are saved so the ideas and the list agree.
      if (!l.services.length && ideas.services.length) {
        const r = await here.patch({ services: ideas.services });
        if (r.data) l = r.data;
      }
      const kept = picks.get(locationId);
      setAddress(l.address);
      setCenter(l.lat !== null && l.lng !== null ? { lat: l.lat, lng: l.lng } : null);
      setDetails(d.data);
      setLimits(lim.data);
      setProblem(ideas.problem ?? null);
      setForm({
        name: l.name,
        website: l.website ?? "",
        categories: l.categories,
        cities: l.cities,
        services: l.services,
        emergency: l.takesEmergencies,
      });
      setBasis({ categories: l.categories, cities: l.cities, services: l.services, emergency: l.takesEmergencies });
      setNearby(near.data ?? []);
      setRivals(kept?.rivals ?? (near.data ?? []).slice(0, 4));
      setTrack(kept ?? trackFrom(ideas, lim.data, d.data?.questions ?? []));
      const every: Every = lim.data.checksPerMonth === null || lim.data.checksPerMonth >= 4 ? "weekly" : "monthly";
      setChecks(
        kept?.checks ?? {
          gridSize: allowedGridSize(l.gridSize, lim.data),
          gridRadiusM: nearestReach(l.gridRadiusM),
          checkEvery: every,
          engines: [...engines],
        },
      );
      // A moment on the ticked list, so the scan reads as done before the screen changes.
      window.setTimeout(() => live && setReady(true), kept ? 0 : 500);
    })();
    return () => {
      live = false;
    };
    // The scan runs once per draft; `here` and `navigate` are rebuilt every render.
    // oxlint-disable-next-line react/exhaustive-deps
  }, [org.id, locationId]);

  // Kept for the tab as they change: Back, Google's sign-in and a reload come back to the same picks.
  useEffect(() => {
    if (track && checks) picks.set(locationId, { ...track, checks, rivals });
  }, [locationId, track, checks, rivals]);

  const keywordCount = useMemo(() => (track ? new Set([...track.mapsSel, ...track.organicSel]).size : 0), [track]);

  if (failed) return <LoadError what="your business">{messageOf(failed as Parameters<typeof messageOf>[0])}</LoadError>;
  if (!ready || !form || !track || !checks || !limits || !basis) return <Scan parts={parts} />;

  const stale =
    !sameList(form.categories, basis.categories) ||
    !sameList(form.cities, basis.cities) ||
    !sameList(form.services, basis.services) ||
    form.emergency !== basis.emergency;
  const over =
    (limits.keywords !== null && keywordCount > limits.keywords) || (limits.questions !== null && track.qSel.length > limits.questions);

  const saveLists = () =>
    here.patch({
      name: form.name,
      website: form.website.trim() || null,
      services: form.services,
      categories: form.categories,
      cities: form.cities,
      // Asked of everyone, never guessed: the button waits for an answer.
      ...(form.emergency !== null ? { takesEmergencies: form.emergency } : {}),
    });

  // New categories, areas or services: ask for ideas built from them, keeping what was typed in.
  const refreshIdeas = async () => {
    setBusy("ideas");
    fb.clear();
    const r = await saveLists();
    if (r.error) {
      setBusy(null);
      return fb.fail(messageOf(r.error), "Could not update ideas");
    }
    ideasCache.delete(locationId);
    const i = await ideasFor(org.id, locationId);
    setBusy(null);
    if (i.error || !i.data) return fb.fail(messageOf(i.error as Parameters<typeof messageOf>[0]), "Could not update ideas");
    setBasis({ categories: form.categories, cities: form.cities, services: form.services, emergency: form.emergency });
    setTrack(trackFrom(i.data, limits, details?.questions ?? [], track));
    setProblem(i.data.problem ?? null);
  };

  const save = async (e: FormEvent) => {
    e.preventDefault();
    setBusy("save");
    fb.clear();
    const r = await saveLists();
    if (r.error) {
      setBusy(null);
      return fb.fail(messageOf(r.error));
    }
    const c = await here.patch({
      gridSize: checks.gridSize,
      gridRadiusM: checks.gridRadiusM,
      checkEvery: checks.checkEvery,
      // None ticked (only allowed with no questions): the assistants stay as they were, rather than all three.
      ...(checks.engines.length ? { engines: checks.engines } : {}),
    });
    setBusy(null);
    if (c.error) return fb.fail(messageOf(c.error));
    onNext();
  };

  // Not this business: the draft goes, and setup starts again.
  const restart = async () => {
    const r = await here.status.post({ status: "archived" });
    if (r.error) return fb.fail(messageOf(r.error), "Could not start again");
    forget(locationId);
    onRestart();
  };

  return (
    <form onSubmit={save}>
      <Title sub="Change anything that's off.">Here's what we found</Title>
      <div className="grid items-start gap-4 lg:grid-cols-2">
        <div className="space-y-4">
          <Section title="Business">
            <div className="space-y-4">
              <Field label="Name">
                <Input required maxLength={200} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
              </Field>
              <div>
                <p className="text-[13.5px]">{address ?? "No address"}</p>
                <button
                  type="button"
                  onClick={() => void restart()}
                  className="text-[12.5px] text-muted underline underline-offset-2 hover:text-fg"
                >
                  Not this business?
                </button>
              </div>
              <Field label="Website">
                <Input value={form.website} onChange={(e) => setForm({ ...form, website: e.target.value })} placeholder="example.com" />
              </Field>
              <CategoriesField
                orgId={org.id}
                label="Categories"
                hint={null}
                max={10}
                value={form.categories}
                onChange={(categories) => setForm({ ...form, categories })}
                suggestions={[...(details?.categories ?? []), ...(details?.related ?? [])]}
                note={details?.problem}
              />
            </div>
          </Section>
          <Section title="Areas you serve">
            <CitiesField
              orgId={org.id}
              locationId={locationId}
              label="Cities and towns"
              hint={null}
              value={form.cities}
              onChange={(cities) => setForm({ ...form, cities })}
              suggestions={details?.cities}
            />
          </Section>
          <Section title="Services">
            <ServicesField value={form.services} onChange={(services) => setForm({ ...form, services })} suggestions={details?.topics} />
          </Section>
          <Section title="Emergency work">
            <EmergencyField value={form.emergency} onChange={(emergency) => setForm({ ...form, emergency })} />
          </Section>
        </div>

        <div className="space-y-4">
          <Competitors locationId={locationId} nearby={nearby} value={rivals} onChange={setRivals} />
          <Section
            title="What to track"
            right={
              <span className={cn("num text-[12.5px]", over ? "text-bad" : "text-muted")}>
                {keywordCount}
                {limits.keywords !== null && `/${limits.keywords}`} keywords · {track.qSel.length}
                {limits.questions !== null && `/${limits.questions}`} questions
              </span>
            }
          >
            {stale && (
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-lg bg-hover px-3 py-2 text-[13px]">
                <span>New categories, areas or services</span>
                <Button type="button" size="sm" disabled={busy === "ideas"} onClick={() => void refreshIdeas()}>
                  {busy === "ideas" ? "Updating…" : "Update ideas"}
                </Button>
              </div>
            )}
            {problem && <p className="mb-3 text-[12.5px] text-muted">{problem}</p>}
            <TrackLists track={track} onChange={setTrack} />
          </Section>
          <details className="group rounded-xl border border-line bg-surface">
            <summary className="flex cursor-pointer list-none flex-wrap items-baseline justify-between gap-x-3 gap-y-1 px-4 py-3 [&::-webkit-details-marker]:hidden">
              <span className="inline-flex items-center gap-2 text-[14px] font-medium">
                <ChevronRight size={15} className="text-subtle transition-transform group-open:rotate-90" aria-hidden />
                How it's checked
              </span>
              <span className="text-[12.5px] text-muted">
                {everyLabel[checks.checkEvery]} · {miles(checks.gridRadiusM)} around you · {checks.engines.length} AI assistant
                {checks.engines.length === 1 ? "" : "s"}
              </span>
            </summary>
            <div className="space-y-6 border-t border-line p-4">
              <GridFields value={checks} onChange={setChecks} limits={limits} center={center} />
              <ChecksFields value={checks} onChange={setChecks} limits={limits} grid={false} />
            </div>
          </details>
        </div>
      </div>
      <Footer
        fb={fb}
        note={
          form.emergency === null ? (
            <span className="text-muted">Say whether you take emergency work to go on.</span>
          ) : (
            <span className={cn("num", over && "text-bad")}>
              {checkSummary(checks, { maps: track.mapsSel.length, organic: track.organicSel.length, questions: track.qSel.length })}
            </span>
          )
        }
      >
        <Button
          type="submit"
          variant="primary"
          disabled={busy !== null || over || form.emergency === null || (!keywordCount && !track.qSel.length)}
          className="flex-1 sm:flex-none"
        >
          {busy === "save" ? "Saving…" : "Looks right"} <ArrowRight size={14} aria-hidden />
        </Button>
      </Footer>
    </form>
  );
}

/** Each part of the scan ticked off as it arrives. */
function Scan({ parts }: { parts: Record<Part, PartState> }) {
  return (
    <div className="max-w-xl">
      <Title>Looking you up</Title>
      <ul className="space-y-3.5">
        {scanLines.map((l) => (
          <li key={l.id} className={cn("flex items-center gap-3 text-[15px]", parts[l.id] === "waiting" && "text-subtle")}>
            <StatusIcon status={parts[l.id]} />
            {l.label}
            {parts[l.id] === "failed" && <span className="text-[12.5px] text-muted">Couldn't be read</span>}
          </li>
        ))}
      </ul>
    </div>
  );
}

function Section({ title, right, children }: { title: string; right?: ReactNode; children: ReactNode }) {
  return (
    <Card>
      <div className="mb-3 flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <h2 className="text-[15px] font-medium">{title}</h2>
        {right}
      </div>
      {children}
    </Card>
  );
}

/**
 * The businesses nearest in the same category, to keep or remove, and a search to add one. Kept ones are added as
 * competitors at launch; everyone who shows up for the keywords is compared too.
 */
function Competitors({
  locationId,
  nearby,
  value,
  onChange,
}: {
  locationId: string;
  nearby: Place[];
  value: Place[];
  onChange: (v: Place[]) => void;
}) {
  const org = useOrg();
  const [query, setQuery] = useState("");
  const [found, setFound] = useState<Place[] | null>(null);
  const [busy, setBusy] = useState(false);
  const fb = useFeedback();
  const kept = new Set(value.map((p) => p.placeId));
  const offered = nearby.filter((p) => !kept.has(p.placeId));
  const find = async () => {
    if (query.trim().length < 2) return;
    setBusy(true);
    fb.clear();
    const r = await locationApi(org.id, locationId).competitors.find.post({ query: query.trim() });
    setBusy(false);
    if (r.error) return fb.fail(messageOf(r.error), "Could not search");
    setFound(r.data.filter((p) => !kept.has(p.placeId)));
  };
  const add = (p: Place) => {
    onChange([...value, p]);
    setFound(null);
    setQuery("");
  };
  return (
    <Section title="Competitors">
      {value.length ? (
        <ul className="-my-1 divide-y divide-line">
          {value.map((p) => (
            <li key={p.placeId} className="flex items-center gap-3 py-2">
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[13.5px] font-medium">{p.name}</span>
                <span className="block truncate text-[12.5px] text-muted">{p.address}</span>
              </span>
              {p.rating !== null && <Rating rating={p.rating} reviews={p.reviewCount} />}
              <button
                type="button"
                onClick={() => onChange(value.filter((x) => x.placeId !== p.placeId))}
                aria-label={`Remove ${p.name}`}
                className="grid size-8 shrink-0 place-items-center rounded-lg text-muted hover:bg-hover hover:text-fg"
              >
                <X size={15} />
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-[13px] text-muted">None picked. Everyone who shows up for your keywords is still compared.</p>
      )}
      {offered.length > 0 && (
        <div className="mt-3 flex flex-wrap gap-1.5">
          {offered.map((p) => (
            <button
              key={p.placeId}
              type="button"
              onClick={() => add(p)}
              className="inline-flex h-7 items-center gap-1 rounded-full border border-dashed border-line-strong px-2.5 text-[12.5px] text-muted hover:bg-hover hover:text-fg"
            >
              <Plus size={12} aria-hidden />
              {p.name}
            </button>
          ))}
        </div>
      )}
      <div className="mt-3 flex gap-2">
        <Input
          size="sm"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              void find();
            }
          }}
          placeholder="Another business's name"
          aria-label="Find a competitor"
        />
        <Button type="button" size="sm" disabled={busy || query.trim().length < 2} onClick={() => void find()}>
          {busy ? "Looking…" : "Find"}
        </Button>
      </div>
      <Feedback {...fb.props} className="mt-2" />
      {found && (
        <ul className="mt-2 divide-y divide-line rounded-lg border border-line">
          {found.length ? (
            found.map((p) => (
              <li key={p.placeId}>
                <button type="button" onClick={() => add(p)} className="flex w-full items-center gap-3 px-3 py-2 text-left hover:bg-hover">
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[13px] font-medium">{p.name}</span>
                    <span className="block truncate text-[12px] text-muted">{p.address}</span>
                  </span>
                  <Plus size={14} className="shrink-0 text-muted" aria-hidden />
                </button>
              </li>
            ))
          ) : (
            <li className="px-3 py-2 text-[13px] text-muted">Nothing found near you by that name.</li>
          )}
        </ul>
      )}
    </Section>
  );
}

const trackTabs = [
  { id: "maps", label: "Google Maps" },
  { id: "organic", label: "Google search" },
  { id: "ai", label: "AI questions" },
] as const;
type TrackTab = (typeof trackTabs)[number]["id"];

/** What to track, one tab per way it's checked: Maps (short terms), Google search (with the place), AI (questions). */
function TrackLists({ track, onChange }: { track: Track; onChange: (t: Track) => void }) {
  const [tab, setTab] = useState<TrackTab>("maps");
  const [draft, setDraft] = useState("");
  const items: Item[] = tab === "maps" ? track.maps : tab === "organic" ? track.organic : track.questions.map((text) => ({ text }));
  const sel = tab === "maps" ? track.mapsSel : tab === "organic" ? track.organicSel : track.qSel;
  const flip = (t: string) =>
    onChange(
      tab === "maps"
        ? { ...track, mapsSel: toggle(track.mapsSel, t) }
        : tab === "organic"
          ? { ...track, organicSel: toggle(track.organicSel, t) }
          : { ...track, qSel: toggle(track.qSel, t) },
    );
  const add = () => {
    const raw = draft.trim();
    if (!raw) return;
    const t = tab === "ai" ? raw : raw.toLowerCase();
    onChange(
      tab === "maps"
        ? { ...track, maps: addTo(track.maps, t), mapsSel: [...new Set([...track.mapsSel, t])] }
        : tab === "organic"
          ? { ...track, organic: addTo(track.organic, t), organicSel: [...new Set([...track.organicSel, t])] }
          : {
              ...track,
              questions: track.questions.includes(t) ? track.questions : [...track.questions, t],
              qSel: [...new Set([...track.qSel, t])],
            },
    );
    setDraft("");
  };
  const placeholder =
    tab === "maps" ? "Add a keyword, like emergency dentist" : tab === "organic" ? "Add a search, like dentist austin" : "Add a question";
  return (
    <>
      <Tabs
        tabs={trackTabs.map((t) => ({
          id: t.id,
          label: t.label,
          count: t.id === "maps" ? track.mapsSel.length : t.id === "organic" ? track.organicSel.length : track.qSel.length,
        }))}
        value={tab}
        onChange={setTab}
      />
      <ul className="mt-2 max-h-[340px] overflow-y-auto">
        {items.map((i) => (
          <li key={i.text}>
            <label className="flex cursor-pointer items-center gap-3 rounded-lg px-1 py-1.5 text-[13.5px] hover:bg-hover">
              <Checkbox checked={sel.includes(i.text)} onChange={() => flip(i.text)} label={`Track ${i.text}`} />
              <span className="min-w-0 flex-1">{i.text}</span>
              {i.note && <span className="num shrink-0 text-[12.5px] text-muted">{i.note}</span>}
            </label>
          </li>
        ))}
      </ul>
      <div className="mt-2 flex gap-2">
        <Input
          size="sm"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              add();
            }
          }}
          placeholder={placeholder}
          aria-label={placeholder}
        />
        <Button type="button" size="sm" icon={<Plus size={14} />} onClick={add} disabled={!draft.trim()}>
          Add
        </Button>
      </div>
    </>
  );
}

// ---------- Connect ----------

function ConnectStep({ locationId, onBack, onNext }: { locationId: string; onBack: () => void; onNext: () => void }) {
  const org = useOrg();
  const profile = useLoad(() => seoApi(org.id).profile.locations.get(), [org.id]);
  const [busy, setBusy] = useState(false);
  const fb = useFeedback();
  const connected = !!profile.data?.connected;
  useOAuthError((text) => fb.fail(text, "Could not connect"));

  const connect = async () => {
    setBusy(true);
    const error = await connectGoogle(org.id, `/seo/setup?location=${locationId}&step=connect`);
    setBusy(false);
    if (error) fb.fail(error, "Could not connect");
  };

  return (
    <div className="max-w-xl">
      <Title sub="Optional. You can connect later.">Connect Google</Title>
      <Card pad={false} className="divide-y divide-line">
        <div className="flex items-center gap-3 p-4">
          <GoogleTile product="business_profile" />
          <div className="min-w-0 flex-1">
            <p className="text-[14px] font-medium">Google Business Profile</p>
            <p className="text-[13px] text-muted">Calls and clicks, and one-click posts and profile changes</p>
          </div>
          {connected ? (
            <Badge tone="good">Connected</Badge>
          ) : (
            <Button size="sm" variant="primary" disabled={busy || profile.loading} onClick={() => void connect()}>
              Connect
            </Button>
          )}
        </div>
      </Card>
      <Footer fb={fb}>
        <Button variant="ghost" icon={<ArrowLeft size={14} />} onClick={onBack}>
          Back
        </Button>
        <Button variant={connected ? "primary" : "secondary"} onClick={onNext} className="flex-1 sm:flex-none">
          {connected ? "Continue" : "Skip for now"} <ArrowRight size={14} aria-hidden />
        </Button>
      </Footer>
    </div>
  );
}

// ---------- Auto-apply ----------

function AutoApplyStep({
  locationId,
  onBack,
  onReview,
  onLaunched,
}: {
  locationId: string;
  onBack: () => void;
  onReview: () => void;
  onLaunched: (runId: string) => void;
}) {
  const org = useOrg();
  const { stored, canSee, canEdit, save } = useAutoApply();
  const [levels, setLevels] = useState<Levels | null>(null);
  const [phase, setPhase] = useState<"saving" | "starting" | null>(null);
  const fb = useFeedback();
  const kept = useMemo(() => picks.get(locationId), [locationId]);

  useEffect(() => {
    if (levels || !stored.data) return;
    setLevels(withDefaults(stored.data as Record<string, string>));
  }, [levels, stored.data]);

  if (!kept)
    return (
      <div className="max-w-xl">
        <Title sub="What you picked to track wasn't kept in this tab.">Pick what to track again</Title>
        <Button variant="primary" onClick={onReview}>
          Back to the review
        </Button>
      </div>
    );

  // Starting shows at once, phase by phase: saving the picks (together), then starting the checks.
  const launch = async () => {
    setPhase("saving");
    fb.clear();
    const fail = (e: unknown) => {
      setPhase(null);
      fb.fail(messageOf(e as Parameters<typeof messageOf>[0]), "Could not start");
    };
    const here = locationApi(org.id, locationId);
    const both = kept.mapsSel.filter((t) => kept.organicSel.includes(t));
    const mapsOnly = kept.mapsSel.filter((t) => !kept.organicSel.includes(t));
    const organicOnly = kept.organicSel.filter((t) => !kept.mapsSel.includes(t));
    const s = (stored.data ?? {}) as Record<string, string>;
    // Auto-apply only where it changed (a default never saved counts as a change), and only by someone who may change it.
    const levelSaves =
      canEdit && levels ? autoApplyRows.filter((r) => s[r.action] !== levels[r.action]).map((r) => save(r.action, levels[r.action])) : [];
    const saved = await Promise.all([
      ...levelSaves,
      both.length ? here.keywords.post({ terms: both, source: "onboarding" }) : null,
      mapsOnly.length ? here.keywords.post({ terms: mapsOnly, source: "onboarding", maps: true, organic: false }) : null,
      organicOnly.length ? here.keywords.post({ terms: organicOnly, source: "onboarding", maps: false, organic: true }) : null,
      kept.qSel.length ? here.questions.post({ texts: kept.qSel, source: "onboarding" }) : null,
      ...kept.rivals.map((p) => here.competitors.overrides.post({ action: "added", place: p })),
    ]);
    const failed = saved.find((r) => r?.error);
    if (failed) return fail(failed.error);
    setPhase("starting");
    const r = await here.launch.post();
    if (r.error) return fail(r.error);
    forget(locationId);
    onLaunched(r.data.runId);
  };

  if (phase)
    return (
      <div className="max-w-xl">
        <Title>Starting your first check</Title>
        <ul className="space-y-3.5">
          <li className="flex items-center gap-3 text-[15px]">
            <StatusIcon status={phase === "saving" ? "running" : "done"} />
            Saving what you picked
          </li>
          <li className={cn("flex items-center gap-3 text-[15px]", phase === "saving" && "text-subtle")}>
            <StatusIcon status={phase === "starting" ? "running" : "waiting"} />
            Starting the checks
          </li>
        </ul>
      </div>
    );

  return (
    <div className="max-w-xl">
      <Title>What should Marko do on its own?</Title>
      {canSee ? (
        stored.error ? (
          <LoadError what="Auto-apply">{stored.error}</LoadError>
        ) : (
          levels && (
            <Card>
              <AutoApplyRows value={levels} onChange={setLevels} disabled={!canEdit} />
            </Card>
          )
        )
      ) : (
        <p className="text-[13.5px] text-muted">To-dos wait for your approval. An admin can change that.</p>
      )}
      <p className="mt-3 text-[13px] text-muted">
        Listings, website fixes and links wait in the To-do list for you. Change these later in Search settings.
      </p>
      <Footer fb={fb} note="The first check takes about 5 minutes. You can leave meanwhile.">
        <Button variant="ghost" icon={<ArrowLeft size={14} />} onClick={onBack}>
          Back
        </Button>
        <Button variant="primary" disabled={canSee && !levels} onClick={() => void launch()} className="flex-1 sm:flex-none">
          Start first check <ArrowRight size={14} aria-hidden />
        </Button>
      </Footer>
    </div>
  );
}

// ---------- Launch ----------

type RunProgress = { finished: boolean; checks: { kind: string; status: string; calls: number; received: number }[] };

function LaunchStep({ locationId, runId }: { locationId: string; runId: string | null }) {
  const org = useOrg();
  const navigate = useNavigate();
  const loc = useLoad(() => locationApi(org.id, locationId).get(), [org.id, locationId]);
  const [progress, setProgress] = useState<RunProgress | null>(null);
  const [pollError, setPollError] = useState<string | null>(null);
  const finished = !!progress?.finished;
  const toast = useToast();
  const name = loc.data?.name;
  // Said when it's done (the toast is announced), for anyone not watching the list fill in.
  const said = useRef(false);
  useEffect(() => {
    if (!finished || said.current) return;
    said.current = true;
    toast.success(`${name ?? "Your business"} is set up`, "Your first look is ready.");
  }, [finished, name, toast]);
  const overview = useLoad(
    () => (finished ? locationApi(org.id, locationId).overview.get() : Promise.resolve({ data: null, error: null })),
    [org.id, locationId, finished],
  );

  useEffect(() => {
    if (!runId || finished) return;
    let live = true;
    const poll = async () => {
      const r = await locationApi(org.id, locationId).runs({ runId }).get();
      if (!live) return;
      if (r.error) {
        // A run that isn't this Location's, or one that can't be read: stop asking.
        clearInterval(t);
        setPollError(messageOf(r.error));
      } else setProgress(r.data);
    };
    void poll();
    const t = setInterval(() => void poll(), 2000);
    return () => {
      live = false;
      clearInterval(t);
    };
  }, [org.id, locationId, runId, finished]);

  const open = () => navigate(`/?location=${locationId}`);
  if (!runId || pollError) {
    return (
      <div className="max-w-xl">
        <Title
          sub={
            pollError ? `We can't show their progress here (${pollError}), but they carry on; results appear as they come in.` : undefined
          }
        >
          Your checks are running
        </Title>
        <Button variant="primary" onClick={open}>
          Open the dashboard <ArrowRight size={14} aria-hidden />
        </Button>
      </div>
    );
  }

  const spots = (loc.data?.gridSize ?? 7) ** 2;
  const assistants = loc.data?.engines.length || 1;
  const line = (kind: string, calls: number) =>
    kind === "maps"
      ? `Searching Google Maps from ${spots} spots for ${plural(Math.round(calls / spots), "keyword")}`
      : kind === "organic"
        ? `Checking Google search for ${plural(calls, "keyword")}`
        : kind === "audit"
          ? `Auditing ${loc.data?.website ?? "your website"}`
          : `Asking ${plural(assistants, "assistant")} ${plural(Math.round(calls / assistants), "question")}`;
  const order = ["maps", "organic", "ai", "audit"];
  const rows = (progress?.checks ?? []).toSorted((a, b) => order.indexOf(a.kind) - order.indexOf(b.kind));
  const o = overview.data;
  const todos = o ? o.openTodos.maps + o.openTodos.keywords + o.openTodos.ai : 0;

  return (
    <div className="max-w-xl">
      <Title sub="You can leave this page; we'll keep going.">
        {finished ? `${loc.data?.name ?? "Your business"} is set up` : "Running your first check"}
      </Title>
      <ul className="space-y-4">
        {!rows.length && (
          <li className="flex items-center gap-3 text-[14px]">
            <StatusIcon status="running" />
            Starting the checks
          </li>
        )}
        {rows.map((c) => (
          <li key={c.kind}>
            <div className="flex items-center gap-3 text-[14px]">
              <StatusIcon status={c.status} />
              <span className="flex-1">{line(c.kind, c.calls)}</span>
              {/* An audit is one crawl: a count of one says nothing. */}
              {c.kind !== "audit" && (
                <span className="num text-[12.5px] text-muted">
                  {c.received} of {c.calls}
                </span>
              )}
            </div>
            <Progress
              value={c.calls ? (c.received / c.calls) * 100 : c.status === "done" ? 100 : 0}
              tone={c.status === "failed" ? "bad" : "ink"}
              className="mt-2 ml-8"
            />
          </li>
        ))}
        <li className={cn("flex items-center gap-3 text-[14px]", !rows.length && "opacity-40")}>
          <StatusIcon
            status={
              finished ? "done" : rows.length && rows.every((c) => c.status === "done" || c.status === "failed") ? "running" : "waiting"
            }
          />
          Writing your first to-dos
        </li>
      </ul>
      {finished && o && (
        <Card className="mt-8">
          <p className="text-[13px] text-muted">First look</p>
          <p className="mt-2 font-serif text-[22px] leading-snug tracking-[-0.015em]">{firstLook(o, todos)}</p>
          <Button className="mt-5" variant="primary" onClick={open}>
            Open the dashboard <ArrowRight size={14} aria-hidden />
          </Button>
        </Card>
      )}
      {overview.error && <LoadError what="the first look">{overview.error}</LoadError>}
    </div>
  );
}

const plural = (n: number, word: string) => `${n} ${n === 1 ? word : `${word}s`}`;

/**
 * The first look in a few sentences: only what was checked (no Maps line without Maps keywords), and a start near zero
 * said to be the usual start, with the to-dos as the way up, so setup doesn't end on a row of zeros.
 */
function firstLook(
  o: { maps: { top3: number; spots: number }; keywords: { firstPage: number; total: number }; ai: { named: number; total: number } },
  todos: number,
) {
  const parts = [
    o.maps.spots ? `in the map's top 3 across ${Math.round((o.maps.top3 / o.maps.spots) * 100)}% of your area` : null,
    o.keywords.total ? `on Google's first page for ${o.keywords.firstPage} of ${plural(o.keywords.total, "keyword")}` : null,
    o.ai.total ? `named in ${o.ai.named} of ${plural(o.ai.total, "AI answer")}` : null,
  ].filter((p): p is string => !!p);
  const said = parts.length ? `You're ${parts.length > 1 ? `${parts.slice(0, -1).join(", ")} and ${parts.at(-1)}` : parts[0]}.` : "";
  const nothingYet = o.maps.top3 === 0 && o.keywords.firstPage === 0 && o.ai.named === 0;
  const next = todos
    ? `${nothingYet ? "That's a usual start. " : ""}We have ${plural(todos, "to-do")} to move it up, the quickest first.`
    : `${nothingYet ? "That's a usual start. " : ""}To-dos come after the next check.`;
  return `${said} ${next}`.trim();
}

function StatusIcon({ status }: { status: string }) {
  return (
    <span className="grid size-5 shrink-0 place-items-center">
      {status === "done" ? (
        <StatusMark tone="good" kind="check" label="Done" />
      ) : status === "failed" ? (
        <StatusMark tone="bad" kind="alert" label="Failed" />
      ) : status === "waiting" ? (
        <span className="size-1.5 rounded-full bg-line-strong" aria-hidden />
      ) : (
        <Loader2 size={15} className="animate-spin text-muted" aria-label="Running" />
      )}
    </span>
  );
}
