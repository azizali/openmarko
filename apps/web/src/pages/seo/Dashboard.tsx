// The dashboard (/) when SEO is in the build (Home.tsx loads it): where one Location stands, then what needs someone.
// First the map: the share of the area in Google Maps' top 3 with its change, one keyword's grid a month ago beside
// today's, and what was done in the last 30 days, so the work is seen with the result. A row offers to connect the
// Google Business Profile while it isn't linked, and another Search Console while the website isn't linked to it
// (SearchConsole.tsx).
// Then "How you're doing" (Google search, AI answers and the website's audit, each opening its page or, with nothing
// to show yet, offering the step that fills it) and the profile's
// results (ProfileResults.tsx). Last, what the competitors ahead of you have that you don't, each opening its to-do
// (or saying what to do), beside what was done this week (ADR 0052). The Location is Search's own (`?location=`, else the one last opened,
// else the first), with a switcher when there are several; with none launched, the dashboard offers setup.
import { useState, type ReactNode } from "react";
import { Link, useNavigate } from "react-router";
import { ArrowRight, Briefcase, ChevronRight, Globe, Library, Loader2, Plug } from "lucide-react";
import { Button, ButtonLink, Card, PageHeader, Progress, StatusMark, cn } from "../../components/ui";
import { LoadError, useToast } from "../../components/Feedback";
import { GoogleIcon } from "../../components/GoogleMarks";
import { useLoad } from "../../lib/useLoad";
import { useSession } from "../../lib/session";
import { locationApi, seoApi, type GapsAcross, type Overview, type Todo, type Todos } from "./api";
import { Change, CheckIcon, GridThumb, type CheckId } from "./parts";
import { connectGoogle } from "./fields";
import { CheckNow, kindsOf, useAfterCheck, useCheckStatus, type CheckKind } from "./checks";
import { ProfileResults } from "./ProfileResults";
import { FactIcon, Pair, fixFor, howTo } from "./gaps";
import { ConfirmedLine } from "./confirmed";
import { ConnectSearchConsoleRow } from "./SearchConsole";
import { LocationSwitcher, SeoScope, useSeo, useSeoHref, useSeoLocation } from "./Seo";

const pct = (part: number, whole: number) => (whole ? Math.round((part / whole) * 100) : 0);
/** Done in the last seven days. */
const thisWeek = (at: string | Date | null) => !!at && Date.now() - new Date(at).getTime() <= 7 * 86_400_000;

export default function SeoDashboard() {
  const { can } = useSession();
  const { locations, value } = useSeoLocation();

  if (locations.error)
    return (
      <>
        <PageHeader title="Dashboard" />
        <LoadError what="where you stand">{locations.error}</LoadError>
      </>
    );
  if (!locations.data) return <PageHeader title="Dashboard" />;
  if (!value) {
    const draft = locations.data.find((l) => l.status === "draft");
    return (
      <>
        <PageHeader title="Dashboard" />
        {can("seo", "manage") && (
          <Card className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-[14px] font-medium">
              {draft ? `Finish setting up ${draft.name}` : "See where you show up on Google and in AI answers"}
            </p>
            <Link
              to={draft ? `/seo/setup?location=${draft.id}` : "/seo/setup"}
              className="inline-flex h-9 items-center rounded-lg bg-ink px-3.5 text-[13.5px] font-medium text-on-ink hover:opacity-90"
            >
              {draft ? "Continue setup" : "Set up Search"}
            </Link>
          </Card>
        )}
      </>
    );
  }
  return (
    <SeoScope value={value}>
      <Standing />
    </SeoScope>
  );
}

