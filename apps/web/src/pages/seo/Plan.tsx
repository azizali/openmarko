// The To-do list (/seo/plan): everything that should move the Location's rankings, in one numbered list, most useful
// first, from every source: the site audit, the Google Business Profile (categories, description, posts), reviews to
// answer, what to track, and where to get listed. Each row says what to do, why, which ranking it helps and how it gets
// done, with its button; its details (what it's based on, a post's text, a fix's steps and what to paste) open in place
// before anything is applied. One filter narrows it to the ranking a to-do should move (`?helps=`, where each Rankings
// page's "· 3 actions" link lands); `?from=` (a source, from a Competitors link) still narrows it, said above the list.
// `?open=` opens one to-do's details, scrolled to (the dashboard's "See steps"). Two views of the same to-dos
// (`?view=`): most useful first, one numbered list; or by play, each play's to-dos under its name, the play with the
// most useful to-do first, with what the play does. Beside the list, what was done in the last 30 days, with Undo, and what Auto-apply
// does. Titles sit above their cards (ADR 0041).
import { Link, useSearchParams } from "react-router";
import { Segmented } from "../../components/ui";
import { LoadError } from "../../components/Feedback";
import { useLoad } from "../../lib/useLoad";
import { locationApi, seoApi, type Todo } from "./api";
import { ActionList, DoneList, sourceNames, type Helps, type Source } from "./actions";
import { autoApplyRows, levelOptions, useAutoApply, withDefaults } from "./autoApply";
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
              ? `${open.length} ${open.length === 1 ? "thing" : "things"} to do. Start at the top: it helps the most.`
              : "Nothing to do right now."
        }
      />
      <LoadError what="the To-do list">{plan.error}</LoadError>
      {plan.data && (
        <div className="grid items-start gap-x-8 gap-y-8 lg:grid-cols-[minmax(0,1fr)_minmax(16rem,20rem)]">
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
          </section>
          <aside className="min-w-0 space-y-8">
            <DoneList
              done={plan.data.done}
              onChange={reload}
              title="Done in the last 30 days"
              className=""
              empty="Nothing yet. What you or Auto-apply do shows here."
            />
            <AutoApplySummary />
          </aside>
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

/** What Auto-apply does for Search's to-dos, in a line each, with the way to change it in Search settings. */
function AutoApplySummary() {
  const { stored, canSee } = useAutoApply();
  const href = useSeoHref();
  if (!canSee || !stored.data) return null;
  const levels = withDefaults(stored.data as Record<string, string>);
  const tone = { on: "text-good", ask: "text-warn", off: "text-muted" } as const;
  return (
    <section aria-labelledby="auto-apply">
      <div className="mb-2 flex items-baseline justify-between gap-3">
        <h2 id="auto-apply" className="text-[14px] font-medium">
          Auto-apply
        </h2>
        <Link to={href("/seo/settings")} className="text-[13px] text-muted hover:text-fg">
          Change
        </Link>
      </div>
      <ul className="divide-y divide-line rounded-xl border border-line bg-surface shadow-card">
        {autoApplyRows.map((r) => (
          <li key={r.action} className="flex items-baseline justify-between gap-3 px-4 py-3 text-[13.5px]">
            <span className="min-w-0">{r.label}</span>
            <span className={`shrink-0 font-medium ${tone[levels[r.action]]}`}>
              {levelOptions.find((o) => o.id === levels[r.action])?.label}
            </span>
          </li>
        ))}
      </ul>
      <p className="mt-2 text-[12.5px] text-muted">Website fixes and listings are always yours to do.</p>
    </section>
  );
}
