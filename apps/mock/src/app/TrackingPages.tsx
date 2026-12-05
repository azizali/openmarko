import { useState, type ReactNode } from "react";
import { Link, Navigate, useParams } from "react-router";
import {
  ArrowDown,
  ArrowUp,
  Check,
  ChevronRight,
  Minus,
  Pencil,
  Plus,
  Sparkles,
  X,
} from "lucide-react";
import { cn } from "../components/ui";
import Competitors from "./Competitors";
import { rivalByName } from "./rivals";
import { set, useStore } from "./store";
import {
  SIZE,
  aiQuestions,
  assistants,
  audit,
  band,
  bandColor,
  centerOf,
  gridOf,
  mapsKeywords,
  searchKeywords,
  shareOf,
  suggestions,
  type Kind,
  type MapsKeyword,
  type Pack,
} from "./tracked";
import { Button, Card, CardTitle, Page, PageTabs, Term } from "./ui";

const tabs = [
  { to: "/tracking/maps", label: "Google Maps" },
  { to: "/tracking/search", label: "Google search" },
  { to: "/tracking/ai", label: "AI answers" },
  { to: "/tracking/website", label: "Website audit" },
  { to: "/tracking/competitors", label: "Competitors" },
];

function Frame({ children }: { children: ReactNode }) {
  return (
    <Page wide title="Tracking">
      <PageTabs tabs={tabs} />
      {children}
    </Page>
  );
}

export default function Tracking() {
  const { tab } = useParams();
  if (tab === "maps") return <Maps />;
  if (tab === "search") return <Search />;
  if (tab === "ai") return <Ai />;
  if (tab === "website") return <Website />;
  if (tab === "competitors")
    return (
      <Frame>
        <Competitors />
      </Frame>
    );
  return <Navigate replace to="/tracking/maps" />;
}

const untrack = (id: string) =>
  set((s) => ({ untracked: [...s.untracked, id] }));

function Remove({ id, name }: { id: string; name: string }) {
  return (
    <button
      onClick={() => untrack(id)}
      aria-label={`Stop tracking ${name}`}
      title="Stop tracking"
      className="grid size-8 shrink-0 place-items-center rounded-lg text-subtle hover:bg-hover hover:text-fg"
    >
      <X size={15} aria-hidden />
    </button>
  );
}

/** A row for something just added: it has no results until the next check. */
function Fresh({ kind, q }: { kind: Kind; q: string }) {
  return (
    <li className="flex items-center gap-4 px-5 py-3">
      <span className="min-w-0 flex-1 font-medium">{q}</span>
      <span className="text-[13px] text-muted">First check tonight</span>
      <button
        onClick={() =>
          set((s) => ({
            tracked: {
              ...s.tracked,
              [kind]: s.tracked[kind].filter((x) => x !== q),
            },
          }))
        }
        aria-label={`Stop tracking ${q}`}
        className="grid size-8 shrink-0 place-items-center rounded-lg text-subtle hover:bg-hover hover:text-fg"
      >
        <X size={15} aria-hidden />
      </button>
    </li>
  );
}

// ---------- Google Maps ----------

export function MiniGrid({
  grid,
  size = 7,
}: {
  grid: (number | null)[];
  size?: number;
}) {
  return (
    <span
      className="grid shrink-0 gap-[2px]"
      style={{ gridTemplateColumns: `repeat(${SIZE}, ${size}px)` }}
      aria-hidden
    >
      {grid.map((r, i) => (
        <span
          key={i}
          className="rounded-[2px]"
          style={{
            height: size,
            background: bandColor[band(r)],
            opacity: r === null ? 0.5 : 1,
          }}
        />
      ))}
    </span>
  );
}