function Standing() {
  const { orgId, location, can } = useSeo();
  const overview = useLoad(() => locationApi(orgId, location.id).overview.get(), [orgId, location.id]);
  const todos = useLoad(() => locationApi(orgId, location.id).todos.get(), [orgId, location.id]);
  const reload = async () => {
    await Promise.all([overview.reload(), todos.reload()]);
  };
  // Each kind of check reloads the numbers as it finishes, and the to-dos once the cycle has written them.
  useAfterCheck(kindsOf.dashboard, reload);
  const o = overview.data;

  return (
    <>
      <PageHeader
        title="Dashboard"
        sub={`How ${location.name} shows up on Google and in AI answers, and what to do next.`}
        actions={<CheckNow view="dashboard" before={<LocationSwitcher />} />}
      />
      {overview.error ? (
        <LoadError what="where you stand">{overview.error}</LoadError>
      ) : (
        <div className="space-y-8">
          <FirstCheck />
          <MapStanding data={o} open={todos.data?.open.length ?? null} />
          {!location.profileLinked && can("manage") && <ConnectGoogle />}
          {location.website && !location.searchConsole && can("manage") && <ConnectSearchConsoleRow />}
          <Figures data={o} />
          {o?.profile && <ProfileResults profile={o.profile} />}
          {todos.error ? (
            <LoadError what="your to-dos">{todos.error}</LoadError>
          ) : (
            todos.data && (
              <div className="grid items-start gap-x-6 gap-y-8 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
                <Gaps open={todos.data.open} />
                <DoneThisWeek done={todos.data.done.filter((d) => thisWeek(d.decidedAt))} />
              </div>
            )
          )}
        </div>
      )}
    </>
  );
}

// ---------- The first check ----------

/** Within the last half hour: a kind finished during the cycle still running. */
const recent = (at: string | Date) => Date.now() - new Date(at).getTime() < 30 * 60_000;

const kindLines: Record<CheckKind, string> = {
  maps: "Searching Google Maps across your area",
  organic: "Checking Google search",
  ai: "Asking the AI assistants",
  audit: "Auditing your website",
  backlinks: "Reading who links to your website",
};

/**
 * While the Location's first check runs (no kind has finished before), its progress: a row per kind with how many of
 * its results are in, then the to-dos being written. It goes once every kind is in.
 */
function FirstCheck() {
  const status = useCheckStatus();
  if (!status) return null;
  // The first cycle: nothing finished before it (a kind done within the last half hour is this cycle's own).
  const first = status.kinds.every((k) => !k.lastCheckedAt || recent(k.lastCheckedAt));
  if (!first || (!status.kinds.some((k) => k.running) && !status.finishing)) return null;
  // The kinds this cycle covers: running, or already in (or failed). One it never started, like an audit with no website, isn't listed.
  const rows = status.kinds.filter((k) => k.running || k.lastCheckedAt || k.lastError);
  return (
    <Card>
      <p className="text-[15px] font-medium">Running your first check</p>
      <p className="mt-0.5 text-[13px] text-muted">About 5 minutes. The figures fill in as results arrive.</p>
      <ul className="mt-4 space-y-3">
        {rows.map((k) => (
          <li key={k.kind}>
            <div className="flex items-center gap-3 text-[13.5px]">
              <span className="grid size-5 shrink-0 place-items-center">
                {k.running ? (
                  <Loader2 size={15} className="animate-spin text-muted" aria-label="Running" />
                ) : k.lastError ? (
                  <StatusMark tone="bad" kind="alert" label="Failed" />
                ) : (
                  <StatusMark tone="good" kind="check" label="Done" />
                )}
              </span>
              <span className="flex-1">{kindLines[k.kind]}</span>
              {k.running && k.kind !== "audit" && k.kind !== "backlinks" && (
                <span className="num text-[12.5px] text-muted">
                  {k.running.received} of {k.running.calls}
                </span>
              )}
            </div>
            {k.running && (
              <Progress value={k.running.calls ? (k.running.received / k.running.calls) * 100 : 0} tone="ink" className="mt-1.5 ml-8" />
            )}
          </li>
        ))}
        <li className={cn("flex items-center gap-3 text-[13.5px]", !status.finishing && "text-subtle")}>
          <span className="grid size-5 shrink-0 place-items-center">
            {status.finishing ? (
              <Loader2 size={15} className="animate-spin text-muted" aria-label="Running" />
            ) : (
              <span className="size-1.5 rounded-full bg-line-strong" aria-hidden />
            )}
          </span>
          Writing your first to-dos
        </li>
      </ul>
    </Card>
  );
}

// ---------- The map, and what was done ----------

/** Whether a kind of check has never finished and is running now: its figure is on its way, not missing. */
function useChecking() {
  const status = useCheckStatus();
  return (kind: CheckKind) => {
    const k = status?.kinds.find((x) => x.kind === kind);
    return !!k && !k.lastCheckedAt && (!!k.running || !!status?.finishing);
  };
}

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
const listOf = (parts: string[]) => (parts.length < 2 ? (parts[0] ?? "") : `${parts.slice(0, -1).join(", ")} and ${parts.at(-1)}`);

