import { Link, Navigate, useParams } from "react-router";
import { Check, ChevronRight } from "lucide-react";
import { cn } from "../components/ui";
import { Rating, Share } from "./Competitors";
import {
  gaps,
  rivalDetails,
  rivalNews,
  rivals,
  yours,
  type Have,
} from "./rivals";
import { stateOf, useStore } from "./store";
import { mapsKeywords } from "./tracked";
import { Card, CardTitle, Page } from "./ui";

const place = (i: number) => (i === -1 ? "Not in the 3" : `No. ${i + 1}`);

// One competitor, closer up: how it compares, where it beats you on the map, and what its profile and website have.
export default function CompetitorOne() {
  const { id } = useParams();
  const s = useStore();
  const r = rivals.find((x) => x.id === id && !x.you);
  const d = id ? rivalDetails[id] : undefined;
  if (!r || !d) return <Navigate replace to="/tracking/competitors" />;
  const you = rivals[0];
  const short = r.name.split(" ").slice(0, 2).join(" ");
  const news = rivalNews.filter((n) => n.who === r.name);
  const open = gaps.filter(
    (g) => g.who.includes(short.split(" ")[0]) || g.who.startsWith("All"),
  );

  // A written draft counts as "have" once it got a yes.
  const haveOf = (h: Have, approval?: string): Have =>
    h === "written" && approval && stateOf(s, approval) === "done" ? "have" : h;

  const figures = [
    {
      label: "Rating",
      it: <Rating n={r.rating} />,
      you: you.rating.toFixed(1),
    },
    { label: "Reviews", it: r.reviews, you: you.reviews },
    { label: "New this month", it: r.fresh, you: you.fresh },
    { label: "Photos", it: d.photos, you: yours.photos },
    { label: "Posts this month", it: d.posts, you: yours.posts },
    {
      label: "Reviews answered",
      it: `${d.replies}%`,
      you: `${yours.replies}%`,
    },
  ];
  const max = Math.max(...d.trend, ...yours.trend);

  return (
    <Page
      title={r.name}
      sub={`${d.address} · ${d.site} · ${d.hours}`}
      back={{ to: "/tracking/competitors", label: "Competitors" }}
    >
      <div className="grid items-start gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-3">
          <dl className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6">
            {figures.map((f) => (
              <div
                key={f.label}
                className="border-r border-b border-line px-5 py-4 lg:border-b-0 lg:last:border-r-0"
              >
                <dt className="text-[12.5px] text-muted">{f.label}</dt>
                <dd className="num mt-1.5 font-serif text-[24px] leading-none">
                  {f.it}
                </dd>
                <dd className="num mt-1.5 text-[13px] text-muted">
                  You: {f.you}
                </dd>
              </div>
            ))}
          </dl>
        </Card>

        <Card className="lg:col-span-2">
          <CardTitle
            right={
              <span className="w-40">
                <Share n={r.share} />
              </span>
            }
          >
            On the map, at your door
          </CardTitle>
          <div className="hidden grid-cols-[minmax(0,1fr)_110px_110px_16px] gap-4 border-b border-line px-5 py-2 text-[12.5px] text-muted sm:grid">
            <span>Keyword</span>
            <span>{short}</span>
            <span>You</span>
          </div>
          <ul className="divide-y divide-line">
            {mapsKeywords.map((k) => {
              const it = k.pack.findIndex((p) => p.name === r.name);
              const me = k.pack.findIndex((p) => p.you);
              const ahead = it !== -1 && (me === -1 || it < me);
              return (
                <li key={k.id}>
                  <Link
                    to={`/tracking/maps/${k.id}`}
                    className="group grid grid-cols-[minmax(0,1fr)_auto_auto_16px] items-center gap-4 px-5 py-3 hover:bg-hover sm:grid-cols-[minmax(0,1fr)_110px_110px_16px]"
                  >
                    <span className="min-w-0 truncate font-medium">{k.q}</span>
                    <span
                      className={cn(
                        "num text-[13.5px]",
                        ahead ? "font-medium" : "text-muted",
                      )}
                    >
                      {place(it)}
                    </span>
                    <span
                      className={cn(
                        "num text-[13.5px]",
                        ahead ? "text-muted" : "font-medium",
                      )}
                    >
                      {place(me)}
                    </span>
                    <ChevronRight
                      size={15}
                      className="text-subtle group-hover:text-fg"
                      aria-hidden
                    />
                  </Link>
                </li>
              );
            })}
          </ul>
        </Card>

        <Card>
          <CardTitle>New reviews a month</CardTitle>
          <div className="p-5">
            <div
              className="flex h-28 items-end gap-3"
              role="img"
              aria-label={`${short} got ${d.trend.at(-1)} new reviews this month, you got ${yours.trend.at(-1)}`}
            >
              {d.trend.map((n, i) => (
                <span key={i} className="flex h-full flex-1 items-end gap-1">
                  <span
                    className="flex-1 rounded-sm bg-line-strong"
                    style={{ height: `${(n / max) * 100}%` }}
                  />
                  <span
                    className="flex-1 rounded-sm bg-ink"
                    style={{ height: `${(yours.trend[i] / max) * 100}%` }}
                  />
                </span>
              ))}
            </div>
            <p className="mt-3 flex gap-4 text-[13px] text-muted">
              <span className="flex items-center gap-1.5">
                <span className="size-2.5 rounded-sm bg-line-strong" />
                {short}
              </span>
              <span className="flex items-center gap-1.5">
                <span className="size-2.5 rounded-sm bg-ink" />
                You
              </span>
              <span className="ml-auto">Last 6 months</span>
            </p>
          </div>
        </Card>

        <Card>
          <CardTitle>Categories on its profile</CardTitle>
          <ul className="divide-y divide-line">
            {d.categories.map((c) => (
              <Line
                key={c.name}
                name={c.name}
                have={haveOf(c.you, "categories")}
                to="/approve/categories"
              />
            ))}
          </ul>
        </Card>

        <Card>
          <CardTitle
            right={
              <span className="num text-[13px] text-muted">
                {r.pages} in all
              </span>
            }
          >
            Pages on its website
          </CardTitle>
          <ul className="divide-y divide-line">
            {d.pages.map((p) => (
              <Line
                key={p.name}
                name={p.name}
                have={haveOf(p.you, p.approval)}
                to={
                  p.approval ? `/approve/${p.approval}` : "/playbooks/service-pages"
                }
              />
            ))}
          </ul>
        </Card>

        <Card>
          <CardTitle>What it did lately</CardTitle>
          {news.length ? (
            <ul className="divide-y divide-line">
              {news.map((n) => (
                <li key={n.when} className="px-5 py-3.5">
                  <p className="text-[12.5px] text-muted">{n.when}</p>
                  <p className="mt-0.5 first-letter:uppercase">{n.what}</p>
                  {n.answer && (
                    <p className="mt-0.5 text-[13px] text-muted">{n.answer}</p>
                  )}
                </li>
              ))}
            </ul>
          ) : (
            <p className="p-5 text-muted">Nothing new in the last month.</p>
          )}
          {open.length > 0 && (
            <Link
              to="/tracking/competitors"
              className="block border-t border-line px-5 py-3 text-[13px] text-muted hover:text-fg"
            >
              {open.length} things it has that you don't
            </Link>
          )}
        </Card>
      </div>
    </Page>
  );
}

function Line({ name, have, to }: { name: string; have: Have; to: string }) {
  return (
    <li className="flex items-center gap-3 px-5 py-3">
      <span className="min-w-0 flex-1 truncate">{name}</span>
      {have === "have" ? (
        <span className="inline-flex shrink-0 items-center gap-1 text-[13px] text-muted">
          <Check size={14} aria-hidden /> You too
        </span>
      ) : have === "written" ? (
        <Link
          to={to}
          className="shrink-0 text-[13px] font-medium text-accent underline underline-offset-4"
        >
          Yours waits for a yes
        </Link>
      ) : (
        <span className="shrink-0 text-[13px] font-medium">You don't</span>
      )}
    </li>
  );
}
