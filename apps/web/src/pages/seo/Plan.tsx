// The To-do list (/seo/plan): everything that should move the Location's rankings, grouped by the play that made it,
// the play with the most useful to-do first. Each play's heading says what it does and who makes its changes (on its
// own, one click, you tick, you on your website); under it, its to-dos with their buttons, their details (what it's
// based on, a post's text, a fix's steps and what to paste) opening in place before anything is applied. The plays
// with nothing to do follow in one card, each saying what it looked at, that it's off, or what it needs. One filter
// narrows it to the ranking a to-do should move (`?helps=`, where each Rankings page's "· 3 actions" link lands);
// `?from=` (a source, from a Competitors link) narrows it too, said above the list. `?open=` opens one to-do's details,
// scrolled to (the dashboard's "See steps"). The header says what's left and what was done in the last 30 days; beside
// the list, once there is some, what was done, with Undo; under it, what Auto-apply does, in a line (ADR 0041, 0051).
import { Link, useSearchParams } from "react-router";
import type { ReactNode } from "react";
import { Badge, Button, Card, Segmented, cn } from "../../components/ui";
import { LoadError } from "../../components/Feedback";
import { fmtDate } from "../../lib/api";
import { useLoad } from "../../lib/useLoad";
import { locationApi, type Plays, type Todo } from "./api";
import { ActionList, DoneList, sourceNames, type Helps, type Source } from "./actions";
import { autoApplyRows, useAutoApply, withDefaults, type Levels } from "./autoApply";
import { everyKind, useAfterCheck } from "./checks";
import { SeoHeader, useSeo, useSeoHref, useSeoNavigate } from "./Seo";

type HelpsFilter = "all" | Helps;
type Play = Plays[number];
const helpsFilters = new Set<string>(["all", "maps", "keywords", "ai"]);
const sources = new Set<string>(["audit", "key_pages", "backlinks", "profile", "tracking", "listings"]);

export default function Plan() {
  const { orgId, location } = useSeo();
  const [params, setParams] = useSearchParams();
  const plan = useLoad(() => locationApi(orgId, location.id).todos.get(), [orgId, location.id]);
  const plays = useLoad(() => locationApi(orgId, location.id).plays.get(), [orgId, location.id]);
  const auto = useAutoApply();
  const levels = withDefaults((auto.stored.data as Record<string, string> | null) ?? {});
  const reload = async () => {
    await Promise.all([plan.reload(), plays.reload()]);
  };
  // To-dos are written when a cycle ends, an audit's included.
  useAfterCheck(everyKind, reload);

  const askedHelps = params.get("helps") ?? "all";
  const helps = (helpsFilters.has(askedHelps) ? askedHelps : "all") as HelpsFilter;
  const askedFrom = params.get("from");
  const from = askedFrom && sources.has(askedFrom) ? (askedFrom as Source) : null;
  const clear = (...keys: string[]) =>
    setParams(
      (p) => {
        for (const k of keys) p.delete(k);
        return p;
      },
      { replace: true },
    );
  const setHelps = (v: HelpsFilter) =>
    setParams(
      (p) => {
        if (v === "all") p.delete("helps");
        else p.set("helps", v);
        return p;
      },
      { replace: true },
    );

  const open = plan.data?.open ?? [];
  const fromHere = open.filter((s) => !from || s.source === from);
  const shown = fromHere.filter((s) => helps === "all" || s.helpsAll.includes(helps));
  const count = (h: Helps) => fromHere.filter((s) => s.helpsAll.includes(h)).length;
  const empty = (
    <>
      <p className="text-[14px] font-medium">{open.length ? "Nothing here with this filter" : "Nothing left to do"}</p>
      <p className="mt-1 text-[13px] text-muted">
        {open.length ? (
          <button type="button" onClick={() => clear("helps", "from")} className="text-fg underline underline-offset-2">
            Show every to-do
          </button>
        ) : (
          "New ones come after each check and site audit."
        )}
      </p>
    </>
  );

  return (
    <>
      <SeoHeader
        tab="plan"
        sub={
          !plan.data
            ? "What should move your rankings, most useful first."
            : open.length
              ? progressLine(open.length, plan.data.done.length)
              : plan.data.done.length
                ? progressLine(0, plan.data.done.length)
                : "Nothing to do right now."
        }
      />
      <LoadError what="the To-do list">{plan.error ?? plays.error}</LoadError>
      {plan.data && plays.data && (
        <div
          className={
            plan.data.done.length > 0 ? "grid items-start gap-x-8 gap-y-8 lg:grid-cols-[minmax(0,1fr)_minmax(16rem,20rem)]" : undefined
          }
        >
          <section aria-labelledby="todo-list" className="min-w-0">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
              <h2 id="todo-list" className="sr-only">
                To-dos
              </h2>
              {from && (
                <p className="text-[14px] font-medium">
                  {`From ${sourceNames[from]}`}
                  <button
                    type="button"
                    onClick={() => clear("from")}
                    className="ml-2 text-[13px] font-normal text-muted underline-offset-2 hover:text-fg hover:underline"
                  >
                    Show every to-do
                  </button>
                </p>
              )}
              {fromHere.length > 0 && (
                <Segmented<HelpsFilter>
                  label="To-dos for"
                  value={helps}
                  onChange={setHelps}
                  options={[
                    { id: "all", label: `All ${fromHere.length}` },
                    { id: "maps", label: `Maps ${count("maps")}` },
                    { id: "keywords", label: `Search ${count("keywords")}` },
                    { id: "ai", label: `AI ${count("ai")}` },
                  ]}
                />
              )}
            </div>
            <ByPlay
              todos={shown}
              plays={plays.data}
              levels={levels}
              helps={helps}
              filtered={!!from}
              openId={params.get("open")}
              onChange={reload}
              empty={empty}
            />
            <AutoApplyLine />
          </section>
          {plan.data.done.length > 0 && (
            <aside className="min-w-0">
              <DoneList done={plan.data.done} onChange={reload} title="Done in the last 30 days" className="" />
            </aside>
          )}
        </div>
      )}
    </>
  );
}