/** What was done in the last 30 days, as a sentence: "12 review replies, 4 Google posts and 3 website fixes". */
function workLine(w: Overview["work"]) {
  return listOf(
    [
      w.replies && plural(w.replies, "review reply", "review replies"),
      w.posts && plural(w.posts, "Google post", "Google posts"),
      w.profile && plural(w.profile, "profile change", "profile changes"),
      w.website && plural(w.website, "website fix", "website fixes"),
    ].filter((x): x is string => !!x),
  );
}

/** How many of a grid's spots have the business in the top 3. */
const top3 = (ranks: (number | null)[]) => ranks.filter((r) => r !== null && r <= 3).length;

/** The room a grid is drawn in, whatever its size: a larger grid has smaller spots. */
const gapFor = (size: number, width: number) => Math.round(width / (size - 1));

/**
 * The page's one large figure: how much of the area sees the business in Google Maps' top 3, and its change in 30 days,
 * with what was done in the month and the way to every keyword. Beside it, the map of the keyword that gained most, a
 * month ago and today: that whole side is a link to the keyword's own page. `open` is how many to-dos wait, offered
 * when nothing was done.
 */
function MapStanding({ data, open }: { data: Overview | null; open: number | null }) {
  const { can } = useSeo();
  const href = useSeoHref();
  const checking = useChecking()("maps");
  const maps = data?.maps;
  const tracked = !!maps?.keywords;
  const share = maps && maps.spots ? pct(maps.top3, maps.spots) : null;
  const moved = maps?.moved ?? null;
  const done = data ? workLine(data.work) : "";
  return (
    <section
      aria-labelledby="map-standing"
      className="grid overflow-hidden rounded-xl border border-line bg-surface shadow-card lg:grid-cols-[minmax(0,1fr)_auto]"
    >
      <div className="flex min-w-0 flex-col p-5 sm:p-7">
        <h2 id="map-standing" className="flex items-center gap-2 text-[13.5px] font-medium">
          {check("maps")}
          Google Maps
        </h2>
        <p className="mt-4 flex flex-wrap items-baseline gap-x-3 gap-y-1">
          <span className="num font-serif text-[44px] leading-none tracking-[-0.02em]">
            {checking ? (
              <Loader2 size={30} className="animate-spin text-subtle" aria-label="Checking" />
            ) : share === null ? (
              none
            ) : (
              `${share}%`
            )}
          </span>
          {share !== null && maps && !checking && (
            <Change by={maps.top3Before === null ? null : share - pct(maps.top3Before, maps.spots)} unit="pts" />
          )}
        </p>
        <p className="mt-2 text-[15px] text-pretty">
          {checking ? (
            <span className="text-muted">Checking…</span>
          ) : tracked ? (
            "of your area sees you in Google's top 3"
          ) : data ? (
            <span className="text-muted">No Maps keywords yet.</span>
          ) : null}
        </p>
        {data && tracked && (
          <p className="mt-4 max-w-[46ch] text-[13.5px] text-pretty text-muted">
            {done ? (
              <>
                In the last 30 days: <span className="text-fg">{done}</span>.
              </>
            ) : (
              <>
                Nothing was changed in the last 30 days.{" "}
                {!!open && <NextLink to={href("/seo/plan")}>{plural(open, "to-do", "to-dos")} would help</NextLink>}
              </>
            )}
          </p>
        )}
        {data && (tracked || can("track")) && (
          <div className="mt-auto pt-5">
            <ButtonLink to={href("/seo/maps")}>
              {tracked && maps ? `See all ${plural(maps.keywords, "keyword", "keywords")}` : "Add keywords"}
              <ChevronRight size={14} aria-hidden className="-mr-1" />
            </ButtonLink>
          </div>
        )}
      </div>
      {moved && !checking && (
        // The whole map side is one link to the keyword's own page: its full map, who is ahead, and the last 90 days.
        <Link
          to={href(`/seo/maps/${moved.id}`)}
          aria-label={`Open the map for ${moved.term}`}
          className="group flex flex-col justify-center gap-4 border-t border-line bg-bg px-5 py-5 transition-colors hover:bg-hover sm:px-7 lg:border-t-0 lg:border-l"
        >
          <p className="flex items-baseline justify-between gap-4 text-[13px]">
            <span className="min-w-0 truncate font-medium">{moved.term}</span>
            <span className="shrink-0 text-[12.5px] text-muted">{moved.gridBefore ? "Moved the most" : "Your first map"}</span>
          </p>
          <div className="flex items-center justify-center gap-4">
            {moved.gridBefore && (
              <>
                <figure className="text-center">
                  <GridThumb
                    size={moved.size}
                    ranks={moved.gridBefore}
                    gap={gapFor(moved.size, 84)}
                    pad={10}
                    label={`A month ago: top 3 at ${top3(moved.gridBefore)} of ${moved.size * moved.size} spots`}
                  />
                  <figcaption className="mt-2 text-[12.5px] text-muted">
                    A month ago
                    <span className="num block">{top3(moved.gridBefore)} spots</span>
                  </figcaption>
                </figure>
                <ArrowRight size={18} className="mb-9 shrink-0 text-subtle" aria-hidden />
              </>
            )}
            <figure className="text-center">
              <GridThumb
                size={moved.size}
                ranks={moved.grid}
                gap={gapFor(moved.size, 126)}
                pad={13}
                label={`Today: top 3 at ${top3(moved.grid)} of ${moved.size * moved.size} spots`}
              />
              <figcaption className="mt-2 text-[12.5px] font-medium">
                Today
                <span className="num block text-good">{top3(moved.grid)} spots in the top 3</span>
              </figcaption>
            </figure>
          </div>
          <p className="flex items-center justify-end gap-0.5 text-[13px] text-muted group-hover:text-fg">
            Open the map
            <ChevronRight size={14} aria-hidden className="transition-transform group-hover:translate-x-0.5" />
          </p>
        </Link>
      )}
    </section>
  );
}

