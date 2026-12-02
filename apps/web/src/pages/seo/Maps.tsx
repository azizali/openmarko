// Google Maps ranking (/seo/maps): a scorecard with the dashboard's figure (the share of the area that sees you in the top 3),
// its last 13 weeks and every spot by rank band, then one table
// of every Maps keyword with that share (its grid beside it, and the change in 30 days), your rank at the business
// itself, average rank and who leads the area, sortable by column, and a totals row for all of them together. Deeper pages, read from the rest of the path: a keyword
// (/seo/maps/<keywordId>, MapsKeyword.tsx) and a business (/seo/maps/places/<placeId>, Place.tsx).
import { useMemo, useState, type ReactNode } from "react";
import { Link, useNavigate, useParams } from "react-router";
import { ArrowDown, ArrowUp, ChevronRight, ChevronsUpDown, Loader2 } from "lucide-react";
import { Badge, Card, NewButton, cn, fmt } from "../../components/ui";
import { LoadError } from "../../components/Feedback";
import { InfoTip } from "../../components/InfoTip";
import { useLoad } from "../../lib/useLoad";
import { locationApi, seoApi, type MapsSummary } from "./api";
import { AddKeywords } from "./AddDrawers";
import { Bands, Change, GridLegend, GridThumb, Scorecard, rankTone, stack } from "./parts";
import { kindsOf, useAfterCheck, useReloadWhilePending } from "./checks";
import { SeoHeader, useSeo, useSeoHref } from "./Seo";
import { miles } from "./distance";
import MapsKeyword, { MapsSource } from "./MapsKeyword";
import Place from "./Place";

export default function Maps() {
  const rest = useParams()["*"] ?? "";
  const [first, second] = rest.split("/");
  if (first === "places" && second) return <Place key={second} placeId={second} />;
  if (first) return <MapsKeyword key={first} keywordId={first} />;
  return <MapsList />;
}

const th = stack.pad;

type Row = MapsSummary["keywords"][number];
type Ready = Extract<Row, { pending: false }>;
type SortKey = "term" | "top3" | "door" | "avg";
type Sort = { key: SortKey; dir: "ascending" | "descending" };

/** Each column's first click puts the best first: most of the area, or the smallest position. */
const bestFirst: Record<SortKey, Sort["dir"]> = {
  term: "ascending",
  top3: "descending",
  door: "ascending",
  avg: "ascending",
};
const valueOf = (k: Ready, key: Exclude<SortKey, "term">) =>
  key === "top3" ? share(k.top3, k.size * k.size) : key === "door" ? (k.door ?? Infinity) : k.avg;

/** Ready keywords in the chosen order (as added, until a column is picked), then those still on their first scan. */
function sorted(rows: Row[], sort: Sort | null): Row[] {
  const ready = rows.filter((k): k is Ready => !k.pending);
  const pending = rows.filter((k) => k.pending);
  if (!sort) return [...ready, ...pending];
  const sign = sort.dir === "ascending" ? 1 : -1;
  const by = (a: Ready, b: Ready) =>
    sort.key === "term" ? a.term.localeCompare(b.term) : valueOf(a, sort.key) - valueOf(b, sort.key) || a.term.localeCompare(b.term);
  return [...ready.toSorted((a, b) => sign * by(a, b)), ...pending];
}

