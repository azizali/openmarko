// The To-do list (/seo/plan): everything that should move the Location's rankings, in one numbered list, most useful
// first, from every source: the site audit, the Google Business Profile (categories, description, posts), reviews to
// answer, what to track, and where to get listed. Each row says what to do, why, which ranking it helps and how it gets
// done, with its button; its details (what it's based on, a post's text, a fix's steps and what to paste) open in place
// before anything is applied. One filter narrows it to the ranking a to-do should move (`?helps=`, where each Rankings
// page's "· 3 actions" link lands); `?from=` (a source, from a Competitors link) still narrows it, said above the list.
// `?open=` opens one to-do's details, scrolled to (the dashboard's "See steps"). Two views of the same to-dos
// (`?view=`): most useful first, one numbered list; or by play, each play's to-dos under its name, the play with the
// most useful to-do first, with what the play does. The header says what's left and what was done in the last 30 days;
// beside the list, once there is some, what was done, with Undo; under it, what Auto-apply does, in a line. Titles sit
// above their cards (ADR 0041).
import { Link, useSearchParams } from "react-router";
import { Segmented } from "../../components/ui";
import { LoadError } from "../../components/Feedback";
import { useLoad } from "../../lib/useLoad";
import { locationApi, seoApi, type Todo } from "./api";
import { ActionList, DoneList, sourceNames, type Helps, type Source } from "./actions";
import { autoApplyRows, useAutoApply, withDefaults } from "./autoApply";
import { everyKind, useAfterCheck } from "./checks";
import { SeoHeader, useSeo, useSeoHref } from "./Seo";

type HelpsFilter = "all" | Helps;
const helpsFilters = new Set<string>(["all", "maps", "keywords", "ai"]);
const sources = new Set<string>(["audit", "key_pages", "profile", "tracking", "listings"]);

export default function Plan() {
  const { orgId, location } = useSeo();
  const [params, setParams] = useSearchParams();
  const plan = useLoad(() => locationApi(orgId, location.id).todos.get(), [orgId, location.id]);
  const playList = useLoad(() => seoApi(orgId).plays.get(), [orgId]);
  const view = params.get("view") === "plays" ? "plays" : "rank";
  const setView = (v: "rank" | "plays") =>
    setParams(
      (p) => {
        if (v === "rank") p.delete("view");
        else p.set("view", v);
        return p;
      },
      { replace: true },
    );
  // To-dos are written when a cycle ends, an audit's included.
  useAfterCheck(everyKind, plan.reload);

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
  const reload = async () => void (await plan.reload());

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
      <LoadError what="the To-do list">{plan.error}</LoadError>
      {plan.data && (
        <div
          className={
            plan.data.done.length > 0 ? "grid items-start gap-x-8 gap-y-8 lg:grid-cols-[minmax(0,1fr)_minmax(16rem,20rem)]" : undefined
          }
        >
          <section aria-labelledby="todo-list" className="min-w-0">
            <div className="mb-2 flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
              <h2 id="todo-list" className="sr-only">
                To-dos
              </h2>
              <Segmented<"rank" | "plays">
                label="Show the to-dos"
                value={view}
                onChange={setView}
                options={[
                  { id: "rank", label: "Most useful first" },
                  { id: "plays", label: "By play" },
                ]}
              />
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
            {view === "plays" && playList.data ? (
              <ByPlay todos={shown} plays={playList.data} openId={params.get("open")} onChange={reload} />
            ) : (
              <ActionList
                variant="list"
                open={shown}
                openId={params.get("open")}
                onChange={reload}
                empty={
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
                }
              />
            )}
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

/**
 * The to-dos under the play that made them, the play with the most useful to-do first: each play's name, what it does, and its to-dos
 * as the same numbered rows the ranked list has. Plays with none are left out; their state is on the Plays tab.
 */
type PlayName = { id: string; title: string; summary: string };

function ByPlay({
  todos,
  plays,
  openId,
  onChange,
}: {
  todos: Todo[];
  plays: PlayName[];
  openId: string | null;
  onChange: () => Promise<void>;
}) {
  // Most useful first here too: a play sits where its best to-do sits in the ranked list.
  const groups = plays
    .map((p) => ({ p, todos: todos.filter((t) => t.play === p.id), at: todos.findIndex((t) => t.play === p.id) }))
    .filter((g) => g.todos.length > 0)
    .sort((a, b) => a.at - b.at);
  const loose = todos.filter((t) => !plays.some((p) => p.id === t.play));
  if (!groups.length && !loose.length)
    return (
      <p className="rounded-xl border border-line bg-surface px-4 py-3 text-[13.5px] text-muted shadow-card">
        Nothing to do here right now.
      </p>
    );
  return (
    <div className="space-y-7">
      {groups.map(({ p, todos: mine }) => (
        <section key={p.id} aria-labelledby={`play-${p.id}`}>
          <div className="mb-2">
            <h3 id={`play-${p.id}`} className="flex items-baseline gap-2 text-[14px] font-medium">
              {p.title}
              <span className="num text-[12.5px] font-normal text-muted">{mine.length}</span>
            </h3>
            <p className="mt-0.5 max-w-[66ch] text-[12.5px] text-muted">{p.summary}</p>
          </div>
          <ActionList variant="list" open={mine} openId={openId} onChange={onChange} empty={null} />
        </section>
      ))}
      {loose.length > 0 && (
        <section aria-labelledby="play-other">
          <h3 id="play-other" className="mb-2 text-[14px] font-medium">
            Other to-dos
          </h3>
          <ActionList variant="list" open={loose} openId={openId} onChange={onChange} empty={null} />
        </section>
      )}
    </div>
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