// ---------- The three figures ----------

/** A figure, or, with nothing to show yet, what fills it: a link. */
type Tile = {
  id: string;
  /** The check that fills it. */
  kind?: CheckKind;
  icon: ReactNode;
  label: string;
  to: string;
  figure: ReactNode;
  tail: string;
  change?: ReactNode;
  next?: ReactNode;
  /** How full its ring is, and in what colour: absent while there's nothing to show. */
  ring?: { part: number; whole: number; color: string };
};

/**
 * A ring filled to a share (9 of 14 keywords, a health of 86): the figure at a glance. Drawn from the top, clockwise;
 * an empty share still shows its track, so a ring at zero reads as zero rather than as missing.
 */
function Ring({ part, whole, color, size = 64 }: { part: number; whole: number; color: string; size?: number }) {
  const stroke = 8;
  const r = (size - stroke) / 2;
  const length = 2 * Math.PI * r;
  const share = whole ? Math.min(1, Math.max(0, part / whole)) : 0;
  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="shrink-0" aria-hidden>
      <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--active)" strokeWidth={stroke} />
      {share > 0 && (
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={color}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={`${share * length} ${length}`}
          transform={`rotate(-90 ${size / 2} ${size / 2})`}
        />
      )}
    </svg>
  );
}

/** Where a ring sits while its figure can't be drawn: the empty track, the same size, so the cells line up. */
const emptyRing = <Ring part={0} whole={1} color="var(--active)" />;

/** Google search, AI answers and the website's audit in one card: a figure each, beside a ring filled to it. */
function Figures({ data }: { data: Overview | null }) {
  const { location, can } = useSeo();
  const checking = useChecking();
  const list = (data ? tiles(data, location.id, can("manage")) : placeholders).map((t) =>
    t.kind && checking(t.kind)
      ? {
          ...t,
          figure: <Loader2 size={22} className="animate-spin text-subtle" aria-hidden />,
          tail: "Checking…",
          next: null,
          change: undefined,
          ring: undefined,
        }
      : t,
  );
  return (
    <section aria-labelledby="how">
      <h2 id="how" className="mb-2 text-[14px] font-medium">
        How you're doing
      </h2>
      <div className="grid divide-y divide-line overflow-hidden rounded-xl border border-line bg-surface shadow-card sm:grid-cols-3 sm:divide-x sm:divide-y-0">
        {list.map((t) => {
          const box = "flex min-w-0 items-center gap-4 p-4 sm:px-5";
          const ring = t.ring ? <Ring {...t.ring} /> : emptyRing;
          const body = (
            <span className="flex min-w-0 flex-col">
              <span className="flex items-center gap-2 text-[13px] text-muted group-hover:text-fg">
                {t.icon}
                <span className="truncate">{t.label}</span>
                {!t.next && (
                  <ChevronRight size={14} aria-hidden className="-ml-0.5 shrink-0 opacity-0 transition-opacity group-hover:opacity-100" />
                )}
              </span>
              <span className="num mt-2.5 font-serif text-[28px] leading-none tracking-[-0.015em]">{t.figure}</span>
              <span className="mt-1.5 text-[12.5px] leading-snug text-muted">{t.tail}</span>
              {t.next !== undefined ? <span className="pt-2">{t.next}</span> : t.change && <span className="pt-1.5">{t.change}</span>}
            </span>
          );
          // Nothing to show: the cell holds its next step, so the cell itself isn't a link (no link inside a link).
          if (t.next !== undefined)
            return (
              <div key={t.id} className={box}>
                {ring}
                {body}
              </div>
            );
          return (
            <Link key={t.id} to={t.to} className={cn(box, "group transition-colors hover:bg-hover")}>
              {ring}
              {body}
            </Link>
          );
        })}
      </div>
    </section>
  );
}