function PackLine({ pack }: { pack: Pack[] }) {
  return (
    <ol className="space-y-0.5 text-[13px]">
      {pack.map((p, i) => (
        <li
          key={p.name}
          className={cn(
            "flex gap-1.5",
            p.you ? "font-medium text-fg" : "text-muted",
          )}
        >
          <span className="num w-3 shrink-0">{i + 1}</span>
          <span className="truncate">{p.name}</span>
        </li>
      ))}
    </ol>
  );
}

function Maps() {
  const s = useStore();
  const rows = mapsKeywords.filter((k) => !s.untracked.includes(k.id));
  return (
    <Frame>
      <p className="mb-4 max-w-[65ch] text-muted">
        Each search is checked from 49 spots around your business. The dots show
        where you come up in the first 3 on Google Maps. “Searches a month” is
        how many times people look it up on Google near you.
      </p>
      <Card>
        <div className="hidden grid-cols-[minmax(0,1.3fr)_110px_minmax(0,1fr)_32px] gap-5 border-b border-line px-5 py-2 text-[12.5px] font-medium text-muted md:grid">
          <span>What people search for</span>
          <span>
            <Term means="The share of the 49 spots around your business where you are one of the first 3 businesses Google Maps shows for this search.">
              In the top 3
            </Term>
          </span>
          <span>
            <Term means="The 3 businesses Google Maps lists first when someone standing at your door searches this.">
              Map pack at your door
            </Term>
          </span>
        </div>
        <ul className="divide-y divide-line">
          {rows.map((k) => {
            const g = gridOf(k);
            const share = shareOf(g);
            const d = k.gain;
            return (
              <li
                key={k.id}
                className="relative grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-5 gap-y-3 px-5 py-3.5 hover:bg-hover md:grid-cols-[minmax(0,1.3fr)_110px_minmax(0,1fr)_32px]"
              >
                <Link
                  to={`/tracking/maps/${k.id}`}
                  className="flex min-w-0 items-center gap-3.5 after:absolute after:inset-0"
                >
                  <MiniGrid grid={g} />
                  <span className="min-w-0">
                    <span className="block truncate font-medium">{k.q}</span>
                    <span className="num text-[13px] text-muted">
                      {k.vol.toLocaleString("en-US")} searches a month
                    </span>
                  </span>
                </Link>
                <span className="text-right md:text-left">
                  <span className="num font-serif text-[22px] leading-none">
                    {share}%
                  </span>{" "}
                  <Delta d={d} />
                </span>
                <div className="col-span-2 min-w-0 md:col-span-1">
                  <PackLine pack={k.pack} />
                </div>
                <span className="relative hidden md:block">
                  <Remove id={k.id} name={k.q} />
                </span>
              </li>
            );
          })}
          {s.tracked.maps.map((q) => (
            <Fresh key={q} kind="maps" q={q} />
          ))}
        </ul>
      </Card>
      <TrackMore kind="maps" noun="keyword" placeholder="water heater repair" />
    </Frame>
  );
}

function Delta({ d }: { d: number }) {
  if (d === 0)
    return (
      <Minus size={12} className="inline text-subtle" aria-label="No change" />
    );
  return (
    <span
      className={cn(
        "num inline-flex items-center text-[12.5px] font-medium",
        d > 0 ? "text-good" : "text-bad",
      )}
    >
      {d > 0 ? (
        <ArrowUp size={12} strokeWidth={2.5} aria-hidden />
      ) : (
        <ArrowDown size={12} strokeWidth={2.5} aria-hidden />
      )}
      {Math.abs(d)}
    </span>
  );
}

