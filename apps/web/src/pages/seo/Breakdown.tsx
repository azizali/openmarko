// Under the dashboard's figures (Dashboard.tsx): What to do next, the Action plan's first few actions with the site's
// health in their line (actions.tsx; the rest, with filters and what was done, are on the Action plan), and Behind the
// numbers, a section per check (its first keywords, each assistant, who leads each channel) with the Google Business
// Profile's results under them.
import type { ReactNode } from "react";
import { Link } from "react-router";
import { ChevronRight } from "lucide-react";
import { Card, cn, fmt } from "../../components/ui";
import { GoogleIcon } from "../../components/GoogleMarks";
import { type Overview as OverviewData, type Suggestion } from "./api";
import { CheckIcon, EngineName, GridThumb } from "./parts";
import { ActionList } from "./actions";
import { useSeo, useSeoHref } from "./Seo";

const checkNames = {
  maps: "Google Maps",
  keywords: "Google search",
  ai: "AI answers",
  competitors: "Competitors",
} as const;
const channelNames: Record<string, string> = {
  maps: "Google Maps",
  google: "Google search",
  ai: "AI answers",
};

/** A share of the area, as a whole percentage: what "top 3 across 40% of your area" reads. */
const pct = (part: number, whole: number) => (whole ? Math.round((part / whole) * 100) : 0);

// ---------- By keyword, assistant and channel ----------

type Row = { key: string; label: ReactNode; value: ReactNode };

/** What's behind each figure: the first few keywords, each assistant, each channel's leader, then the Google Business Profile. */
export function Breakdown({ data }: { data: OverviewData }) {
  const { location } = useSeo();
  const { maps, keywords, ai, competitors } = data;
  // Each section says what its rows are and what its numbers count, so a row reads without the page around it.
  const groups: { id: keyof typeof checkNames; title: string; columns: [string, string]; rows: Row[]; more: string }[] = [
    {
      id: "maps",
      title: "Google Maps keywords",
      columns: ["Keyword", "Area in the top 3"],
      rows: maps.rows.map((r) => ({
        key: r.id,
        label: r.term,
        value: (
          <span className="flex items-center gap-2.5">
            {pct(r.top3, r.spots)}%
            <GridThumb size={r.size} ranks={r.grid} gap={5} />
          </span>
        ),
      })),
      more: `All ${maps.keywords}`,
    },
    {
      id: "keywords",
      title: "Google search keywords",
      columns: ["Keyword", "Your position"],
      rows: keywords.rows.map((r) => ({
        key: r.id,
        label: r.term,
        value: r.position === null ? <span className="text-muted">Not found</span> : r.position,
      })),
      more: `All ${keywords.total}`,
    },
    {
      id: "ai",
      title: "AI answers",
      columns: ["Assistant", "Answers naming you"],
      rows: ai.byEngine.map((e) => ({
        key: e.engine,
        label: <EngineName engine={e.engine} size={14} className="text-fg" />,
        value: `${e.named} of ${e.total}`,
      })),
      more: `All ${ai.questions} questions`,
    },
    {
      id: "competitors",
      title: "Competitors",
      columns: ["Where, and how many", "Who leads"],
      rows: competitors.channels.map((c) => ({
        key: c.channel,
        label: (
          <>
            {channelNames[c.channel] ?? c.channel} <span className="num text-subtle">{c.count}</span>
          </>
        ),
        value: c.leader ?? <span className="text-muted">No one ahead</span>,
      })),
      more: "Everyone",
    },
  ];
  const usage = [usageText(data.usage.keywords, "keyword", "keywords"), usageText(data.usage.questions, "question", "questions")].join(
    " · ",
  );

  return (
    <aside aria-labelledby="breakdown" className="min-w-0">
      <h2 id="breakdown" className="mb-3 text-[15px] font-medium">
        Behind the numbers
      </h2>
      <div className="divide-y divide-line rounded-xl border border-line bg-surface shadow-card">
        {groups
          .filter((g) => g.rows.length > 0)
          .map((g) => (
            <section key={g.id} aria-labelledby={`by-${g.id}`} className="px-4 py-3.5">
              <div className="flex items-center justify-between gap-3">
                <h3 id={`by-${g.id}`} className="flex items-center gap-2 text-[13.5px] font-medium">
                  <CheckIcon check={g.id} size={17} look="duotone" />
                  {g.title}
                </h3>
                <Link
                  to={`/seo/${g.id}?location=${location.id}`}
                  className="inline-flex min-h-7 items-center gap-0.5 text-[12.5px] text-muted hover:text-fg"
                >
                  {g.more}
                  <ChevronRight size={13} aria-hidden />
                </Link>
              </div>
              <p className="mt-2.5 flex justify-between gap-3 text-[11.5px] text-subtle" aria-hidden>
                <span>{g.columns[0]}</span>
                <span>{g.columns[1]}</span>
              </p>
              <ul className="mt-1 space-y-2" aria-label={`${g.title}: ${g.columns[0]}, ${g.columns[1]}`}>
                {g.rows.map((r) => (
                  <li key={r.key} className="flex min-h-6 items-center justify-between gap-3 text-[13px]">
                    <span className="min-w-0 truncate">{r.label}</span>
                    <span className="num shrink-0 text-right">{r.value}</span>
                  </li>
                ))}
              </ul>
            </section>
          ))}
      </div>
      {data.profile && <ResultsCard profile={data.profile} />}
      <p className="mt-4 text-[12.5px] text-muted">Tracking {usage}</p>
    </aside>
  );
}