const none = <span className="text-subtle">–</span>;
const check = (id: CheckId) => <CheckIcon check={id} size={16} look="duotone" />;
const placeholders: Tile[] = ["keywords", "ai", "audit"].map((id) => ({
  id,
  icon: <span className="size-4 rounded bg-hover" />,
  label: "",
  to: "",
  figure: none,
  tail: "",
  next: null,
}));

/** A figure's next step when it has nothing to show. */
function NextLink({ to, children }: { to: string; children: ReactNode }) {
  return (
    <Link to={to} className="inline-flex items-center gap-0.5 text-[13px] font-medium text-fg underline-offset-2 hover:underline">
      {children}
      <ChevronRight size={13} aria-hidden />
    </Link>
  );
}

function tiles(o: Overview, locationId: string, manage: boolean): Tile[] {
  const at = (page: string) => `/seo/${page}?location=${locationId}`;
  const { keywords, ai, site } = o;
  // With nothing to show and no step this member can take, the card says why and offers nothing.
  const only = (step: ReactNode) => (manage ? step : null);
  return [
    {
      id: "keywords",
      kind: "organic",
      icon: check("keywords"),
      label: "Google search",
      to: at("keywords"),
      figure: keywords.total ? (
        <>
          {keywords.firstPage}
          <span className="text-[18px] text-muted"> of {keywords.total}</span>
        </>
      ) : (
        none
      ),
      tail: keywords.total ? "on the first page" : "No search keywords yet",
      change: <Change by={keywords.firstPageBefore === null ? null : keywords.firstPage - keywords.firstPageBefore} unit="more" />,
      next: keywords.total ? undefined : <NextLink to={at("keywords")}>Add keywords</NextLink>,
      ring: keywords.total ? { part: keywords.firstPage, whole: keywords.total, color: "var(--check-search)" } : undefined,
    },
    {
      id: "ai",
      kind: "ai",
      icon: check("ai"),
      label: "AI answers",
      to: at("ai"),
      figure: ai.total ? (
        <>
          {ai.named}
          <span className="text-[18px] text-muted"> of {ai.total}</span>
        </>
      ) : (
        none
      ),
      tail: ai.total ? "name you" : "No questions yet",
      change: <Change by={ai.namedBefore === null ? null : ai.named - ai.namedBefore} unit="more" />,
      next: ai.total ? undefined : <NextLink to={at("ai")}>Add questions</NextLink>,
      ring: ai.total ? { part: ai.named, whole: ai.total, color: "var(--check-ai)" } : undefined,
    },
    {
      id: "audit",
      kind: "audit",
      icon: <Globe size={16} className="text-muted" aria-hidden />,
      label: "Website audit",
      to: at("site-audit"),
      figure: site ? (
        <>
          {site.health}
          <span className="text-[18px] text-muted">/100</span>
        </>
      ) : (
        none
      ),
      tail: site ? "site health" : o.location.website ? "No audit yet" : "No website",
      change: <Change by={!site || site.healthBefore === null ? null : site.health - site.healthBefore} unit="pts" />,
      next: site ? undefined : o.location.website ? (
        <NextLink to={at("site-audit")}>Audit now</NextLink>
      ) : (
        only(<NextLink to={at("settings")}>Add your website</NextLink>)
      ),
      ring: site ? { part: site.health, whole: 100, color: "var(--good)" } : undefined,
    },
  ];
}

// ---------- What needs someone, and what was done ----------

/** How many to-dos the dashboard shows: the rest are on the To-do list. */
const FIRST = 3;

