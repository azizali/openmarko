import { useState } from "react";
import { Link } from "react-router";
import { ChevronRight, Plus, Star, X } from "lucide-react";
import { cn } from "../components/ui";
import { approvals } from "./data";
import { gaps, rivalNews, rivalSuggestion, rivals, type Rival } from "./rivals";
import { set, stateOf, useStore } from "./store";
import { Button, Card, CardTitle, Page } from "./ui";

const cols: { id: keyof Rival; label: string; short: string }[] = [
  { id: "reviews", label: "Reviews", short: "Reviews" },
  { id: "fresh", label: "New this month", short: "New" },
  { id: "categories", label: "Categories", short: "Categories" },
  { id: "pages", label: "Service pages", short: "Pages" },
];

const watch = (name: string) =>
  set((s) =>
    s.watched.includes(name) ? {} : { watched: [...s.watched, name] },
  );

export default function Competitors() {
  const s = useStore();
  const [name, setName] = useState("");
  const best = (id: keyof Rival) =>
    Math.max(...rivals.map((r) => r[id] as number));
  const suggested = !s.watched.includes(rivalSuggestion.name);

  return (
    <Page wide title="Competitors">
      <div className="grid items-start gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-3">
          {/* Desktop: one table. Phone: the same figures, one business at a time. */}
          <table className="hidden w-full text-left md:table">
            <thead>
              <tr className="border-b border-line text-[12.5px] text-muted">
                <th className="px-5 py-3 font-normal">Business</th>
                <th className="px-3 py-3 font-normal">Rating</th>
                {cols.map((c) => (
                  <th key={c.id} className="px-3 py-3 text-right font-normal">
                    {c.label}
                  </th>
                ))}
                <th className="w-[22%] py-3 pr-5 pl-6 font-normal">
                  Top 3 on the map
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {rivals.map((r) => (
                <tr key={r.id} className={cn(r.you && "bg-active")}>
                  <td className="px-5 py-3.5 font-medium">
                    {r.you ? (
                      r.name
                    ) : (
                      <Link
                        to={`/competitors/${r.id}`}
                        className="underline decoration-line-strong underline-offset-4 hover:decoration-fg"
                      >
                        {r.name}
                      </Link>
                    )}
                    {r.you && (
                      <span className="ml-2 text-[12.5px] font-normal text-muted">
                        You
                      </span>
                    )}
                  </td>
                  <td className="px-3 py-3.5">
                    <Rating n={r.rating} />
                  </td>
                  {cols.map((c) => (
                    <td
                      key={c.id}
                      className={cn(
                        "num px-3 py-3.5 text-right",
                        r[c.id] === best(c.id) && "font-medium",
                      )}
                    >
                      {r[c.id]}
                    </td>
                  ))}
                  <td className="py-3.5 pr-5 pl-6">
                    <Share n={r.share} you={r.you} />
                  </td>
                </tr>
              ))}
              {s.watched.map((w) => (
                <tr key={w}>
                  <td className="px-5 py-3.5 font-medium">{w}</td>
                  <td
                    colSpan={5}
                    className="px-3 py-3.5 text-[13px] text-muted"
                  >
                    First check tonight
                  </td>
                  <td className="py-2 pr-3 text-right">
                    <Unwatch name={w} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>

          <ul className="divide-y divide-line md:hidden">
            {rivals.map((r) => (
              <li key={r.id} className={cn("p-4", r.you && "bg-active")}>
                <p className="flex items-center justify-between gap-3">
                  <span className="min-w-0 truncate font-medium">
                    {r.you ? (
                      r.name
                    ) : (
                      <Link
                        to={`/competitors/${r.id}`}
                        className="underline decoration-line-strong underline-offset-4"
                      >
                        {r.name}
                      </Link>
                    )}
                    {r.you && (
                      <span className="ml-2 text-[12.5px] font-normal text-muted">
                        You
                      </span>
                    )}
                  </span>
                  <Rating n={r.rating} />
                </p>
                <dl className="mt-3 grid grid-cols-4 gap-2">
                  {cols.map((c) => (
                    <div key={c.id}>
                      <dd
                        className={cn(
                          "num text-[15px]",
                          r[c.id] === best(c.id) && "font-medium",
                        )}
                      >
                        {r[c.id]}
                      </dd>
                      <dt className="text-[12px] text-muted">{c.short}</dt>
                    </div>
                  ))}
                </dl>
                <div className="mt-3">
                  <p className="mb-1 text-[12px] text-muted">
                    Top 3 on the map
                  </p>
                  <Share n={r.share} you={r.you} />
                </div>
              </li>
            ))}
            {s.watched.map((w) => (
              <li key={w} className="flex items-center gap-3 py-2 pr-2 pl-4">
                <span className="min-w-0 flex-1 truncate font-medium">{w}</span>
                <span className="text-[13px] text-muted">
                  First check tonight
                </span>
                <Unwatch name={w} />
              </li>
            ))}
          </ul>

          <div className="flex flex-col gap-3 border-t border-line p-4 sm:flex-row sm:items-center sm:px-5">
            {suggested && (
              <p className="min-w-0 flex-1 text-[13.5px]">
                <span className="font-medium">{rivalSuggestion.name}</span>
                <span className="text-muted"> · {rivalSuggestion.why}</span>
                <button
                  onClick={() => watch(rivalSuggestion.name)}
                  className="ml-3 font-medium underline decoration-line-strong underline-offset-4 hover:decoration-fg"
                >
                  Watch it
                </button>
              </p>
            )}
            <form
              className="flex gap-2 sm:ml-auto"
              onSubmit={(e) => {
                e.preventDefault();
                if (!name.trim()) return;
                watch(name.trim());
                setName("");
              }}
            >
              <input
                value={name}
                onChange={(e) => setName(e.target.value)}
                aria-label="A competitor's name"
                placeholder="Add a competitor"
                className="h-8 min-w-0 flex-1 rounded-lg border border-line bg-surface px-3 text-[13.5px] outline-none placeholder:text-subtle focus:border-line-strong sm:w-56"
              />
              <Button size="sm" type="submit" disabled={!name.trim()}>
                <Plus size={14} aria-hidden />
                Add
              </Button>
            </form>
          </div>
        </Card>

        <Card className="lg:col-span-2">
          <CardTitle>They have it, you don't</CardTitle>
          <ul className="divide-y divide-line">
            {gaps.map((g) => {
              const a = approvals.find((x) => x.id === g.approval);
              const state = a ? stateOf(s, a.id) : null;
              const closed = state === "done";
              const to = a ? `/approve/${a.id}` : g.to!;
              return (
                <li key={g.id}>
                  <Link
                    to={to}
                    className="group flex items-center gap-4 px-5 py-3.5 transition-colors duration-150 hover:bg-hover"
                  >
                    <span className="min-w-0 flex-1">
                      <span
                        className={cn(
                          "block font-medium",
                          closed && "text-muted line-through",
                        )}
                      >
                        {g.what}
                      </span>
                      <span className="mt-0.5 block text-[13px] text-muted">
                        {g.who}
                      </span>
                    </span>
                    <span
                      className={cn(
                        "max-w-[45%] text-right text-[13px]",
                        closed
                          ? "text-good"
                          : state === "waiting"
                            ? "font-medium text-accent"
                            : "text-muted",
                      )}
                    >
                      {closed
                        ? "Now you have it"
                        : state === "waiting"
                          ? "Written. Waits for your yes"
                          : state === "skipped"
                            ? "You skipped it"
                            : g.say}
                    </span>
                    <ChevronRight
                      size={16}
                      className="shrink-0 text-subtle group-hover:text-fg"
                      aria-hidden
                    />
                  </Link>
                </li>
              );
            })}
          </ul>
        </Card>

        <Card>
          <CardTitle
            right={
              <Link
                to="/plays/competitor-watch"
                className="text-[13px] text-muted hover:text-fg"
              >
                Checked every day
              </Link>
            }
          >
            What they did lately
          </CardTitle>
          <ul className="divide-y divide-line">
            {rivalNews.map((n) => (
              <li key={n.when + n.who} className="px-5 py-3.5">
                <p className="text-[12.5px] text-muted">{n.when}</p>
                <p className="mt-0.5">
                  <span className="font-medium">{n.who}</span> {n.what}
                </p>
                {n.answer && (
                  <p className="mt-0.5 text-[13px] text-muted">{n.answer}</p>
                )}
              </li>
            ))}
          </ul>
        </Card>
      </div>
    </Page>
  );
}

export function Rating({ n }: { n: number }) {
  return (
    <span className="num inline-flex items-center gap-1">
      <Star size={13} className="fill-warn text-warn" aria-hidden />
      {n.toFixed(1)}
    </span>
  );
}

export function Share({ n, you }: { n: number; you?: true }) {
  return (
    <span className="flex items-center gap-3">
      <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-line">
        <span
          className="block h-full rounded-full"
          style={{
            width: `${n}%`,
            background: "var(--check-maps)",
            opacity: you ? 1 : 0.45,
          }}
        />
      </span>
      <span className="num w-9 text-right text-[13.5px]">{n}%</span>
    </span>
  );
}

function Unwatch({ name }: { name: string }) {
  return (
    <button
      onClick={() =>
        set((s) => ({ watched: s.watched.filter((w) => w !== name) }))
      }
      aria-label={`Stop watching ${name}`}
      title="Stop watching"
      className="grid size-8 shrink-0 place-items-center rounded-lg text-subtle hover:bg-hover hover:text-fg"
    >
      <X size={15} aria-hidden />
    </button>
  );
}
