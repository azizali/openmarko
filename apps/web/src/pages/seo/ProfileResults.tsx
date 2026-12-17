// The dashboard's Google Business Profile results (Dashboard.tsx, under the figures): its name and the period above
// one card. Across the card's top, a
// column each for calls, website clicks and direction requests (and messages and bookings, for a profile that has ever
// had any): the total for the chosen period, its change against the period before, and a small line over time (a
// point a day for 28 days, a point a week for longer). Under them, how people found the profile (views as a Google
// search line and a Google Maps line, then each on phones and computers) beside the searches that showed it. Under the
// card, the last day held, since Google gives the days two or three days late. A faint dashed line on every chart marks
// a day (or week) changes went out, named when pointed at: the work beside the numbers, without saying one moved the
// other (ADR 0050). The days and changes come with the overview (profile/service.ts `resultsCard`); everything here is
// worked out from them.
import { useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { ArrowDown, ArrowUp } from "lucide-react";
import { Segmented, cn, fmt, shortDate } from "../../components/ui";
import { GoogleIcon } from "../../components/GoogleMarks";
import type { Overview } from "./api";

type Profile = NonNullable<Overview["profile"]>;
/** A day as it's used here: `day` is always YYYY-MM-DD (the API client hands a date-like string over as a Date). */
type Day = Omit<Profile["daily"][number], "day"> & { day: string };
const dayOf = (d: string | Date) => (typeof d === "string" ? d : d.toISOString()).slice(0, 10);

const ranges = [
  { id: "28", label: "28 days", days: 28, bucket: 1, name: "28 days" },
  { id: "91", label: "3 months", days: 91, bucket: 7, name: "3 months" },
  { id: "182", label: "6 months", days: 182, bucket: 7, name: "6 months" },
] as const;
type RangeId = (typeof ranges)[number]["id"];

type Metric = {
  id: string;
  label: string;
  of: (d: Day) => number;
  always?: boolean;
};
/** What people did from the profile. One without `always` shows only for a profile that has ever had any. */
const actions: Metric[] = [
  { id: "calls", label: "Calls", of: (d) => d.calls, always: true },
  {
    id: "clicks",
    label: "Website clicks",
    of: (d) => d.websiteClicks,
    always: true,
  },
  {
    id: "directions",
    label: "Direction requests",
    of: (d) => d.directionRequests,
    always: true,
  },
  { id: "messages", label: "Messages", of: (d) => d.messages },
  { id: "bookings", label: "Bookings", of: (d) => d.bookings },
];
const views = (d: Day) => d.viewsMaps + d.viewsSearch;

const DAY = 86_400_000;
const iso = (ms: number) => new Date(ms).toISOString().slice(0, 10);
const ms = (day: string) => new Date(`${day}T00:00:00Z`).getTime();

type Point = { from: string; to: string; label: string; days: Day[] };

/**
 * The period ending on the last day held, cut into points of `bucket` days counted back from that day, and the days
 * of the equal period before it. A day Google sent nothing for counts as none. The period starts no earlier than the
 * first day held (whole points only), and `before` is null unless the days reach back over all of it.
 */
export function periods(daily: Day[], days: number, bucket: number) {
  const byDay = new Map(daily.map((d) => [d.day, d]));
  const first = ms(daily[0]!.day);
  const last = ms(daily[daily.length - 1]!.day);
  const blank = (day: string): Day => ({
    day,
    calls: 0,
    websiteClicks: 0,
    directionRequests: 0,
    messages: 0,
    bookings: 0,
    viewsMaps: 0,
    viewsSearch: 0,
    viewsMapsMobile: 0,
    viewsSearchMobile: 0,
  });
  const span = (from: number, to: number) => {
    const out: Day[] = [];
    for (let t = from; t <= to; t += DAY) out.push(byDay.get(iso(t)) ?? blank(iso(t)));
    return out;
  };
  const points: Point[] = [];
  for (let end = last; end > last - days * DAY; end -= bucket * DAY) {
    const start = end - (bucket - 1) * DAY;
    if (start < first) break;
    const from = iso(start);
    const to = iso(end);
    points.unshift({
      from,
      to,
      label: bucket === 1 ? shortDate(to) : `${shortDate(from)} – ${shortDate(to)}`,
      days: span(start, end),
    });
  }
  const whole = points.length * bucket === days;
  const beforeStart = last - (2 * days - 1) * DAY;
  return {
    points,
    whole,
    before: whole && beforeStart >= first ? span(beforeStart, last - days * DAY) : null,
  };
}

/** The stat columns' grid, by how many there are: two across on a phone, the odd last one taking the row. */
const columns: Record<number, string> = {
  3: "grid-cols-2 *:last:col-span-2 sm:grid-cols-3 sm:*:last:col-span-1",
  4: "grid-cols-2 lg:grid-cols-4",
  5: "grid-cols-2 *:last:col-span-2 lg:grid-cols-5 lg:*:last:col-span-1",
};

const total = (days: Day[], of: (d: Day) => number) => days.reduce((s, d) => s + of(d), 0);

export function ProfileResults({ profile }: { profile: Profile }) {
  const [rangeId, setRangeId] = useState<RangeId>("28");
  const range = ranges.find((r) => r.id === rangeId)!;
  const daily = useMemo(() => profile.daily.map((d): Day => ({ ...d, day: dayOf(d.day) })), [profile.daily]);
  const { points, whole, before } = useMemo(() => periods(daily, range.days, range.bucket), [daily, range]);
  const current = points.flatMap((p) => p.days);
  const shown = actions.filter((m) => m.always || daily.some((d) => m.of(d) > 0));
  const unit = range.bucket === 1 ? "Day" : "Week";
  const at = points.map((p) => ({ label: p.label, tick: shortDate(p.from) }));
  const over = (of: (d: Day) => number) => points.map((p) => total(p.days, of));
  // What went out in each point's days.
  const changes = useMemo(() => profile.changes.map((c) => ({ day: dayOf(c.day), titles: c.titles })), [profile.changes]);
  const marks = points.map((p) => changes.filter((c) => c.day >= p.from && c.day <= p.to).flatMap((c) => c.titles));
  const marked = marks.some((m) => m.length);
  // Said beside the title, on its line: short, without a full stop.
  const sub = !points.length
    ? "Results come in daily"
    : !whole
      ? `Since ${shortDate(points[0]!.from)}`
      : `Last ${range.name}${before ? ", against the period before" : ""}`;
  const none = <p className="mt-3 text-[12.5px] text-muted">The line starts once there are two {unit === "Day" ? "days" : "weeks"}.</p>;

  return (
    <section aria-labelledby="from-profile">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <h2 id="from-profile" className="flex scroll-mt-6 flex-wrap items-center gap-x-2 gap-y-0.5 text-[14px] font-medium">
          <GoogleIcon product="business_profile" size={16} />
          From your Google profile
          <span className="text-[13px] font-normal text-muted">{sub}</span>
        </h2>
        <Segmented options={ranges.map((r) => ({ id: r.id, label: r.label }))} value={rangeId} onChange={setRangeId} label="Period" />
      </div>
      {/* One card: its cells sit a pixel apart on the line colour, which draws the rules between them however they wrap. */}
      <div className="flex flex-col gap-px overflow-hidden rounded-xl border border-line bg-line shadow-card">
        <div className={cn("grid gap-px", columns[shown.length] ?? columns[3])}>
          {shown.map((m) => (
            <div key={m.id} className="min-w-0 bg-surface p-4">
              <Heading label={m.label} now={total(current, m.of)} before={before && total(before, m.of)} />
              {points.length > 1 ? (
                <TrendChart
                  unit={unit}
                  at={at}
                  marks={marks}
                  lines={[{ name: m.label, color: "var(--accent)", values: over(m.of) }]}
                  height={56}
                />
              ) : (
                none
              )}
            </div>
          ))}
        </div>
        <div className="grid gap-px lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
          <div className="min-w-0 bg-surface p-4">
            <Heading label="How people found you" now={total(current, views)} before={before && total(before, views)} unit="views" />
            {points.length > 1 ? (
              <TrendChart
                unit={unit}
                at={at}
                marks={marks}
                axes
                height={150}
                lines={[
                  { name: "Google search", short: "Search", color: "var(--check-search)", values: over((d) => d.viewsSearch) },
                  { name: "Google Maps", short: "Maps", color: "var(--check-maps)", values: over((d) => d.viewsMaps) },
                ]}
              />
            ) : (
              none
            )}
            <Found days={current} />
          </div>
          <div className="min-w-0 bg-surface p-4">
            <TopSearches searches={profile.topSearches} />
          </div>
        </div>
      </div>
      {daily.length > 0 && (
        <p className="mt-2 text-[12px] text-subtle">
          Up to {shortDate(daily[daily.length - 1]!.day)}. Google gives calls, clicks and views two or three days late.
          {marked && " Dashed lines mark when changes went out."}
        </p>
      )}
    </section>
  );
}

/** A measure's name, the period's total, and its change against the period before. */
function Heading({ label, now, before, unit }: { label: string; now: number; before: number | null; unit?: string }) {
  return (
    <>
      <h3 className="truncate text-[13px] text-muted">{label}</h3>
      <p className="mt-2 flex flex-wrap items-baseline gap-x-2.5 gap-y-1">
        <span className="num font-serif text-[28px] leading-none tracking-[-0.015em]">{fmt(now)}</span>
        {unit && <span className="-ml-1 text-[13px] text-muted">{unit}</span>}
        {before !== null && <Delta now={now} before={before} />}
      </p>
    </>
  );
}

/** Where the period's views were: Google search and Maps, each on phones and computers. */
function Found({ days }: { days: Day[] }) {
  if (!days.length) return null;
  const all = total(days, views);
  const rows = [
    { label: "Search on phones", n: total(days, (d) => d.viewsSearchMobile) },
    { label: "Search on computers", n: total(days, (d) => d.viewsSearch - d.viewsSearchMobile) },
    { label: "Maps on phones", n: total(days, (d) => d.viewsMapsMobile) },
    { label: "Maps on computers", n: total(days, (d) => d.viewsMaps - d.viewsMapsMobile) },
  ];
  return (
    <dl className="mt-4 grid grid-cols-2 gap-x-6 gap-y-3 border-t border-line pt-3.5 sm:grid-cols-4">
      {rows.map((r) => (
        <div key={r.label} className="min-w-0">
          <dt className="truncate text-[12.5px] text-muted">{r.label}</dt>
          <dd className="num mt-0.5 text-[14px]">
            {fmt(r.n)} <span className="text-[12.5px] text-muted">{all ? Math.round((r.n / all) * 100) : 0}%</span>
          </dd>
        </div>
      ))}
    </dl>
  );
}

function Delta({ now, before }: { now: number; before: number }) {
  const by = now - before;
  if (by === 0) return <span className="text-[12.5px] text-muted">Same as before</span>;
  const Icon = by > 0 ? ArrowUp : ArrowDown;
  return (
    <span className={cn("num inline-flex items-center gap-0.5 text-[12.5px] font-medium", by > 0 ? "text-good" : "text-bad")}>
      <Icon size={13} aria-hidden />
      {before > 0 ? `${Math.round((Math.abs(by) / before) * 100)}%` : fmt(Math.abs(by))}
      <span className="sr-only">{by > 0 ? " more than before" : " fewer than before"}</span>
    </span>
  );
}

function TopSearches({ searches }: { searches: Profile["topSearches"] }) {
  return (
    <>
      <h3 className="text-[13px] text-muted">Searches that showed your profile</h3>
      {searches.length ? (
        <>
          <ul className="mt-3 space-y-2.5">
            {searches.map((s) => (
              <li key={s.term} className="flex justify-between gap-3 text-[13px]">
                <span className="min-w-0 truncate">{s.term}</span>
                <span className="num shrink-0">{fmt(s.impressions)}</span>
              </li>
            ))}
          </ul>
          <p className="mt-3 text-[12px] text-subtle">Google gives these by month, so they lag a few weeks.</p>
        </>
      ) : (
        <p className="mt-3 text-[12.5px] text-muted">Google gives these by month. The first arrive a few weeks after connecting.</p>
      )}
    </>
  );
}

// ---------- The line ----------

/** The axis's top: the smallest of 2, 4, 10, 20, 40, 100… that holds the largest value, so its middle is a round number too. */
function axisTop(max: number) {
  for (let p = 1; ; p *= 10) for (const m of [2, 4, 10]) if (m * p >= max) return m * p;
}

const compact = (n: number) => (n >= 1000 ? `${+(n / 1000).toFixed(1)}k` : String(n));

type Line = { name: string; /** Its name at the line's end, when the full one is long. */ short?: string; color: string; values: number[] };

/**
 * One or two measures over time, from zero. Plain, it's a small line over a baseline; with `axes`, three quiet grid
 * lines, a few dates, and each line named at its end. Pointing at it (or the arrow keys, once focused) reads one
 * point. It draws at its box's own width, so its text stays its size.
 */
function TrendChart({
  unit,
  at: where,
  lines,
  marks = [],
  height: H,
  axes = false,
}: {
  unit: string;
  at: { label: string; tick: string }[];
  lines: Line[];
  /** Per point, the changes that went out in it: a point with any gets a dashed line. */
  marks?: string[][];
  height: number;
  axes?: boolean;
}) {
  const box = useRef<HTMLDivElement>(null);
  const [W, setW] = useState(0);
  const [hover, setHover] = useState<number | null>(null);
  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    setW(el.clientWidth);
    const seen = new ResizeObserver(() => setW(el.clientWidth));
    seen.observe(el);
    return () => seen.disconnect();
  }, []);

  const named = axes && lines.length > 1;
  const pl = axes ? 34 : 3,
    pr = named ? 56 : axes ? 10 : 3,
    pt = axes ? 10 : 6,
    pb = axes ? 24 : 3;
  const n = where.length;
  const most = Math.max(...lines.flatMap((l) => l.values));
  const top = axes ? axisTop(most) : Math.max(1, most);
  const x = (i: number) => pl + (i / (n - 1)) * (W - pl - pr);
  const y = (v: number) => H - pb - (v / top) * (H - pt - pb);
  const path = (l: Line) => l.values.map((v, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(" ");
  // A date about every 110px, the first and the last always.
  const dates = Math.max(2, Math.min(n, Math.floor((W - pl - pr) / 110) + 1));
  const ticks = [...new Set(Array.from({ length: dates }, (_, i) => Math.round((i / (dates - 1)) * (n - 1))))];
  // Each line's name at its end, kept a line of text apart where two lines end close.
  const ends = lines.map((l) => ({ name: l.short ?? l.name, y: y(l.values[n - 1] ?? 0) })).sort((a, b) => a.y - b.y);
  for (let i = 1; i < ends.length; i++) ends[i]!.y = Math.max(ends[i]!.y, ends[i - 1]!.y + 14);
  const nearest = (e: PointerEvent<SVGSVGElement>) => {
    const left = e.currentTarget.getBoundingClientRect().left;
    setHover(Math.max(0, Math.min(n - 1, Math.round(((e.clientX - left - pl) / (W - pl - pr)) * (n - 1)))));
  };
  const keys = (e: KeyboardEvent<SVGSVGElement>) => {
    if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
    e.preventDefault();
    setHover(Math.max(0, Math.min(n - 1, (hover ?? n - 1) + (e.key === "ArrowLeft" ? -1 : 1))));
  };
  const on = hover !== null && hover < n ? hover : null;
  const title = lines.map((l) => l.name).join(" and ");
  const highest = on === null ? 0 : Math.min(...lines.map((l) => y(l.values[on]!)));
  const marked = on === null ? 0 : (marks[on]?.length ?? 0);
  const tall = 34 + lines.length * 18 + (marked ? 26 + Math.min(3, marked) * 18 : 0);

  return (
    <div ref={box} className="relative mt-2" style={{ height: H }}>
      {W > 0 && (
        <svg
          width={W}
          height={H}
          role="img"
          aria-label={`${title} over time. Arrow keys read each point.`}
          tabIndex={0}
          className="block touch-pan-y rounded-md outline-none focus-visible:ring-2 focus-visible:ring-ring"
          onPointerMove={nearest}
          onPointerDown={nearest}
          onPointerLeave={() => setHover(null)}
          onBlur={() => setHover(null)}
          onKeyDown={keys}
        >
          {axes ? (
            <>
              {[0, top / 2, top].map((t) => (
                <g key={t}>
                  <line x1={pl} x2={W - pr} y1={y(t)} y2={y(t)} stroke="var(--border)" strokeDasharray={t ? "2 4" : undefined} />
                  <text x={pl - 8} y={y(t) + 4} textAnchor="end" fontSize="11" fill="var(--subtle)" className="num">
                    {compact(t)}
                  </text>
                </g>
              ))}
              {ticks.map((i, k) => (
                <text
                  key={i}
                  x={x(i)}
                  y={H - 6}
                  textAnchor={k === 0 ? "start" : k === ticks.length - 1 ? "end" : "middle"}
                  fontSize="11"
                  fill="var(--subtle)"
                >
                  {where[i]!.tick}
                </text>
              ))}
            </>
          ) : (
            <line x1={pl} x2={W - pr} y1={y(0)} y2={y(0)} stroke="var(--border)" />
          )}
          {marks.map((m, i) =>
            m.length && i < n ? (
              <line
                key={`mark-${i}`}
                x1={x(i)}
                x2={x(i)}
                y1={pt}
                y2={H - pb}
                stroke="var(--text)"
                strokeOpacity={0.22}
                strokeDasharray="2 3"
                pointerEvents="none"
              />
            ) : null,
          )}
          {lines.map((l) => (
            <g key={l.name}>
              {lines.length === 1 && <path d={`${path(l)} L${x(n - 1)},${y(0)} L${x(0)},${y(0)} Z`} fill={l.color} opacity={0.08} />}
              <path d={path(l)} fill="none" stroke={l.color} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
            </g>
          ))}
          {named &&
            ends.map((e) => (
              <text key={e.name} x={x(n - 1) + 8} y={e.y + 4} fontSize="11.5" fill="var(--text)">
                {e.name}
              </text>
            ))}
          {on !== null && (
            <g pointerEvents="none">
              <line x1={x(on)} x2={x(on)} y1={pt} y2={H - pb} stroke="var(--border-strong)" />
              {lines.map((l) => (
                <circle key={l.name} cx={x(on)} cy={y(l.values[on]!)} r={4} fill={l.color} stroke="var(--surface)" strokeWidth={2} />
              ))}
            </g>
          )}
        </svg>
      )}
      {on !== null && (
        <div
          className="pointer-events-none absolute z-10 -translate-x-1/2 rounded-md border border-line bg-surface px-2.5 py-1.5 text-[12px] whitespace-nowrap shadow-sm"
          style={{
            left: Math.max(Math.min(76, W / 2), Math.min(W - Math.min(76, W / 2), x(on))),
            // Above the highest point, or under it when that's near the top.
            top: highest > tall ? highest - tall : highest + 12,
          }}
        >
          <div className="text-muted">{where[on]!.label}</div>
          {lines.map((l) => (
            <div key={l.name} className="num flex items-center gap-1.5">
              {lines.length > 1 && <span className="inline-block h-0.5 w-2.5" style={{ background: l.color }} aria-hidden />}
              <span className="font-medium">{fmt(l.values[on]!)}</span>
              <span className="text-muted">{l.name}</span>
            </div>
          ))}
          {!!marks[on]?.length && (
            <div className="mt-1 max-w-[240px] border-t border-line pt-1">
              <div className="text-muted">
                {marks[on]!.length} {marks[on]!.length === 1 ? "change" : "changes"} went out
              </div>
              {marks[on]!.slice(0, 2).map((t) => (
                <div key={t} className="truncate">
                  {t}
                </div>
              ))}
              {marks[on]!.length > 2 && <div className="text-muted">and {marks[on]!.length - 2} more</div>}
            </div>
          )}
        </div>
      )}
      <table className="sr-only">
        <caption>{title} over time</caption>
        <thead>
          <tr>
            <th scope="col">{unit}</th>
            {lines.map((l) => (
              <th key={l.name} scope="col">
                {l.name}
              </th>
            ))}
            {marks.length > 0 && <th scope="col">Changes that went out</th>}
          </tr>
        </thead>
        <tbody>
          {where.map((p, i) => (
            <tr key={p.label}>
              <th scope="row">{p.label}</th>
              {lines.map((l) => (
                <td key={l.name}>{l.values[i]}</td>
              ))}
              {marks.length > 0 && <td>{marks[i]?.join("; ")}</td>}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