/** A section's heading, above its card, with its way to the whole list. */
function ListHeading({ id, title, to, more }: { id: string; title: string; to: string; more?: string }) {
  return (
    <div className="mb-2 flex items-baseline justify-between gap-3">
      <h2 id={id} className="text-[14px] font-medium">
        {title}
      </h2>
      {more && (
        <Link to={to} className="inline-flex items-center gap-0.5 text-[13px] whitespace-nowrap text-muted hover:text-fg">
          {more}
          <ChevronRight size={14} aria-hidden />
        </Link>
      )}
    </div>
  );
}

/**
 * What the competitors ahead of you have that you don't (ADR 0052): a row per thing compared that one of
 * them beats you on, naming the one most often ahead of you and how many more do, theirs beside yours, and the to-do
 * that fixes it, opened on the To-do list; without one, what to do about it. Then what plays took from them: the
 * services the leader's customers mention and the directories AI answers cite, each opening its to-do.
 */
function Gaps({ open }: { open: Todo[] }) {
  const { orgId, location } = useSeo();
  const href = useSeoHref();
  const page = useLoad(() => locationApi(orgId, location.id).results.competitors.gaps.get(), [orgId, location.id]);
  const rivalServices = open.find(
    (s) => s.kind === "profile_change" && s.play === "service-list" && (s.payload as { from?: unknown }).from,
  );
  const listings = open.filter((s) => s.kind === "listing");
  const g = page.data;
  const rows = (g?.gaps.length ?? 0) + (rivalServices ? 1 : 0) + (listings.length ? 1 : 0);
  return (
    <section aria-labelledby="gaps">
      <ListHeading id="gaps" title="What competitors have that you don't" to={href("/seo/competitors")} more="Compare" />
      <LoadError what="what competitors have">{page.error}</LoadError>
      {g && (
        <div className="rounded-xl border border-line bg-surface px-4 shadow-card sm:px-5">
          {rows ? (
            <ul className="divide-y divide-line">
              {g.gaps.map((f) => (
                <GapRow key={f.key} fact={f} of={g.competitors} open={open} />
              ))}
              {rivalServices && (
                <TodoGap
                  icon={<Briefcase size={16} />}
                  label="Services their customers mention"
                  line={`${(rivalServices.payload as { from: { name: string } }).from.name}'s customers mention ${plural(
                    servicesAdded(rivalServices),
                    "service",
                    "services",
                  )} your profile doesn't list.`}
                  to={href(`/seo/plan?open=${rivalServices.id}`)}
                  button="Open the to-do"
                />
              )}
              {listings.length > 0 && (
                <TodoGap
                  icon={<Library size={16} />}
                  label="Directories AI answers cite"
                  line={`AI answers keep citing ${listings
                    .map((s) => (s.payload as { domain: string }).domain)
                    .slice(0, 3)
                    .join(", ")}${listings.length > 3 ? ` and ${listings.length - 3} more` : ""}, and you're not listed there.`}
                  to={listings.length === 1 ? href(`/seo/plan?open=${listings[0]!.id}`) : href("/seo/plan?from=listings")}
                  button={listings.length === 1 ? "Open the to-do" : `See ${listings.length}`}
                />
              )}
            </ul>
          ) : (
            <p className="py-3 text-[13.5px] text-muted">
              {g.compared
                ? g.competitors
                  ? "None of the competitors ahead of you has more, from what their profiles show."
                  : "No competitors ahead of you yet. They show up after the first checks."
                : "Once your business is matched to its Google place, this compares it with the competitors ahead of you."}
            </p>
          )}
        </div>
      )}
    </section>
  );
}

type Gap = GapsAcross["gaps"][number];

/** How many services a list to tick would add. */
const servicesAdded = (s: Todo) => {
  const p = s.payload as { before: unknown[]; after: unknown[] };
  return p.after.length - p.before.length;
};

