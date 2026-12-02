// What the Google Business Profile says people did: calls, directions, clicks, messages and bookings over the last
// 28 days, how they found the profile, and the searches that showed it. Shown once the profile is connected.
import { cn } from "../components/ui";
import { Card } from "./ui";
import { profileStats as p } from "./data";

const fmt = (n: number) => n.toLocaleString("en-US");

function Delta({ now, before }: { now: number; before: number }) {
  const by = Math.round(((now - before) / before) * 100);
  if (by === 0) return <span className="text-[12px] text-muted">Same as before</span>;
  return (
    <span className={cn("num text-[12px]", by > 0 ? "text-good" : "text-bad")}>
      {by > 0 ? "+" : "−"}
      {Math.abs(by)}%
    </span>
  );
}

/** Twelve weekly bars, the latest in ink. */
function Bars({ weeks, label }: { weeks: number[]; label: string }) {
  const max = Math.max(...weeks);
  return (
    <div className="flex h-7 max-w-40 items-end gap-[3px]" role="img" aria-label={`${label}, last 12 weeks`}>
      {weeks.map((v, i) => (
        <span
          key={i}
          className={cn("flex-1 rounded-[2px]", i === weeks.length - 1 ? "bg-ink" : "bg-line-strong")}
          style={{ height: `${Math.max((v / max) * 100, 8)}%` }}
        />
      ))}
    </div>
  );
}

export function ProfileResults() {
  const { maps, search } = p.views;
  const parts = [
    { label: "Maps on phones", n: maps.mobile },
    { label: "Maps on computers", n: maps.desktop },
    { label: "Search on phones", n: search.mobile },
    { label: "Search on computers", n: search.desktop },
  ];
  const total = parts.reduce((s, x) => s + x.n, 0);
  const shade = ["bg-ink", "bg-ink/60", "bg-line-strong", "bg-line"];

  return (
    <Card className="overflow-hidden">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 px-4 pt-4">
        <h2 className="font-medium">From your Google profile</h2>
        <p className="text-[12.5px] text-muted">Last 28 days, to {p.through} · against the 28 before</p>
      </div>

      <dl className="mt-3 grid grid-cols-2 gap-px border-y border-line bg-line lg:grid-cols-5">
        {p.actions.map((a) => (
          <div key={a.id} className="flex flex-col bg-surface p-4 last:col-span-2 lg:last:col-span-1">
            <dt className="text-[12.5px] text-muted">{a.label}</dt>
            <dd className="num mt-1.5 text-[24px] font-medium leading-none">{fmt(a.now)}</dd>
            <dd className="mt-1">
              <Delta now={a.now} before={a.before} />
            </dd>
            <dd className="mt-3">
              <Bars weeks={a.weeks} label={a.label} />
            </dd>
          </div>
        ))}
      </dl>

      <div className="grid gap-6 p-4 md:grid-cols-2">
        <div>
          <p className="flex items-baseline justify-between gap-3 text-[13.5px]">
            <span className="font-medium">How people found you</span>
            <span className="text-muted">
              <span className="num text-fg">{fmt(p.views.now)}</span> views <Delta now={p.views.now} before={p.views.before} />
            </span>
          </p>
          <div className="mt-3 flex h-2.5 overflow-hidden rounded-full">
            {parts.map((x, i) => (
              <span key={x.label} className={shade[i]} style={{ width: `${(x.n / total) * 100}%` }} />
            ))}
          </div>
          <ul className="mt-3 space-y-1.5">
            {parts.map((x, i) => (
              <li key={x.label} className="flex items-center gap-2 text-[13px]">
                <span className={cn("size-2 shrink-0 rounded-full", shade[i])} aria-hidden />
                <span className="flex-1 text-muted">{x.label}</span>
                <span className="num">{fmt(x.n)}</span>
                <span className="num w-9 text-right text-muted">{Math.round((x.n / total) * 100)}%</span>
              </li>
            ))}
          </ul>
        </div>
        <div>
          <p className="text-[13.5px] font-medium">Searches that showed your profile</p>
          <ul className="mt-3 space-y-1.5">
            {p.searches.map((s) => (
              <li key={s.term} className="flex justify-between gap-3 text-[13px]">
                <span className="min-w-0 truncate text-muted">{s.term}</span>
                <span className="num shrink-0">{fmt(s.views)}</span>
              </li>
            ))}
          </ul>
          <p className="mt-2 text-[12px] text-subtle">Google gives these by month, so they lag a few weeks.</p>
        </div>
      </div>
    </Card>
  );
}