export function MapsOne() {
  const { id } = useParams();
  const k = mapsKeywords.find((x) => x.id === id);
  if (!k) return <Navigate replace to="/tracking/maps" />;
  const g = gridOf(k);
  const share = shareOf(g);
  const mid = centerOf(g);
  return (
    <Page
      wide
      title={k.q}
      back={{ to: "/tracking/maps", label: "Google Maps" }}
    >
      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_340px]">
        <Card className="p-4 sm:p-5">
          <BigGrid k={k} grid={g} />
          <p className="mt-4 flex flex-wrap gap-x-5 gap-y-1 text-[12.5px] text-muted">
            {(
              [
                ["top", "Top 3"],
                ["mid", "4 to 10"],
                ["low", "11 to 20"],
                ["none", "Not found"],
              ] as const
            ).map(([b, label]) => (
              <span key={b} className="inline-flex items-center gap-1.5">
                <span
                  className="size-2.5 rounded-full"
                  style={{ background: bandColor[b] }}
                  aria-hidden
                />
                {label}
              </span>
            ))}
          </p>
        </Card>
        <div className="space-y-4">
          <Card className="grid grid-cols-2 divide-x divide-line">
            <div className="p-5">
              <p className="text-[12.5px] text-muted">
                Of your area in the top 3
              </p>
              <p className="num mt-1.5 font-serif text-[30px] leading-none">
                {share}%
              </p>
              <p className="mt-1.5 text-[13px] text-muted">
                It was {share - k.gain}% a month ago
              </p>
            </div>
            <div className="p-5">
              <p className="text-[12.5px] text-muted">At your door</p>
              <p className="num mt-1.5 font-serif text-[30px] leading-none">
                {mid === null ? "—" : `No. ${mid}`}
              </p>
              <p className="num mt-1.5 text-[13px] text-muted">
                {k.vol.toLocaleString("en-US")} searches a month
              </p>
            </div>
          </Card>
          <Card>
            <CardTitle>Map pack at your door</CardTitle>
            <ol className="divide-y divide-line">
              {k.pack.map((p, i) => (
                <li
                  key={p.name}
                  className={cn(
                    "flex items-center gap-3 px-5 py-3",
                    p.you && "bg-good-soft",
                  )}
                >
                  <span className="num grid size-6 shrink-0 place-items-center rounded-full bg-ink text-[12px] font-medium text-on-ink">
                    {i + 1}
                  </span>
                  {rivalByName(p.name) ? (
                    <Link
                      to={`/tracking/competitors/${rivalByName(p.name)!.id}`}
                      className="min-w-0 flex-1 truncate font-medium underline decoration-line-strong underline-offset-4 hover:decoration-fg"
                    >
                      {p.name}
                    </Link>
                  ) : (
                    <span className="min-w-0 flex-1 truncate font-medium">
                      {p.name}
                    </span>
                  )}
                  <span className="num shrink-0 text-[13px] text-muted">
                    {p.rating} · {p.reviews}
                  </span>
                </li>
              ))}
            </ol>
            {!k.pack.some((p) => p.you) && (
              <p className="border-t border-line px-5 py-3 text-[13px] text-muted">
                You aren't in the three Google shows here yet.
              </p>
            )}
          </Card>
          <Link
            to="/activity/todo"
            className="flex items-center justify-between rounded-xl border border-line bg-surface px-5 py-3.5 text-[13.5px] shadow-card hover:bg-hover"
          >
            What's being done about it
            <ChevronRight size={15} className="text-subtle" aria-hidden />
          </Link>
        </div>
      </div>
    </Page>
  );
}

