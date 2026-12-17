import { useState } from "react";
import { Link } from "react-router";
import { ChevronRight } from "lucide-react";
import { Segmented, Toggle } from "../components/ui";
import {
  marks,
  metrics,
  standing,
  weeks,
  whatIs,
  workDone,
  type MetricId,
} from "./data";
import { useWaiting } from "./Shell";
import { set, useStore } from "./store";
import { Card, CardTitle, MarkList, MetricTabs, Page, WorkChart } from "./ui";

type Span = "4" | "12" | "24";
const to: Record<string, string> = {
  maps: "/tracking/maps",
  search: "/tracking/search",
  ai: "/tracking/ai",
};

// The one overview: what Google sent, with the weeks work went out; what waits for a yes; where the business stands.
export default function Dashboard() {
  const { monthlyEmail } = useStore();
  const waiting = useWaiting();
  const [span, setSpan] = useState<Span>("12");
  const [metric, setMetric] = useState<MetricId>("calls");
  const n = Number(span);
  const from = weeks.length - n;
  const m = metrics.find((x) => x.id === metric)!;
  const shownMarks = marks
    .filter((k) => k.week >= from)
    .map((k) => ({ ...k, week: k.week - from }));

  return (
    <Page
      wide
      title="Dashboard"
      aside={
        <Segmented
          label="Period"
          value={span}
          onChange={setSpan}
          options={[
            { id: "4", label: "4 weeks" },
            { id: "12", label: "12 weeks" },
            { id: "24", label: "24 weeks" },
          ]}
        />
      }
    >
      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <MetricTabs value={metric} onChange={setMetric} weeks={n} />
          <div className="grid gap-6 p-5 pt-8 xl:grid-cols-[1fr_210px]">
            <WorkChart
              data={m.data.slice(from)}
              labels={weeks.slice(from)}
              marks={shownMarks}
              noun={m.noun}
              height={220}
            />
            {shownMarks.length ? (
              <MarkList marks={shownMarks} />
            ) : (
              <p className="text-[13px] text-muted">
                Nothing went out in these weeks.
              </p>
            )}
          </div>
        </Card>

        <Card className="flex flex-col">
          <CardTitle
            right={
              waiting.length > 0 && (
                <span className="num grid h-5 min-w-5 place-items-center rounded-full bg-accent-soft px-1.5 text-[12px] font-medium text-accent">
                  {waiting.length}
                </span>
              )
            }
          >
            To approve
          </CardTitle>
          {waiting.length === 0 ? (
            <p className="p-5 text-muted">Nothing is waiting for you.</p>
          ) : (
            <ul className="divide-y divide-line">
              {waiting.slice(0, 6).map((a) => (
                <li key={a.id}>
                  <Link
                    to={`/approve/${a.id}`}
                    className="group flex items-center gap-3 px-5 py-3 transition-colors duration-150 hover:bg-hover"
                  >
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-medium">
                        {a.title}
                      </span>
                      <span className="block truncate text-[12.5px] text-muted">
                        {whatIs(a).kind}
                      </span>
                    </span>
                    <ChevronRight
                      size={16}
                      className="shrink-0 text-subtle group-hover:text-fg"
                      aria-hidden
                    />
                  </Link>
                </li>
              ))}
            </ul>
          )}
          <Link
            to="/activity/todo"
            className="mt-auto border-t border-line px-5 py-3 text-[13px] text-muted hover:text-fg"
          >
            Open the list
          </Link>
        </Card>

        {standing.map((st) => (
          <Link
            key={st.id}
            to={to[st.id]}
            className="group rounded-xl border border-line bg-surface p-5 shadow-card hover:border-line-strong"
          >
            <h2 className="flex items-center justify-between text-[14px] font-medium">
              {st.label}
              <ChevronRight
                size={15}
                className="text-subtle group-hover:text-fg"
                aria-hidden
              />
            </h2>
            <p className="num mt-3 font-serif text-[30px] leading-none tracking-[-0.015em]">
              {st.value}
            </p>
            <p className="mt-1.5 text-[13px] text-muted">{st.of}</p>
            <div
              className="mt-5 flex h-12 items-end gap-1"
              role="img"
              aria-label={`${st.label} over the last 12 weeks: ${st.was}, ${st.value} now`}
            >
              {st.bars.map((b, i) => (
                <span
                  key={i}
                  className="flex-1 rounded-sm"
                  style={{
                    height: `${Math.max((b / st.max) * 100, 6)}%`,
                    background: st.color,
                    opacity: i === st.bars.length - 1 ? 1 : 0.35,
                  }}
                />
              ))}
            </div>
          </Link>
        ))}

        <Card className="lg:col-span-2">
          <CardTitle
            right={
              <Link
                to="/activity/done"
                className="text-[13px] text-muted hover:text-fg"
              >
                See what was done
              </Link>
            }
          >
            Done for you so far
          </CardTitle>
          <dl className="grid grid-cols-3 divide-x divide-line sm:grid-cols-6">
            {workDone.map((w, i) => (
              <div
                key={w.what}
                className={
                  i >= 3
                    ? "border-t border-line px-4 py-4 sm:border-t-0"
                    : "px-4 py-4"
                }
              >
                <dd className="num font-serif text-[24px] leading-none">
                  {w.n}
                </dd>
                <dt className="mt-1 text-[12.5px] text-muted">{w.what}</dt>
              </div>
            ))}
          </dl>
        </Card>

        <Card className="flex items-center justify-between gap-4 p-5">
          <div>
            <h2 className="text-[14px] font-medium">Monthly report by email</h2>
            <p className="mt-0.5 text-[13px] text-muted" role="status">
              {monthlyEmail ? "Next one January 1" : "Off"}
            </p>
          </div>
          <Toggle
            checked={monthlyEmail}
            onChange={(v) => set({ monthlyEmail: v })}
            label="Monthly report by email"
          />
        </Card>
      </div>
    </Page>
  );
}