// ---------- By play ----------

/** What a blocked play needs, and where to get it. */
const needsLine: Record<NonNullable<Play["blocked"]>, { text: string; to: string; button: string }> = {
  profile: { text: "Needs your Google Business Profile linked.", to: "/seo/settings", button: "Link it" },
  map_scan: { text: "Needs a Google Maps check first.", to: "/seo/maps", button: "Check Google Maps" },
  site_audit: { text: "Needs a site audit first.", to: "/seo/site-audit", button: "Run a site audit" },
  backlinks: { text: "Needs your backlinks read first.", to: "/seo/backlinks", button: "Read backlinks" },
  emergency: { text: "Needs to know whether you take emergency or same-day work.", to: "/seo/settings", button: "Answer in Settings" },
};

/**
 * Who makes a play's change: on its own (Auto-apply on), one click, you tick what applies, or you, on your website.
 * Replies are only partly on their own: Auto-apply posts those to 4 and 5 star reviews, the rest wait (ADR 0043).
 */
type Mode = "auto" | "replies" | "click" | "pick" | "you";

function modeOf(play: Play, levels: Levels): Mode | null {
  if (play.applies === "website") return "you";
  if (play.applies === "none") return null;
  if (play.picks) return "pick";
  if (!play.auto || levels[play.auto] !== "on") return "click";
  return play.auto === "seo.reply" ? "replies" : "auto";
}

const modeLabel: Record<Mode, { text: string; dot: string }> = {
  auto: { text: "Runs on its own", dot: "bg-good" },
  replies: { text: "Replies to 4 and 5 star reviews on its own; the rest wait for you", dot: "bg-good" },
  click: { text: "One click", dot: "bg-accent" },
  pick: { text: "You tick what applies, we send it to Google", dot: "bg-accent" },
  you: { text: "You add it to your site", dot: "bg-subtle" },
};

/**
 * The to-dos under the play that made them, the play with the most useful to-do first: its name, who makes its
 * changes, what it does, and its to-dos. Then, in one card, the plays with nothing open (for the chosen ranking): what
 * each looked at and when, that it's off, or what it needs, with the button to get it. While a source narrows the
 * list (`filtered`), that card is left out: it would read as if the other plays had nothing.
 */