function BigGrid({ k, grid }: { k: MapsKeyword; grid: (number | null)[] }) {
  return (
    <div
      className="relative aspect-square w-full overflow-hidden rounded-lg"
      style={{ background: "var(--map-land)" }}
      role="img"
      aria-label={`Where you rank for ${k.q} at 49 spots around the business`}
    >
      <svg
        viewBox="0 0 100 100"
        preserveAspectRatio="none"
        className="absolute inset-0 size-full"
        aria-hidden
      >
        <path
          d="M0,0 L22,0 C18,14 9,24 12,40 C14,52 4,60 0,66 Z"
          fill="var(--map-water)"
        />
        <rect
          x="58"
          y="62"
          width="20"
          height="16"
          rx="2"
          fill="var(--map-park)"
        />
        <g stroke="var(--map-road)" fill="none">
          <path d="M0,50 L100,46" strokeWidth="2.2" />
          <path d="M52,0 L48,100" strokeWidth="2.2" />
          <path d="M14,100 L92,0" strokeWidth="1.4" />
          <path
            d="M0,22 L100,28 M0,78 L100,74 M24,0 L26,100 M78,0 L76,100"
            strokeWidth="0.8"
          />
        </g>
      </svg>
      <div
        className="absolute inset-[4%] grid gap-[3%]"
        style={{ gridTemplateColumns: `repeat(${SIZE}, 1fr)` }}
      >
        {grid.map((r, i) => (
          <span
            key={i}
            className={cn(
              "num grid aspect-square place-items-center rounded-full text-[11px] font-medium text-white sm:text-[13px]",
              i === Math.floor(grid.length / 2) &&
                "ring-2 ring-ink ring-offset-2 ring-offset-[var(--map-land)]",
            )}
            style={{
              background: bandColor[band(r)],
              color: r === null ? "var(--muted)" : undefined,
            }}
          >
            {r ?? "–"}
          </span>
        ))}
      </div>
    </div>
  );
}

// ---------- Google search ----------

function Search() {
  const s = useStore();
  const rows = searchKeywords.filter((k) => !s.untracked.includes(k.id));
  const cols =
    "md:grid-cols-[minmax(0,1.4fr)_80px_80px_minmax(0,1fr)_minmax(0,1fr)_32px]";
  return (
    <Frame>
      <Card>
        <div
          className={cn(
            "hidden gap-4 border-b border-line px-5 py-2 text-[12.5px] font-medium text-muted md:grid",
            cols,
          )}
        >
          <span>Keyword</span>
          <span className="text-right">A month ago</span>
          <span className="text-right">Now</span>
          <span>First today</span>
          <span>What was done</span>
        </div>
        <ul className="divide-y divide-line">
          {rows.map((k) => {
            const up = k.now !== null && (k.was === null || k.now < k.was);
            const down = k.now !== null && k.was !== null && k.now > k.was;
            return (
              <li
                key={k.id}
                className={cn(
                  "grid grid-cols-[minmax(0,1fr)_auto] items-baseline gap-x-4 gap-y-1 px-5 py-3",
                  cols,
                )}
              >
                <span className="min-w-0">
                  <span className="font-medium">{k.q}</span>
                  <span className="num block text-[13px] text-muted">
                    {k.vol.toLocaleString("en-US")} searches a month
                    {k.shows && ` · ${k.shows}`}
                  </span>
                </span>
                <span className="num hidden text-right text-muted md:block">
                  {k.was ?? "Not found"}
                </span>
                <span
                  className={cn(
                    "num text-right font-medium",
                    up && "text-good",
                    down && "text-bad",
                    k.now === null && "font-normal text-muted",
                  )}
                >
                  {k.now === null ? "Not found" : `No. ${k.now}`}
                </span>
                <span className="hidden truncate text-[13px] text-muted md:block">
                  {k.first}
                </span>
                <span className="col-span-2 text-[13px] text-muted md:col-span-1">
                  {k.did ?? "Nothing yet"}
                </span>
                <span className="hidden self-center md:block">
                  <Remove id={k.id} name={k.q} />
                </span>
              </li>
            );
          })}
          {s.tracked.search.map((q) => (
            <Fresh key={q} kind="search" q={q} />
          ))}
        </ul>
      </Card>
      <TrackMore
        kind="search"
        noun="keyword"
        placeholder="water heater repair tacoma"
      />
    </Frame>
  );
}

// ---------- AI answers ----------