function MapsList() {
  const { orgId, location, can } = useSeo();
  const summary = useLoad(() => locationApi(orgId, location.id).results.maps.get(), [orgId, location.id]);
  const limits = useLoad(() => seoApi(orgId).limits.get(), [orgId]);
  const [adding, setAdding] = useState(false);
  const [sort, setSort] = useState<Sort | null>(null);
  const href = useSeoHref();
  const navigate = useNavigate();
  useReloadWhilePending(!!summary.data?.keywords.some((k) => k.pending), summary.reload);
  useAfterCheck(kindsOf.maps, summary.reload);
  const data = summary.data;
  const rows = useMemo(() => sorted(data?.keywords ?? [], sort), [data, sort]);
  const onSort = (key: SortKey) =>
    setSort((s) => (s?.key === key ? { key, dir: s.dir === "ascending" ? "descending" : "ascending" } : { key, dir: bestFirst[key] }));
  const sortable = { sort, onSort };
  const about = explain(location.gridSize * location.gridSize, miles(location.gridRadiusM));

  return (
    <>
      <SeoHeader
        tab="maps"
        sub={`Your rank from ${location.gridSize * location.gridSize} spots within ${miles(location.gridRadiusM)}, as a customer searching there sees it.`}
        suggestions="maps"
        actions={can("track") && <NewButton onClick={() => setAdding(true)}>Add keywords</NewButton>}
      />
      {summary.error ? (
        <LoadError what="your map rankings">{summary.error}</LoadError>
      ) : (
        data && (
          <>
            <MapsScorecard data={data} />
            <Card pad={false} className="overflow-x-auto">
              <table role="table" className={stack.table}>
                <thead role="rowgroup" className={stack.head}>
                  <tr className="border-b border-line text-left text-[12.5px] text-muted">
                    <SortTh k="term" {...sortable} className="pl-4" info={about.term}>
                      Keyword
                    </SortTh>
                    <SortTh k="top3" {...sortable} info={about.top3}>
                      Top 3 in your area
                    </SortTh>
                    <SortTh k="door" {...sortable} info={about.door}>
                      At your business
                    </SortTh>
                    <SortTh k="avg" {...sortable} className="text-right" info={about.avg}>
                      Avg rank
                    </SortTh>
                    <th className={th}>
                      <span className="inline-flex items-center gap-1">
                        Leads your area
                        <InfoTip label="Leads your area">{about.leader}</InfoTip>
                      </span>
                    </th>
                    <th className="w-8" />
                  </tr>
                </thead>
                <tbody role="rowgroup" className={stack.body}>
                  {rows.length === 0 && (
                    <tr>
                      <td colSpan={6} className="px-4 py-6 text-center text-muted">
                        No keywords yet.
                      </td>
                    </tr>
                  )}
                  {rows.map((k) => {
                    const to = href(`/seo/maps/${k.id}`);
                    if (k.pending)
                      return (
                        <tr key={k.id} role="row" className={cn("border-b border-line last:border-0", stack.row)}>
                          <td role="cell" className={cn(th, "pl-4 font-medium", stack.first)}>
                            {k.term}
                          </td>
                          <td role="cell" colSpan={5} className={cn(th, "text-[12.5px] text-muted", stack.first)}>
                            <span className="inline-flex items-center gap-1.5">
                              <Loader2 size={13} className="animate-spin motion-reduce:animate-none" aria-hidden />
                              First scan running…
                            </span>
                          </td>
                        </tr>
                      );
                    const spots = k.size * k.size;
                    return (
                      <tr
                        key={k.id}
                        role="row"
                        className={cn("cursor-pointer border-b border-line last:border-0 hover:bg-hover", stack.row)}
                        onClick={() => navigate(to)}
                      >
                        <td role="cell" className={cn(th, "pl-4 font-medium", stack.first)}>
                          <Link to={to} onClick={(e) => e.stopPropagation()} className="underline-offset-2 hover:underline">
                            {k.term}
                          </Link>
                        </td>
                        {/* One number for the area (the overview's "31% of your area"), its grid beside it; the count of spots is in the title. */}
                        <td role="cell" data-label="Top 3 in your area" className={cn(th, stack.cell)}>
                          <span className="inline-flex items-center gap-3" title={`Top 3 at ${k.top3} of ${spots} spots`}>
                            <GridThumb size={k.size} ranks={k.grid} />
                            <span className="num">
                              {share(k.top3, spots)}%
                              {k.top3Before !== null && <Diff by={share(k.top3, spots) - share(k.top3Before, spots)} />}
                            </span>
                          </span>
                        </td>
                        {/* The middle spot: what someone searching from the business itself sees. */}
                        <td role="cell" data-label="At your business" className={cn(th, stack.cell)}>
                          {k.door === null ? (
                            <span className="text-[12.5px] text-muted">Not in top 20</span>
                          ) : (
                            <Badge tone={rankTone(k.door)}>#{k.door}</Badge>
                          )}
                        </td>
                        <td role="cell" data-label="Avg rank" className={cn(th, "num text-right", stack.cell, toneText[rankTone(k.avg)])}>
                          {k.avg.toFixed(1)}
                        </td>
                        <td role="cell" data-label="Leads your area" className={cn(th, "max-w-56", stack.cell, "max-sm:max-w-none")}>
                          {k.leader ? (
                            <span className="flex min-w-0 items-baseline gap-1.5">
                              <Link
                                to={href(`/seo/maps/places/${k.leader.placeId}`)}
                                onClick={(e) => e.stopPropagation()}
                                className="truncate underline-offset-2 hover:underline"
                              >
                                {k.leader.name}
                              </Link>
                              <span className="num shrink-0 text-[12px] text-muted" title={`Top 3 at ${k.leader.top3} of ${spots} spots`}>
                                {share(k.leader.top3, spots)}%
                              </span>
                            </span>
                          ) : (
                            <span className="text-good">You</span>
                          )}
                        </td>
                        <td role="cell" className={cn("pr-3", stack.hide)}>
                          <ChevronRight size={15} className="text-subtle" aria-hidden />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
                <Totals data={data} />
              </table>
            </Card>
            <div className="mt-3">
              <GridLegend />
            </div>
          </>
        )
      )}
      <MapsSource />
      <AddKeywords
        on="maps"
        open={adding}
        onClose={() => setAdding(false)}
        tracked={(data?.keywords ?? []).map((k) => k.term)}
        limit={limits.data?.keywords ?? null}
        onAdded={() => void summary.reload()}
      />
    </>
  );
}

const toneText = {
  good: "text-good",
  warn: "text-warn",
  bad: "text-bad",
  neutral: "",
} as const;

/**
 * The dashboard's Google Maps figure (the share of the area in the top 3, and its change), its last 13 weeks, and every
 * spot of every keyword by rank band, in the grid's colours. Nothing until a keyword's first scan is in.
 */
function MapsScorecard({ data }: { data: MapsSummary }) {
  const { totals, keywords, history } = data;
  if (!totals.spots) return null;
  const ranks = keywords.flatMap((k) => (k.pending ? [] : k.grid));
  const count = (test: (r: number) => boolean) => ranks.filter((r) => r !== null && test(r)).length;
  const now = share(totals.top3, totals.spots);
  return (
    <Scorecard
      check="maps"
      label="Google Maps"
      figure={`${now}%`}
      tail="top 3 in your area"
      change={<Change by={totals.top3Before === null ? null : now - share(totals.top3Before, totals.spots)} unit="pts" />}
      trend={{
        ...history,
        label: "Share of your area in the top 3",
        max: 100,
        format: (v) => `${v}%`,
      }}
    >
      <Bands
        title={`All ${fmt(ranks.length)} spots, every keyword`}
        label="Spots by your rank"
        parts={[
          { name: "Top 3", value: count((r) => r <= 3) },
          { name: "4–10", value: count((r) => r > 3 && r <= 10) },
          { name: "11–20", value: count((r) => r > 10) },
          {
            name: "Not in top 20",
            value: ranks.filter((r) => r === null).length,
          },
        ]}
      />
    </Scorecard>
  );
}

/** A column header that sorts the table; `aria-sort` says the order to a screen reader. */
function SortTh({
  k,
  sort,
  onSort,
  className,
  info,
  children,
}: {
  k: SortKey;
  sort: Sort | null;
  onSort: (k: SortKey) => void;
  className?: string;
  /** What the column means, behind an (i) beside its name. */
  info: ReactNode;
  children: ReactNode;
}) {
  const on = sort?.key === k;
  const Icon = !on ? ChevronsUpDown : sort.dir === "ascending" ? ArrowUp : ArrowDown;
  return (
    <th className={cn(th, className)} aria-sort={on ? sort.dir : "none"}>
      <span className="inline-flex items-center gap-1">
        <button
          type="button"
          onClick={() => onSort(k)}
          className={cn("group inline-flex items-center gap-1 hover:text-fg", on && "text-fg")}
        >
          {children}
          <Icon size={12} aria-hidden className={cn(!on && "opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100")} />
        </button>
        <InfoTip label={typeof children === "string" ? children : k}>{info}</InfoTip>
      </span>
    </th>
  );
}

/** What each column means, in the words of the page: the grid's spots and radius make "your area" concrete. */
function explain(spots: number, radius: string) {
  return {
    term: <>What people search for on Google Maps. Open one to see its map, spot by spot, and who beats you where.</>,
    top3: (
      <>
        We search each keyword from {spots} spots on a grid within {radius} of your business, as a customer standing there would. The % is
        the share of those spots where you show in Google's top 3, the businesses Maps lists first. The grid shows each spot: green top 3,
        amber 4–10, red 11–20, grey not in the top 20. The +/− is the change in percentage points over 30 days.
      </>
    ),
    door: <>Your position when someone searches from your own address, the middle of the grid. Usually your best spot.</>,
    avg: (
      <>Your average position across all {spots} spots. Lower is better: 1 is first. A spot where you're not in the top 20 counts as 21.</>
    ),
    leader: (
      <>
        The business in the top 3 at the most spots, and the share of your area where it is. Open it to see its profile. "You" means no one
        beats you there.
      </>
    ),
  };
}

/** A share of the area in the top 3, as a whole percentage. */
const share = (top3: number, spots: number) => (spots ? Math.round((top3 / spots) * 100) : 0);

/** Points of the area gained (+) or lost since a month ago, beside the share; nothing when unchanged. */
function Diff({ by }: { by: number }) {
  if (by === 0) return null;
  return (
    <span className={cn("num ml-1.5 text-[12px] font-normal", by > 0 ? "text-good" : "text-bad")}>
      {by > 0 ? `+${by}` : `−${Math.abs(by)}`}
      <span className="sr-only"> points in 30 days</span>
    </span>
  );
}

/** All keywords together, as the table's last row. */
function Totals({ data }: { data: MapsSummary }) {
  const { totals, keywords } = data;
  const done = keywords.filter((k): k is Ready => !k.pending);
  const ready = done.length;
  if (!ready) return null;
  const topAtDoor = done.filter((k) => k.door !== null && k.door <= 3).length;

  return (
    <tfoot role="rowgroup" className={stack.body}>
      <tr role="row" className={cn(stack.total, stack.row)}>
        <td role="cell" className={cn(th, "pl-4", stack.first)}>
          All {ready} keywords
        </td>
        <td role="cell" data-label="Top 3 in your area" className={cn(th, "num", stack.cell)}>
          <span>
            {share(totals.top3, totals.spots)}%
            {totals.top3Before !== null && <Diff by={share(totals.top3, totals.spots) - share(totals.top3Before, totals.spots)} />}
          </span>
        </td>
        <td role="cell" data-label="At your business" className={cn(th, stack.cell)}>
          <span className="font-normal">
            Top 3 for {topAtDoor} of {ready}
          </span>
        </td>
        <td role="cell" data-label="Avg rank" className={cn(th, "num text-right", stack.cell)}>
          <span>
            {totals.avg === null ? "—" : totals.avg.toFixed(1)}
            {totals.avgBefore !== null && (
              <span className="block text-[12px] font-normal text-muted">was {totals.avgBefore.toFixed(1)}</span>
            )}
          </span>
        </td>
        <td role="cell" data-label="Leads your area" className={cn(th, stack.cell)}>
          <span className="font-normal">
            You lead {totals.leading} of {ready}
          </span>
        </td>
        <td role="cell" className={stack.hide} />
      </tr>
    </tfoot>
  );
}