function ByPlay({
  todos,
  plays,
  levels,
  helps,
  filtered,
  openId,
  onChange,
  empty,
}: {
  todos: Todo[];
  plays: Play[];
  levels: Levels;
  helps: HelpsFilter;
  filtered: boolean;
  openId: string | null;
  onChange: () => Promise<void>;
  empty: ReactNode;
}) {
  // A play sits where its best to-do sits: the to-dos come most useful first.
  const groups = plays
    .map((p) => ({ p, todos: todos.filter((t) => t.play === p.id), at: todos.findIndex((t) => t.play === p.id) }))
    .filter((g) => g.todos.length > 0)
    .sort((a, b) => a.at - b.at);
  const quiet = filtered ? [] : plays.filter((p) => (p.open === 0 || p.blocked) && (helps === "all" || p.helps === helps));
  return (
    <div className="space-y-7">
      {groups.length ? (
        groups.map(({ p, todos: mine }) => {
          const mode = modeOf(p, levels);
          return (
            <section key={p.id} aria-labelledby={`play-${p.id}`}>
              <div className="mb-2">
                <h3 id={`play-${p.id}`} className="flex items-baseline gap-2 text-[14px] font-medium">
                  {p.title}
                  <span className="num text-[12.5px] font-normal text-muted">{mine.length}</span>
                </h3>
                <p className="mt-0.5 max-w-[66ch] text-[12.5px] text-muted">
                  {mode && (
                    <span className="mr-2 inline-flex items-center gap-1.5 text-fg">
                      <span className={cn("size-1.5 rounded-full", modeLabel[mode].dot)} aria-hidden />
                      {modeLabel[mode].text}.
                    </span>
                  )}
                  {p.summary}
                </p>
              </div>
              <ActionList variant="list" open={mine} openId={openId} onChange={onChange} empty={null} />
            </section>
          );
        })
      ) : (
        <Card className="text-center">{empty}</Card>
      )}
      {quiet.length > 0 && <QuietPlays plays={quiet} />}
    </div>
  );
}

/** Where a play with nothing open stands, as its badge says it. */
function standing(play: Play): { tone: "good" | "warn" | "neutral"; label: string } {
  if (play.blocked) return { tone: "warn", label: "Needs setup" };
  if (play.off) return { tone: "neutral", label: "Off" };
  return { tone: "good", label: "All clear" };
}

/** The plays with nothing to do, a line each: what it looked at and when, or what it needs. */
function QuietPlays({ plays }: { plays: Play[] }) {
  const go = useSeoNavigate();
  const { can } = useSeo();
  // What needs someone first, then what's off, then what's clear.
  const order = (p: Play) => (p.blocked ? 0 : p.off ? 1 : 2);
  const sorted = plays.toSorted((a, b) => order(a) - order(b));
  return (
    <section aria-labelledby="quiet-plays">
      <h3 id="quiet-plays" className="mb-2 text-[14px] font-medium">
        Nothing to do from these
      </h3>
      <ul className="divide-y divide-line rounded-xl border border-line bg-surface shadow-card">
        {sorted.map((p) => {
          const need = p.blocked ? needsLine[p.blocked] : null;
          const badge = standing(p);
          return (
            <li key={p.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3">
              <div className="min-w-0 flex-1">
                <p className="text-[13.5px]">{p.title}</p>
                <p className="mt-0.5 max-w-[66ch] text-[12.5px] text-muted">
                  {need ? need.text : p.idle}
                  {!need && !p.off && p.checkedAt && ` Looked ${fmtDate(p.checkedAt)}.`}
                </p>
              </div>
              <Badge tone={badge.tone}>{badge.label}</Badge>
              {need && (p.blocked === "map_scan" || p.blocked === "site_audit" || p.blocked === "backlinks" || can("manage")) && (
                <Button size="sm" onClick={() => go(need.to)}>
                  {need.button}
                </Button>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/** Where the list stands, in a line: what's left, and what was done in the last 30 days once there is some. */
function progressLine(left: number, done: number) {
  const todo = left ? `${left} to do` : "Nothing left to do";
  return done ? `${todo}, ${done} done in the last 30 days.` : `${todo}.`;
}

/** What Auto-apply does for Search's to-dos, in one line under the list, with the way to change it in Search settings. */
function AutoApplyLine() {
  const { stored, canSee } = useAutoApply();
  const href = useSeoHref();
  if (!canSee || !stored.data) return null;
  const levels = withDefaults(stored.data as Record<string, string>);
  const at = (l: "on" | "ask" | "off") => autoApplyRows.filter((r) => levels[r.action] === l).map((r) => r.short);
  const and = (xs: string[]) => (xs.length > 1 ? `${xs.slice(0, -1).join(", ")} and ${xs.at(-1)}` : (xs[0] ?? ""));
  const cap = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);
  const [on, ask, off] = [at("on"), at("ask"), at("off")];
  const said = [
    on.length ? `Auto-apply is on for ${and(on)}.` : "Auto-apply is off.",
    ask.length ? `${cap(and(ask))} wait for your OK.` : "",
    off.length && on.length ? `${cap(and(off))} are off.` : "",
  ];
  return (
    <p className="mt-4 text-[12.5px] text-muted">
      {said.filter(Boolean).join(" ")}{" "}
      <Link to={href("/seo/settings")} className="text-fg underline underline-offset-2">
        Change
      </Link>
    </p>
  );
}
