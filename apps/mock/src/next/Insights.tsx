import { useEffect, useState } from "react";
import { Link } from "react-router";
import { Check, TrendingDown, TrendingUp } from "lucide-react";
import { cn } from "../components/ui";
import { doneForYou, gaps, mapsTrend, rivalTrend, scores } from "./data";
import { Page } from "./Page";
import { set, useStore } from "./store";
import { Card, channelMeta, Trend } from "./ui";
import { ConnectPrompt, GapCard } from "./widgets";
import { ProfileResults } from "./Profile";

function FirstCheck() {
  const { firstCheck } = useStore();
  const [n, setN] = useState(1);
  useEffect(() => {
    if (!firstCheck) return;
    if (n >= 5) {
      const t = window.setTimeout(() => set({ firstCheck: false }), 1200);
      return () => window.clearTimeout(t);
    }
    const t = window.setTimeout(() => setN(n + 1), 1500);
    return () => window.clearTimeout(t);
  }, [firstCheck, n]);
  if (!firstCheck) return null;
  return (
    <Card className="mb-6 p-4">
      <div className="flex items-center justify-between text-[13.5px]">
        <span className="font-medium">First check running</span>
        <span className="num text-muted">{n} of 5</span>
      </div>
      <div className="mt-2 h-1.5 rounded-full bg-hover">
        <div className="h-1.5 rounded-full bg-ink transition-all duration-700" style={{ width: `${(n / 5) * 100}%` }} />
      </div>
    </Card>
  );
}

export default function Insights() {
  const { gapState, connected } = useStore();
  const waiting = gaps.filter((g) => gapState[g.id] === "draft").length;

  return (
    <Page title="Insights" aside={<span className="text-[13px] text-muted">Checked 2 hours ago</span>}>
      <FirstCheck />

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {scores.map((s) => {
          const m = channelMeta[s.channel];
          const up = s.channel === "search" ? s.delta < 0 : s.delta > 0;
          return (
            <Card key={s.channel} className="p-3.5">
              <p className="flex items-center gap-1.5 text-[12.5px] text-muted">
                <m.icon size={13} style={{ color: m.color }} aria-hidden />
                {s.label}
              </p>
              <p className="num mt-1.5 text-[24px] font-medium leading-none">{s.value}</p>
              <p className="mt-1.5 text-[12px] text-muted">{s.of}</p>
              <p className={cn("num mt-0.5 flex items-center gap-1 text-[12px]", up ? "text-good" : "text-bad")}>
                {up ? <TrendingUp size={12} aria-hidden /> : <TrendingDown size={12} aria-hidden />}
                {s.delta > 0 ? "+" : ""}
                {s.delta} {s.unit} in 30 days
              </p>
            </Card>
          );
        })}
      </div>

      {connected.gbp && (
        <div className="mt-6">
          <ProfileResults />
        </div>
      )}

      <div className="mt-6">
        <ConnectPrompt />
      </div>

      <section className="mt-8">
        <div className="mb-3 flex items-baseline justify-between gap-3">
          <h2 className="text-[17px] font-medium">What competitors have that you don't</h2>
          <Link to="/next/competitors" className="shrink-0 text-[13px] text-muted underline underline-offset-2 hover:text-fg">
            Compare
          </Link>
        </div>
        {waiting > 0 && <p className="mb-3 text-[13px] text-muted">{waiting} fixes drafted and waiting for you.</p>}
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-1 2xl:grid-cols-2">
          {gaps.map((g) => (
            <GapCard key={g.id} gap={g} />
          ))}
        </div>
      </section>

      <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-1 2xl:grid-cols-2">
        <Card className="p-4">
          <h2 className="font-medium">Top 3 on Maps</h2>
          <div className="mt-3">
            <Trend you={mapsTrend} them={rivalTrend} />
          </div>
        </Card>
        <Card className="p-4">
          <div className="flex items-baseline justify-between">
            <h2 className="font-medium">Done for you</h2>
            <Link to="/next/content" className="text-[13px] text-muted underline underline-offset-2 hover:text-fg">
              Calendar
            </Link>
          </div>
          <ul className="mt-2 divide-y divide-line">
            {doneForYou.map((d) => (
              <li key={d.what} className="flex items-center gap-2.5 py-2 text-[13.5px]">
                <Check size={14} className="shrink-0 text-good" aria-hidden />
                <span className="min-w-0 flex-1">{d.what}</span>
                <span className="shrink-0 text-[12.5px] text-muted">{d.when}</span>
              </li>
            ))}
          </ul>
        </Card>
      </div>
    </Page>
  );
}
