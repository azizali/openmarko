// Plays (/seo/plays): the ways to rank better the app knows, and where each stands for this Location, read at a glance.
// Under the title, how many plays are working on this business. Then each play, grouped by what it moves, as one line: what it watches, the play,
// who makes the change (on its own, one click, you tick, or you on your website) and where it stands. A play with
// changes shows them open, with their buttons; one with none says what it looked at and when. What it did in the last
// 30 days is under it with Undo. One that can't look yet says what it needs. A setup step (linking Analytics) opens its
// steps until it's done. Plays not built yet close the page by title. The plays run when each check finishes (Check
// now, top right) and once a day.
import { Link } from "react-router";
import { useState } from "react";
import { ArrowRight, ChevronDown } from "lucide-react";
import { Badge, Button, Card, cn } from "../../components/ui";
import { LoadError } from "../../components/Feedback";
import { fmtDate } from "../../lib/api";
import { useLoad } from "../../lib/useLoad";
import { locationApi, type Plays } from "./api";
import { ActionList, DoneList } from "./actions";
import { AnalyticsSteps } from "./AnalyticsStep";
import { useAutoApply, withDefaults, type Levels } from "./autoApply";
import { CheckIcon } from "./parts";
import { SeoHeader, useSeo, useSeoHref, useSeoNavigate } from "./Seo";

type Play = Plays[number];

const groups = [
  { helps: "maps", title: "Google Maps" },
  { helps: "keywords", title: "Google search" },
  { helps: "ai", title: "AI answers" },
] as const;