function usageText(u: { used: number; limit: number | null }, one: string, many: string) {
  return u.limit === null ? `${u.used} ${u.used === 1 ? one : many}` : `${u.used} of ${u.limit} ${many}`;
}

function ResultsCard({ profile }: { profile: NonNullable<OverviewData["profile"]> }) {
  const stats: { label: string; now: number; before: number | null }[] = [
    {
      label: "Calls",
      now: profile.calls,
      before: profile.before?.calls ?? null,
    },
    {
      label: "Website clicks",
      now: profile.websiteClicks,
      before: profile.before?.websiteClicks ?? null,
    },
    {
      label: "Directions",
      now: profile.directionRequests,
      before: profile.before?.directionRequests ?? null,
    },
    {
      label: "Views",
      now: profile.views,
      before: profile.before?.views ?? null,
    },
  ];
  return (
    <Card className="mt-4 scroll-mt-6" pad={false}>
      <div id="from-profile" className="px-4 pt-3.5">
        <h3 className="flex items-center gap-2 text-[14px] font-medium">
          <GoogleIcon product="business_profile" size={15} />
          From your Google Business Profile
        </h3>
        <p className="mt-0.5 text-[12.5px] text-muted">The last 28 days{profile.before ? ", against the 28 before" : ""}.</p>
      </div>
      <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-3 px-4 pb-3.5">
        {stats.map((s) => (
          <div key={s.label}>
            <dt className="text-[12.5px] text-muted">{s.label}</dt>
            <dd className="num mt-0.5 font-serif text-[22px] leading-tight tracking-[-0.015em]">{fmt(s.now)}</dd>
            {s.before !== null && (
              <dd className="mt-0.5">
                <Delta now={s.now} before={s.before} />
              </dd>
            )}
          </div>
        ))}
      </dl>
      {profile.topSearches.length > 0 && (
        <div className="border-t border-line px-4 py-3">
          <p className="text-[12.5px] font-medium">Searches that showed your profile</p>
          <ul className="mt-1.5 space-y-1">
            {profile.topSearches.map((s) => (
              <li key={s.term} className="flex justify-between gap-3 text-[13px]">
                <span className="min-w-0 truncate text-muted">{s.term}</span>
                <span className="num shrink-0">{fmt(s.impressions)}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </Card>
  );
}

function Delta({ now, before }: { now: number; before: number }) {
  const by = now - before;
  if (by === 0) return <span className="text-[12px] text-muted">Same as before</span>;
  return (
    <span className={cn("num text-[12px] font-medium", by > 0 ? "text-good" : "text-bad")}>
      {by > 0 ? "+" : "−"}
      {fmt(Math.abs(by))}
    </span>
  );
}
// ---------- What to do next ----------

/** How many actions the dashboard shows: the rest are on the Action plan. */
const FIRST = 3;

/** The first few actions, best first, with the way to the Action plan and the site's health in a line. */
export function NextSteps({ open, site, onChange }: { open: Suggestion[]; site: OverviewData["site"]; onChange: () => Promise<void> }) {
  const href = useSeoHref();
  return (
    <>
      <div className="mb-3 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 id="next" className="text-[15px] font-medium">
            What to do next
          </h2>
          <p className="text-[12.5px] text-muted">
            {open.length} {open.length === 1 ? "action" : "actions"}, each with its reason
            {site && (
              <>
                {" · "}
                <Link to={href("/seo/site-audit")} className="text-fg underline-offset-2 hover:underline">
                  Site health {site.health}
                </Link>
                {site.errors > 0 && ` with ${site.errors} ${site.errors === 1 ? "error" : "errors"}`}
              </>
            )}
          </p>
        </div>
        {open.length > FIRST && (
          <Link to={href("/seo/plan")} className="inline-flex items-center gap-0.5 text-[13px] text-muted hover:text-fg">
            All {open.length} actions
            <ChevronRight size={14} aria-hidden />
          </Link>
        )}
      </div>
      <ActionList
        open={open.slice(0, FIRST)}
        onChange={onChange}
        empty={
          <>
            <p className="text-[14px] font-medium">Nothing left to do</p>
            <p className="mt-1 text-[13px] text-muted">More after the next check.</p>
          </>
        }
      />
    </>
  );
}
