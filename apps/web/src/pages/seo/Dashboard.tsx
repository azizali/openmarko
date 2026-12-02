// The dashboard (/) when SEO is in the build (Home.tsx loads it): where one Location stands, and what to do next.
// Its five figures (Google Maps, Google search, AI answers, its Google Business Profile, its website's audit) each open
// their page, or, with nothing to show yet, offer the step that fills them. A row offers to connect the Google Business
// Profile while it isn't linked. Under them: the first few actions and what was done this week, beside what's behind
// the numbers (Breakdown.tsx). The
// Location is Search's own (`?location=`, else the one last opened, else the first), with a switcher when there are
// several; with none launched, the dashboard offers setup.
import { useState, type ReactNode } from "react";
import { Link, useNavigate } from "react-router";
import { Check, ChevronRight, CircleAlert, Globe, Loader2, Plug } from "lucide-react";
import { Button, Card, PageHeader, Progress, cn } from "../../components/ui";
import { LoadError, useToast } from "../../components/Feedback";
import { GoogleIcon } from "../../components/GoogleMarks";
import { useLoad } from "../../lib/useLoad";
import { useSession } from "../../lib/session";
import { locationApi, seoApi, type Overview } from "./api";
import { Change, CheckIcon, type CheckId } from "./parts";
import { connectGoogle } from "./fields";
import { CheckLine, CheckNowButton, kindsOf, useAfterCheck, useCheckStatus, type CheckKind } from "./checks";
import { Breakdown, NextSteps } from "./Breakdown";
import { DoneList } from "./actions";
import { LocationSwitcher, SeoScope, useSeo, useSeoLocation } from "./Seo";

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
  const suggestions = useLoad(() => locationApi(orgId, location.id).suggestions.get(), [orgId, location.id]);
  const reload = async () => {
    await Promise.all([overview.reload(), suggestions.reload()]);
  };
  // Each kind of check reloads the numbers as it finishes, and the suggestions once the cycle has written them.
  useAfterCheck(kindsOf.dashboard, reload);
  const o = overview.data;

  return (
    <>
      <PageHeader
        title="Dashboard"
        actions={
          <div className="flex flex-col gap-2 sm:items-end">
            <div className="flex flex-wrap items-center gap-2">
              <LocationSwitcher />
              <CheckNowButton tab="dashboard" />
            </div>
            <CheckLine tab="dashboard" className="sm:justify-end" />
          </div>
        }
      />
      {overview.error ? (
        <LoadError what="where you stand">{overview.error}</LoadError>
      ) : (
        <div className="space-y-8">
          <div className="space-y-4">
            <FirstCheck />
            <Figures data={o} />
            {!location.profileLinked && can("manage") && <ConnectGoogle />}
          </div>
          {o && (
            <div className="grid gap-8 lg:grid-cols-[minmax(0,7fr)_minmax(0,4fr)]">
              <section aria-labelledby="next">
                {suggestions.error ? (
                  <LoadError what="suggestions">{suggestions.error}</LoadError>
                ) : (
                  suggestions.data && (
                    <>
                      <NextSteps open={suggestions.data.open} site={o.site} onChange={reload} />
                      <DoneList
                        title="Done this week"
                        done={suggestions.data.done.filter((d) => thisWeek(d.decidedAt))}
                        onChange={reload}
                        empty="Nothing yet. What you or Autopilot do from the Action plan shows here."
                      />
                    </>
                  )
                )}
              </section>
              <Breakdown data={o} />
            </div>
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
};

/**
 * While the Location's first check runs (no kind has finished before), its progress: a row per kind with how many of
 * its results are in, then the suggestions being written. It goes once every kind is in.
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
                  <CircleAlert size={16} className="text-bad" aria-label="Failed" />
                ) : (
                  <Check size={16} className="text-good" aria-label="Done" />
                )}
              </span>
              <span className="flex-1">{kindLines[k.kind]}</span>
              {k.running && k.kind !== "audit" && (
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
          Writing your first suggestions
        </li>
      </ul>
    </Card>
  );
}

// ---------- The five figures ----------

/** A figure, or, with nothing to show yet, what fills it: a link, or Connect. */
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
};

function Figures({ data }: { data: Overview | null }) {
  const { location, can } = useSeo();
  const status = useCheckStatus();
  // A kind that has never finished and is running now: its figure is on its way, not missing.
  const checking = (kind: CheckKind) => {
    const k = status?.kinds.find((x) => x.kind === kind);
    return !!k && !k.lastCheckedAt && (!!k.running || !!status?.finishing);
  };
  const list = (data ? tiles(data, location.id, can("manage")) : placeholders).map((t) =>
    t.kind && checking(t.kind)
      ? {
          ...t,
          figure: <Loader2 size={22} className="animate-spin text-subtle" aria-hidden />,
          tail: "Checking…",
          next: null,
          change: undefined,
        }
      : t,
  );
  return (
    <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
      {list.map((t, i) => {
        // Five in two columns: the last takes the row.
        const box = cn(
          "flex min-w-0 flex-col rounded-xl border border-line bg-surface p-4 shadow-card",
          i === 4 && "col-span-2 lg:col-span-1",
        );
        const head = (
          <>
            <span className="flex items-center gap-2 text-[13px] text-muted group-hover:text-fg">
              {t.icon}
              <span className="truncate">{t.label}</span>
              {!t.next && (
                <ChevronRight size={14} aria-hidden className="-ml-0.5 shrink-0 opacity-0 transition-opacity group-hover:opacity-100" />
              )}
            </span>
            <span className="num mt-3 font-serif text-[28px] leading-none tracking-[-0.015em]">{t.figure}</span>
            <span className="mt-1.5 text-[12.5px] leading-snug text-muted">{t.tail}</span>
          </>
        );
        // Nothing to show: the card holds its next step, so the card itself isn't a link (no link inside a link).
        if (t.next !== undefined)
          return (
            <div key={t.id} className={box}>
              {head}
              <span className="mt-auto pt-3">{t.next}</span>
            </div>
          );
        const body = (
          <>
            {head}
            {t.change && <span className="mt-auto pt-2">{t.change}</span>}
          </>
        );
        const look = cn(box, "group transition-colors hover:bg-hover");
        // The profile's results are on this page, under Behind the numbers: a plain anchor scrolls to them.
        return t.to.startsWith("#") ? (
          <a key={t.id} href={t.to} className={look}>
            {body}
          </a>
        ) : (
          <Link key={t.id} to={t.to} className={look}>
            {body}
          </Link>
        );
      })}
    </div>
  );
}

const none = <span className="text-subtle">–</span>;
const check = (id: CheckId) => <CheckIcon check={id} size={16} look="duotone" />;
const placeholders: Tile[] = ["maps", "keywords", "ai", "profile", "audit"].map((id) => ({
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
  const { maps, keywords, ai, profile, site } = o;
  const actions = profile ? profile.calls + profile.websiteClicks + profile.directionRequests : null;
  const actionsBefore = profile?.before ? profile.before.calls + profile.before.websiteClicks + profile.before.directionRequests : null;
  // With nothing to show and no step this member can take, the card says why and offers nothing.
  const only = (step: ReactNode) => (manage ? step : null);
  return [
    {
      id: "maps",
      kind: "maps",
      icon: check("maps"),
      label: "Google Maps",
      to: at("maps"),
      figure: maps.keywords ? `${pct(maps.top3, maps.spots)}%` : none,
      tail: maps.keywords ? "top 3 in your area" : "No Maps keywords yet",
      change: <Change by={maps.top3Before === null ? null : pct(maps.top3, maps.spots) - pct(maps.top3Before, maps.spots)} unit="pts" />,
      next: maps.keywords ? undefined : <NextLink to={at("maps")}>Add keywords</NextLink>,
    },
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
    },
    {
      id: "profile",
      icon: <GoogleIcon product="business_profile" size={16} />,
      label: "Google Business Profile",
      to: "#from-profile",
      figure: actions === null ? none : actions.toLocaleString("en-US"),
      tail: actions !== null ? "calls, clicks and directions" : o.location.profileLinked ? "Results come in daily" : "Not connected",
      change: <Change by={actions === null || actionsBefore === null ? null : actions - actionsBefore} unit="more" />,
      next: actions !== null ? undefined : o.location.profileLinked ? null : only(<ConnectGoogleButton variant="link" />),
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
    },
  ];
}

// ---------- Connect ----------

/**
 * Connects the Google Business Profile: Google's sign-in first if no Google account is connected yet, then Search
 * settings with the profile open to pick (`?link=profile`).
 */
function ConnectGoogleButton({ variant }: { variant: "button" | "link" }) {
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
  if (variant === "link")
    return (
      <button
        type="button"
        disabled={busy || profiles.loading}
        onClick={() => void connect()}
        className="inline-flex items-center gap-0.5 text-[13px] font-medium text-fg underline-offset-2 hover:underline disabled:opacity-50"
      >
        Connect
        <ChevronRight size={13} aria-hidden />
      </button>
    );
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
      <ConnectGoogleButton variant="button" />
    </div>
  );
}