/** What a blocked play needs, and where to get it. */
const needsLine: Record<NonNullable<Play["blocked"]>, { text: string; to: string; button: string }> = {
  profile: { text: "Needs your Google Business Profile linked.", to: "/seo/settings", button: "Link it" },
  map_scan: { text: "Needs a Google Maps check first.", to: "/seo/maps", button: "Check Google Maps" },
  site_audit: { text: "Needs a site audit first.", to: "/seo/site-audit", button: "Run a site audit" },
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

/** Where a play stands, as its badge says it. */
function standing(play: Play): { tone: "good" | "warn" | "accent" | "neutral"; label: string } {
  if (play.blocked) return { tone: "warn", label: "Needs setup" };
  if (play.off) return { tone: "neutral", label: "Off" };
  if (play.step) return play.step.done ? { tone: "good", label: "Done" } : { tone: "accent", label: "To do" };
  if (play.open > 0) return { tone: "accent", label: `${play.open} ready` };
  return { tone: "good", label: play.done > 0 ? "Done" : "All clear" };
}

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

// ---------- A play ----------

function PlayCard({ play, levels, reload }: { play: Play; levels: Levels; reload: () => Promise<void> }) {
  const go = useSeoNavigate();
  const { can } = useSeo();
  // What's ready is shown, not hidden behind a button.
  const [open, setOpen] = useState(play.open > 0);
  // An action applied here stays on the page, saying so, until you leave: so once there was one, keep its list.
  const [touched, setTouched] = useState(false);
  const need = play.blocked ? needsLine[play.blocked] : null;
  const mode = modeOf(play, levels);
  const badge = standing(play);
  const changes = play.open + play.doneTodos.length;
  // A setup step still to do opens its steps, for someone who can make it.
  const steps = !need && !!play.step && !play.step.done && can("manage");
  const panelId = `play-${play.id}`;
  return (
    <Card pad={false} className="overflow-hidden">
      <article aria-label={play.title}>
        <div className={cn("grid", play.watches && "md:grid-cols-[minmax(0,14rem)_minmax(0,1fr)]")}>
          {play.watches && (
            <div className="relative flex items-center border-b border-line bg-hover/50 px-4 py-3 sm:px-5 md:border-r md:border-b-0">
              <p className="text-[12.5px] leading-snug">
                <span className="text-subtle">Watches </span>
                {play.watches}
              </p>
              <span
                className="absolute top-1/2 -right-[11px] hidden size-[22px] -translate-y-1/2 place-items-center rounded-full border border-line bg-surface text-muted md:grid"
                aria-hidden
              >
                <ArrowRight size={12} strokeWidth={2} />
              </span>
            </div>
          )}
          <div className={cn("flex min-w-0 flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3.5 sm:px-5", play.watches && "md:pl-8")}>
            <div className="min-w-0 flex-1">
              <h3 className="font-serif text-[17px] leading-snug tracking-[-0.01em] text-balance">{play.title}</h3>
              {need ? (
                <p className="mt-0.5 text-[12.5px] text-muted">{need.text}</p>
              ) : (
                mode && (
                  <p className="mt-0.5 flex items-center gap-1.5 text-[12.5px] text-muted">
                    <span className={cn("size-1.5 rounded-full", modeLabel[mode].dot)} aria-hidden />
                    {modeLabel[mode].text}
                  </p>
                )
              )}
              {/* Nothing to do: say what it looked at and when, so "All clear" means something. */}
              {!need && play.open === 0 && (
                <p className="mt-1 max-w-[66ch] text-[12.5px] text-muted">
                  {play.step && !play.step.done ? play.summary : (play.idle ?? "It found nothing to change.")}
                  {play.rule && play.checkedAt && ` Looked ${fmtDate(play.checkedAt)}.`}
                </p>
              )}
            </div>
            {(need || play.open === 0) && <Badge tone={badge.tone}>{badge.label}</Badge>}
            {need && (play.blocked === "map_scan" || play.blocked === "site_audit" || can("manage")) && (
              <Button size="sm" onClick={() => go(need.to)}>
                {need.button}
              </Button>
            )}
            {steps && (
              <Button size="sm" variant="ghost" aria-expanded={open} aria-controls={panelId} onClick={() => setOpen((o) => !o)}>
                {open ? "Hide" : "Show me how"}
                <ChevronDown size={14} className={cn("transition-transform", open && "rotate-180")} aria-hidden />
              </Button>
            )}
            {!need && changes > 0 && (
              <Button size="sm" variant="ghost" aria-expanded={open} aria-controls={panelId} onClick={() => setOpen((o) => !o)}>
                {open ? "Hide" : play.open > 0 ? `Show ${plural(play.open, "change", "changes")}` : "Show what it did"}
                <ChevronDown size={14} className={cn("transition-transform", open && "rotate-180")} aria-hidden />
              </Button>
            )}
          </div>
        </div>
        {open && steps && (
          <div id={panelId} className="anim-fade border-t border-line px-4 pt-4 pb-5 sm:px-5">
            <AnalyticsSteps onClosed={reload} />
          </div>
        )}
        {open && !need && !steps && (
          <div id={panelId} className="anim-fade border-t border-line px-4 pt-4 pb-5 sm:px-5">
            <p className="mb-4 max-w-[66ch] text-[13px] text-muted">{play.summary}</p>
            {(play.open > 0 || touched) && (
              <ActionList
                open={play.openTodos}
                onChange={async () => {
                  setTouched(true);
                  await reload();
                }}
                empty={<p className="text-[13px] text-muted">{play.idle ?? "Nothing to change."}</p>}
              />
            )}
            {play.doneTodos.length > 0 && (
              <DoneList
                done={play.doneTodos}
                onChange={reload}
                title={`Done in the last 30 days (${play.doneTodos.length})`}
                className={play.open > 0 ? undefined : "mt-0"}
              />
            )}
          </div>
        )}
      </article>
    </Card>
  );
}

// ---------- The page ----------

export default function PlaysPage() {
  const { orgId, location } = useSeo();
  const href = useSeoHref();
  const plays = useLoad(() => locationApi(orgId, location.id).plays.get(), [orgId, location.id]);
  const auto = useAutoApply();
  const levels = withDefaults((auto.stored.data as Record<string, string> | null) ?? {});
  const reload = async () => void (await plays.reload());
  const list = plays.data ?? [];
  const active = list.filter((p) => p.status !== "planned");
  const coming = list.filter((p) => p.status === "planned");
  const working = active.filter((p) => !p.blocked && !p.off).length;
  return (
    <>
      <SeoHeader
        tab="plays"
        sub={
          plays.data ? `${plural(working, "play is", "plays are")} working on ${location.name}.` : "What we do to get you ranking higher."
        }
      />
      <LoadError what="the plays">{plays.error}</LoadError>
      {plays.data && (
        <>
          <div className="space-y-9">
            {groups.map((g) => {
              const inGroup = active.filter((p) => p.helps === g.helps);
              if (inGroup.length === 0) return null;
              return (
                <section key={g.helps} aria-labelledby={`plays-${g.helps}`}>
                  <h2
                    id={`plays-${g.helps}`}
                    className="mb-3 flex items-center gap-2.5 font-serif text-[21px] leading-tight tracking-[-0.015em]"
                  >
                    <CheckIcon check={g.helps} look="solid" size={13} />
                    {g.title}
                  </h2>
                  <div className="space-y-2.5">
                    {inGroup.map((p) => (
                      <PlayCard key={p.id} play={p} levels={levels} reload={reload} />
                    ))}
                  </div>
                </section>
              );
            })}
            {coming.length > 0 && (
              <section aria-labelledby="plays-coming">
                <h2 id="plays-coming" className="font-serif text-[21px] leading-tight tracking-[-0.015em]">
                  Coming next
                </h2>
                <ul className="mt-3 grid gap-x-8 gap-y-2.5 border-t border-line pt-4 sm:grid-cols-2">
                  {coming.map((p) => (
                    <li key={p.id} className="flex items-center gap-2.5 text-[13.5px]">
                      <CheckIcon check={p.helps} />
                      {p.title}
                    </li>
                  ))}
                </ul>
              </section>
            )}
            <p className="text-[12.5px] text-muted">
              Every change is also in the{" "}
              <Link to={href("/seo/plan")} className="text-fg underline underline-offset-2">
                To-do list
              </Link>
              .
            </p>
          </div>
        </>
      )}
    </>
  );
}