function Ai() {
  const s = useStore();
  const rows = aiQuestions.filter((k) => !s.untracked.includes(k.id));
  return (
    <Frame>
      <Card>
        <div className="hidden grid-cols-[minmax(0,1.5fr)_repeat(3,84px)_minmax(0,1fr)_32px] gap-4 border-b border-line px-5 py-2 text-[12.5px] font-medium text-muted md:grid">
          <span>Question</span>
          {assistants.map((a) => (
            <span key={a} className="text-center">
              {a}
            </span>
          ))}
          <span>What the answers quote</span>
        </div>
        <ul className="divide-y divide-line">
          {rows.map((k) => (
            <li
              key={k.id}
              className="grid grid-cols-3 items-center gap-x-4 gap-y-2 px-5 py-3 md:grid-cols-[minmax(0,1.5fr)_repeat(3,84px)_minmax(0,1fr)_32px]"
            >
              <span className="col-span-3 font-medium md:col-span-1">
                {k.q}
              </span>
              {k.names.map((named, i) => (
                <span
                  key={i}
                  className={cn(
                    "flex items-center gap-1.5 text-[13px] md:justify-center",
                    named ? "text-good" : "text-muted",
                  )}
                >
                  {named ? (
                    <Check size={15} strokeWidth={2.5} aria-hidden />
                  ) : (
                    <Minus size={15} aria-hidden />
                  )}
                  <span className="md:sr-only">
                    {assistants[i]}
                    {named ? " names you" : " doesn't"}
                  </span>
                </span>
              ))}
              <span className="col-span-3 text-[13px] text-muted md:col-span-1">
                {k.cites}
              </span>
              <span className="hidden md:block">
                <Remove id={k.id} name={k.q} />
              </span>
            </li>
          ))}
          {s.tracked.ai.map((q) => (
            <Fresh key={q} kind="ai" q={q} />
          ))}
        </ul>
      </Card>
      <TrackMore
        kind="ai"
        noun="question"
        placeholder="Who repairs boilers in Tacoma?"
      />
    </Frame>
  );
}

// ---------- Website ----------

const issueState = {
  yours: { label: "Waiting for you", cls: "bg-accent-soft text-accent" },
  fixing: { label: "Being fixed", cls: "bg-info-soft text-info" },
  hand: { label: "Yours to do", cls: "bg-warn-soft text-warn" },
  fixed: { label: "Fixed", cls: "bg-good-soft text-good" },
};

function Website() {
  const open = audit.issues.filter((i) => i.state !== "fixed");
  const fixed = audit.issues.filter((i) => i.state === "fixed");
  return (
    <Frame>
      <div className="grid items-start gap-4 lg:grid-cols-[260px_minmax(0,1fr)]">
        <Card className="p-5">
          <p className="text-[12.5px] text-muted">Website health</p>
          <p className="num mt-1.5 font-serif text-[40px] leading-none">
            {audit.health}
            <span className="text-[18px] text-muted"> of 100</span>
          </p>
          <div className="mt-4 h-1.5 overflow-hidden rounded-full bg-hover">
            <div
              className="h-full rounded-full bg-good"
              style={{ width: `${audit.health}%` }}
            />
          </div>
          <p className="mt-3 text-[13px] text-muted">
            It was {audit.was} a month ago. {audit.pages} pages read{" "}
            {audit.checked}.
          </p>
        </Card>
        <div className="space-y-4">
          <Card>
            <CardTitle>To fix</CardTitle>
            <IssueList items={open} />
          </Card>
          <Card>
            <CardTitle>Fixed for you</CardTitle>
            <IssueList items={fixed} />
          </Card>
        </div>
      </div>
    </Frame>
  );
}

