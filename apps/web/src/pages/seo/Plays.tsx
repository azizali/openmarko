// Plays (/seo/plays): the ways to rank better the app knows, and what each has found for this Location. A play is
// worked out for you: when it finds something to do, it shows in the To-do list. The ones not built yet are listed
// too, so it's clear what's coming.
import { Link } from "react-router";
import { Badge, Card } from "../../components/ui";
import { LoadError } from "../../components/Feedback";
import { useLoad } from "../../lib/useLoad";
import { locationApi, type Plays } from "./api";
import { SeoHeader, useSeo, useSeoHref } from "./Seo";

type Play = Plays[number];

const statusLabel = { built: "Working", partial: "Partly working", planned: "Coming soon" } as const;
const statusTone = { built: "good", partial: "warn", planned: "neutral" } as const;
const helpsLabel = { maps: "Google Maps", keywords: "Google search", ai: "AI answers" } as const;

function PlayCard({ play }: { play: Play }) {
  const href = useSeoHref();
  return (
    <Card>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <h2 className="text-[15px] font-medium">{play.title}</h2>
        <Badge tone={statusTone[play.status]}>{statusLabel[play.status]}</Badge>
      </div>
      <p className="mt-1.5 text-[13.5px] text-muted">{play.summary}</p>
      <p className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-[12.5px] text-muted">
        <span>Helps {helpsLabel[play.helps]}</span>
        {play.open > 0 && (
          <Link to={href("/seo/plan")} className="text-fg underline underline-offset-2">
            {play.open} to do
          </Link>
        )}
        {play.done > 0 && <span>{play.done} done this month</span>}
      </p>
      {play.remaining && play.status !== "built" && <p className="mt-2 text-[12.5px] text-muted">Still to come: {play.remaining}</p>}
    </Card>
  );
}

export default function PlaysPage() {
  const { orgId, location } = useSeo();
  const plays = useLoad(() => locationApi(orgId, location.id).plays.get(), [orgId, location.id]);
  const list = plays.data ?? [];
  const working = list.filter((p) => p.status !== "planned");
  const coming = list.filter((p) => p.status === "planned");
  return (
    <>
      <SeoHeader
        tab="plays"
        sub="The ways to rank better we know. Each one looks at your business and adds what to do to your To-do list."
      />
      <LoadError what="the plays">{plays.error}</LoadError>
      {plays.data && (
        <div className="space-y-8">
          <section aria-label="Working now" className="grid gap-3 lg:grid-cols-2">
            {working.map((p) => (
              <PlayCard key={p.id} play={p} />
            ))}
          </section>
          {coming.length > 0 && (
            <section aria-label="Coming soon">
              <h2 className="mb-3 text-[13px] font-medium text-muted">Coming soon</h2>
              <div className="grid gap-3 lg:grid-cols-2">
                {coming.map((p) => (
                  <PlayCard key={p.id} play={p} />
                ))}
              </div>
            </section>
          )}
        </div>
      )}
    </>
  );
}
