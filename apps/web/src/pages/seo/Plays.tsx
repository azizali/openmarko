// Plays (/seo/plays): the ways to rank better the app knows, and where each stands for this Location. A play is a
// place to work, not a list to read: it says what it found, shows each action it made with its button (apply it to
// Google, or mark it done once you've made the change on your website), and lists what it did in the last 30 days
// with Undo. When it found nothing it says what it checked, and when. One that can't look yet says what it needs.
import { Link } from "react-router";
import { useState } from "react";
import { Badge, Button, Card, StatusMark } from "../../components/ui";
import { LoadError } from "../../components/Feedback";
import { fmtDate } from "../../lib/api";
import { useLoad } from "../../lib/useLoad";
import { locationApi, type Plays } from "./api";
import { ActionList, DoneList } from "./actions";
import { SeoHeader, useSeo, useSeoHref, useSeoNavigate } from "./Seo";

type Play = Plays[number];

const helpsLabel = { maps: "Google Maps", keywords: "Google search", ai: "AI answers" } as const;

/** Who makes the change, said before anything is pressed. */
const appliesLine: Record<Play["applies"], string | null> = {
  google: "Press the button and it's sent to Google for you. Undo puts it back.",
  app: "Press the button and it's done for you.",
  website:
    "You make this change on your own website; we can't edit it for you yet. Each action lists the pages and what to paste. Mark it done and the next site audit checks it.",
  none: null,
};

/** What a blocked play needs, and where to get it. */
const needsLine: Record<NonNullable<Play["blocked"]>, { text: string; to: string; button: string }> = {
  profile: { text: "Link your Google Business Profile so it can read and change it.", to: "/seo/settings", button: "Link it" },
  map_scan: {
    text: "Check your Google Maps ranking first, so it can see who is ahead of you.",
    to: "/seo/maps",
    button: "Check Google Maps",
  },
  site_audit: { text: "Run a site audit first, so it can see your pages.", to: "/seo/site-audit", button: "Run a site audit" },
};

type Tone = "good" | "warn" | "accent" | "idle";

/** Where a play stands, as its badge says it. */
function standing(play: Play): { tone: Tone; label: string } {
  if (play.status === "planned") return { tone: "idle", label: "Not built yet" };
  if (play.blocked) return { tone: "warn", label: "Needs setup" };
  if (play.open > 0) return { tone: "accent", label: `${play.open} to do` };
  return { tone: "good", label: play.done > 0 ? "Done" : "Nothing to do" };
}

const mark = { good: ["good", "check"], warn: ["warn", "alert"], accent: ["accent", "dot"], idle: ["neutral", "dash"] } as const;
const badgeTone = { good: "good", warn: "warn", accent: "accent", idle: "neutral" } as const;

function PlayRow({ play, reload }: { play: Play; reload: () => Promise<void> }) {
  const go = useSeoNavigate();
  const { can } = useSeo();
  // An action applied here stays on the page, saying so, until you leave: so once there was one, keep its list.
  const [touched, setTouched] = useState(false);
  const planned = play.status === "planned";
  const need = play.blocked ? needsLine[play.blocked] : null;
  const { tone, label } = standing(play);
  const showActions = !planned && !need && (play.open > 0 || touched);
  const lookedAt = play.checkedAt ? ` Last checked ${fmtDate(play.checkedAt)}.` : "";
  const idle = (play.idle ?? "It found nothing to change.") + lookedAt;
  return (
    <Card pad={false} className="overflow-hidden">
      <section aria-label={play.title}>
        <div className="flex items-start gap-3 px-4 py-4 sm:px-5">
          <StatusMark tone={mark[tone][0]} kind={mark[tone][1]} size={20} className="mt-px" />
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
              <h3 className="text-[14px] leading-snug font-medium text-balance">{play.title}</h3>
              <Badge tone={badgeTone[tone]}>{label}</Badge>
            </div>
            <p className="mt-1 max-w-[68ch] text-[13px] text-muted">{play.summary}</p>
            <p className="mt-1.5 max-w-[68ch] text-[12.5px] text-muted">
              <span>Helps {helpsLabel[play.helps]}</span>
              {!planned && appliesLine[play.applies] && <span> · {appliesLine[play.applies]}</span>}
            </p>
            {play.remaining && (
              <p className="mt-1 max-w-[68ch] text-[12.5px] text-muted">
                {planned ? "Still to build" : "Doesn't do yet"}: {play.remaining}
              </p>
            )}
            {need && (
              <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-2 text-[13px]">
                <span>{need.text}</span>
                {(play.blocked !== "profile" || can("manage")) && (
                  <Button size="sm" onClick={() => go(need.to)}>
                    {need.button}
                  </Button>
                )}
              </div>
            )}
            {!planned && !need && !showActions && <p className="mt-2 max-w-[68ch] text-[13px] text-muted">{idle}</p>}
          </div>
        </div>
        {(showActions || (!planned && !need && play.doneTodos.length > 0)) && (
          <div className="border-t border-line bg-hover/40 px-4 pt-4 pb-5 sm:px-5">
            {showActions && (
              <ActionList
                open={play.openTodos}
                onChange={async () => {
                  setTouched(true);
                  await reload();
                }}
                empty={<p className="text-[13px] text-muted">{idle}</p>}
              />
            )}
            {play.doneTodos.length > 0 && (
              <DoneList
                done={play.doneTodos}
                onChange={reload}
                title={`Done in the last 30 days (${play.doneTodos.length})`}
                className={showActions ? undefined : "mt-0"}
              />
            )}
          </div>
        )}
      </section>
    </Card>
  );
}

export default function PlaysPage() {
  const { orgId, location } = useSeo();
  const href = useSeoHref();
  const plays = useLoad(() => locationApi(orgId, location.id).plays.get(), [orgId, location.id]);
  const reload = async () => void (await plays.reload());
  const list = plays.data ?? [];
  const active = list.filter((p) => p.status !== "planned");
  const coming = list.filter((p) => p.status === "planned");
  const todo = active.reduce((n, p) => n + p.open, 0);
  return (
    <>
      <SeoHeader
        tab="plays"
        sub={
          plays.data
            ? todo > 0
              ? `${todo} ${todo === 1 ? "action is" : "actions are"} ready. Apply them here, or see them all in the To-do list.`
              : "Nothing is waiting. Each play shows what it checked and what it has done."
            : "The ways to rank better we know, and where each stands for your business."
        }
      />
      <LoadError what="the plays">{plays.error}</LoadError>
      {plays.data && (
        <div className="space-y-8">
          <div className="space-y-3">
            {active.map((p) => (
              <PlayRow key={p.id} play={p} reload={reload} />
            ))}
          </div>
          {coming.length > 0 && (
            <div>
              <h2 className="mb-2 text-[15px] font-medium">Not built yet</h2>
              <div className="space-y-3">
                {coming.map((p) => (
                  <PlayRow key={p.id} play={p} reload={reload} />
                ))}
              </div>
            </div>
          )}
          <p className="text-[12.5px] text-muted">
            Everything every play finds is also in the{" "}
            <Link to={href("/seo/plan")} className="text-fg underline underline-offset-2">
              To-do list
            </Link>
            .
          </p>
        </div>
      )}
    </>
  );
}