/** One thing a competitor beats you on: who, theirs beside yours, and its to-do or what to do. */
function GapRow({ fact, of, open }: { fact: Gap; of: number; open: Todo[] }) {
  const href = useSeoHref();
  const fix = fixFor(fact, open);
  const more = fact.ahead - 1;
  return (
    <li className="flex items-start gap-3 py-3.5">
      <FactIcon fact={fact} whose="them" />
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-1.5">
          <div className="min-w-0">
            <p className="text-[14px] font-medium">{fact.label}</p>
            <p className="text-[12.5px] text-muted">
              {fact.competitor.name}
              {more > 0 && ` and ${more} more of your top ${of}`}
              {!fact.scale && `: ${fact.them}. You: ${fact.you}.`}
            </p>
          </div>
          {fix ? (
            <ButtonLink size="sm" to={href(`/seo/plan?open=${fix.id}`)}>
              Open the to-do
            </ButtonLink>
          ) : (
            fact.key === "website" && (
              <ButtonLink size="sm" variant="ghost" to={href("/seo/settings")}>
                Add your website
              </ButtonLink>
            )
          )}
        </div>
        <Pair fact={fact} />
        {fact.key === "categories" && fact.missing.length > 0 && (
          <p className="mt-1.5 text-[12.5px] text-muted">
            They list {fact.missing.slice(0, 4).join(", ")}
            {fact.missing.length > 4 ? ` and ${fact.missing.length - 4} more` : ""}.
          </p>
        )}
        {!fix && <p className="mt-1.5 text-[12.5px] text-muted">{howTo(fact)}</p>}
      </div>
    </li>
  );
}

/** A gap a play already turned into a to-do: what they have, and the way to it. */
function TodoGap({ icon, label, line, to, button }: { icon: ReactNode; label: string; line: string; to: string; button: string }) {
  return (
    <li className="flex items-start gap-3 py-3.5">
      <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-check-rivals/15 text-check-rivals" aria-hidden>
        {icon}
      </span>
      <div className="flex min-w-0 flex-1 flex-wrap items-start justify-between gap-x-3 gap-y-1.5">
        <div className="min-w-0">
          <p className="text-[14px] font-medium">{label}</p>
          <p className="text-[12.5px] text-muted">{line}</p>
        </div>
        <ButtonLink size="sm" to={to}>
          {button}
        </ButtonLink>
      </div>
    </li>
  );
}

/** What was done in the last seven days, newest first, each with what can be confirmed of it; Undo and the rest of the month are on the To-do list. */
function DoneThisWeek({ done }: { done: Todos["done"] }) {
  const href = useSeoHref();
  return (
    <section aria-labelledby="done-week">
      <ListHeading
        id="done-week"
        title="Done this week"
        to={href("/seo/plan")}
        more={done.length > FIRST ? `All ${done.length}` : done.length ? "To-do list" : undefined}
      />
      <div className="rounded-xl border border-line bg-surface px-4 shadow-card sm:px-5">
        {done.length ? (
          <ul className="divide-y divide-line">
            {done.slice(0, FIRST).map((d) => (
              <li key={d.id} className="flex items-start gap-3 py-3 text-[14px]">
                <StatusMark tone="good" kind="check" label="Done" className="mt-0.5" />
                <div className="min-w-0">
                  <p className="text-balance">{d.title}</p>
                  <ConfirmedLine confirmed={d.confirmed} />
                </div>
              </li>
            ))}
          </ul>
        ) : (
          <p className="py-3 text-[13.5px] text-muted">Nothing yet. What you or Auto-apply do shows here.</p>
        )}
      </div>
    </section>
  );
}

// ---------- Connect ----------

/**
 * Connects the Google Business Profile: Google's sign-in first if no Google account is connected yet, then Search
 * settings with the profile open to pick (`?link=profile`).
 */
function ConnectGoogleButton() {
  const { orgId, location } = useSeo();
  const navigate = useNavigate();
  const toast = useToast();
  const profiles = useLoad(() => seoApi(orgId).profile.locations.get(), [orgId]);
  const [busy, setBusy] = useState(false);
  const to = `/seo/settings?location=${location.id}&link=profile`;
  const connect = async () => {
    if (profiles.data?.connected) return navigate(to);
    setBusy(true);
    const error = await connectGoogle(orgId, to);
    setBusy(false);
    if (error) toast.error(error, "Could not connect Google");
  };
  return (
    <Button
      size="sm"
      icon={<GoogleIcon product="business_profile" size={15} />}
      disabled={busy || profiles.loading}
      onClick={() => void connect()}
    >
      Google Business Profile
    </Button>
  );
}

function ConnectGoogle() {
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-xl border border-line bg-surface px-4 py-3">
      <p className="flex min-w-0 flex-1 basis-60 items-center gap-2 text-[13.5px]">
        <Plug size={15} className="shrink-0 text-muted" aria-hidden />
        Connect Google to see clicks, calls and visits.
      </p>
      <ConnectGoogleButton />
    </div>
  );
}