function IssueList({ items }: { items: typeof audit.issues }) {
  return (
    <ul className="divide-y divide-line">
      {items.map((i) => (
        <li key={i.id}>
          <Link
            to={i.to}
            className="flex flex-wrap items-center gap-x-4 gap-y-1 px-5 py-3 hover:bg-hover"
          >
            <span className="min-w-0 flex-1 basis-64">
              <span className="block font-medium">{i.title}</span>
              <span className="text-[13px] text-muted">{i.note}</span>
            </span>
            <span
              className={cn(
                "rounded-full px-2 py-0.5 text-[12px] font-medium",
                issueState[i.state].cls,
              )}
            >
              {issueState[i.state].label}
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}

// ---------- Track more: suggestions, asking for more, and adding your own ----------

function TrackMore({
  kind,
  noun,
  placeholder,
}: {
  kind: Kind;
  noun: string;
  placeholder: string;
}) {
  const s = useStore();
  const [text, setText] = useState("");
  const [more, setMore] = useState(false);
  const [looking, setLooking] = useState(false);
  const all = suggestions[kind].filter(
    (x) => !s.dismissed.includes(x.q) && !s.tracked[kind].includes(x.q),
  );
  const shown = more ? all : all.slice(0, 3);
  const add = (q: string) =>
    set((st) => ({
      tracked: {
        ...st.tracked,
        [kind]: [...st.tracked[kind].filter((x) => x !== q), q],
      },
    }));
  const dismiss = (q: string) =>
    set((st) => ({ dismissed: [...st.dismissed, q] }));
  const canMore = !more && suggestions[kind].length > 3;

  return (
    <Card className="mt-4">
      <CardTitle
        right={
          canMore && (
            <Button
              size="sm"
              disabled={looking}
              onClick={() => {
                setLooking(true);
                setTimeout(() => {
                  setMore(true);
                  setLooking(false);
                }, 900);
              }}
            >
              <Sparkles size={14} aria-hidden />
              {looking ? "Looking…" : "Suggest more"}
            </Button>
          )
        }
      >
        Suggested to track
      </CardTitle>
      {shown.length === 0 ? (
        <p className="px-5 py-4 text-muted">
          No suggestions right now. New ones appear after each weekly check.
        </p>
      ) : (
        <ul className="divide-y divide-line">
          {shown.map((x) => (
            <li
              key={x.q}
              className="flex flex-wrap items-center gap-x-3 gap-y-2 px-5 py-3"
            >
              <span className="min-w-0 flex-1 basis-40">
                <span className="block font-medium">{x.q}</span>
                <span className="text-[13px] text-muted">{x.why}</span>
              </span>
              <Button size="sm" tone="ink" onClick={() => add(x.q)}>
                <Plus size={14} aria-hidden /> Track
              </Button>
              <button
                onClick={() => {
                  setText(x.q);
                  dismiss(x.q);
                  document.getElementById(`add-${kind}`)?.focus();
                }}
                aria-label={`Change ${x.q} before tracking`}
                title="Change it first"
                className="grid size-8 place-items-center rounded-lg text-muted hover:bg-hover hover:text-fg"
              >
                <Pencil size={14} aria-hidden />
              </button>
              <button
                onClick={() => dismiss(x.q)}
                aria-label={`Don't track ${x.q}`}
                title="No thanks"
                className="grid size-8 place-items-center rounded-lg text-muted hover:bg-hover hover:text-fg"
              >
                <X size={15} aria-hidden />
              </button>
            </li>
          ))}
        </ul>
      )}
      <form
        className="flex gap-2 border-t border-line p-4"
        onSubmit={(e) => {
          e.preventDefault();
          if (!text.trim()) return;
          add(text.trim());
          setText("");
        }}
      >
        <label htmlFor={`add-${kind}`} className="sr-only">
          Add your own {noun}
        </label>
        <input
          id={`add-${kind}`}
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder={`Add your own: ${placeholder}`}
          className="h-9 min-w-0 flex-1 rounded-lg border border-line bg-surface px-3 text-[13.5px] outline-none placeholder:text-subtle focus:border-line-strong"
        />
        <Button size="sm" className="h-9" disabled={!text.trim()}>
          Add
        </Button>
      </form>
    </Card>
  );
}
