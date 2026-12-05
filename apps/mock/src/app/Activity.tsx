import { useState } from "react";
import { Link, Navigate, useParams } from "react-router";
import { ChevronDown } from "lucide-react";
import { cn } from "../components/ui";
import { playbookById, runs, type Outcome, type Run } from "./data";
import { stateOf, useStore } from "./store";
import { ApproveList } from "./Approve";
import { useWaiting } from "./Shell";
import { Card, OutcomeTag, Page, PageTabs, StepList } from "./ui";

type Filter = "all" | Outcome;
const filters: { id: Filter; label: string }[] = [
  { id: "all", label: "Everything" },
  { id: "changed", label: "Changes made" },
  { id: "checked", label: "Checks" },
];

// One page for the work: what waits for a yes, and what is already done.
export default function Activity() {
  const { tab } = useParams();
  const waiting = useWaiting().length;
  if (tab !== "todo" && tab !== "done")
    return <Navigate replace to="/activity/todo" />;
  return (
    <Page title="Activity">
      <PageTabs
        tabs={[
          { to: "/activity/todo", label: "To approve", count: waiting },
          { to: "/activity/done", label: "Done" },
        ]}
      />
      {tab === "todo" ? <ApproveList /> : <Done />}
    </Page>
  );
}

function Done() {
  const s = useStore();
  const [filter, setFilter] = useState<Filter>("all");
  const [open, setOpen] = useState<string | null>(null);
  // A run that waited is done once its approval gets a yes. Until then it is on the other tab.
  const outcomeOf = (r: Run): Outcome =>
    r.approval && stateOf(s, r.approval) === "done" ? "changed" : r.outcome;
  const shown = runs.filter(
    (r) =>
      outcomeOf(r) !== "waiting" &&
      (filter === "all" || outcomeOf(r) === filter),
  );
  const days = [...new Set(shown.map((r) => r.day))];

  return (
    <>
      <div
        role="radiogroup"
        aria-label="Show"
        className="-mx-4 mb-5 flex gap-2 overflow-x-auto px-4 [scrollbar-width:none] sm:mx-0 sm:px-0"
      >
        {filters.map((f) => (
          <button
            key={f.id}
            role="radio"
            aria-checked={filter === f.id}
            onClick={() => setFilter(f.id)}
            className={cn(
              "h-8 shrink-0 rounded-full border px-3 text-[13px] transition-colors duration-150",
              filter === f.id
                ? "border-ink bg-ink font-medium text-on-ink"
                : "border-line bg-surface text-muted hover:border-line-strong hover:text-fg",
            )}
          >
            {f.label}
          </button>
        ))}
      </div>

      {shown.length === 0 && (
        <Card className="p-8 text-center text-muted">Nothing here yet.</Card>
      )}

      {days.map((day) => (
        <section key={day} className="mb-8">
          <h2 className="mb-3 text-[15px] font-medium">{day}</h2>
          <Card>
            <ul className="divide-y divide-line">
              {shown
                .filter((r) => r.day === day)
                .map((r) => {
                  const playbook = playbookById(r.playbook);
                  const isOpen = open === r.id;
                  const outcome = outcomeOf(r);
                  return (
                    <li key={r.id}>
                      <button
                        onClick={() => setOpen(isOpen ? null : r.id)}
                        aria-expanded={isOpen}
                        className="flex w-full items-start gap-3 px-5 py-3.5 text-left transition-colors duration-150 hover:bg-hover"
                      >
                        <span className="num w-16 shrink-0 pt-px text-[13px] text-muted">
                          {r.time}
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block">{r.result}</span>
                          <span className="mt-0.5 block text-[13px] text-muted">
                            {playbook.title}
                          </span>
                        </span>
                        <span className="hidden sm:block">
                          <OutcomeTag outcome={outcome} />
                        </span>
                        <ChevronDown
                          size={16}
                          className={cn(
                            "mt-0.5 shrink-0 text-subtle transition-transform duration-200",
                            isOpen && "rotate-180",
                          )}
                          aria-hidden
                        />
                      </button>
                      {isOpen && (
                        <div className="anim-fade border-t border-line bg-bg px-5 pt-5 pb-2 sm:pl-24">
                          <div className="mb-4 sm:hidden">
                            <OutcomeTag outcome={outcome} />
                          </div>
                          <StepList
                            when={playbook.when}
                            steps={playbook.steps}
                            found={r.found}
                            waiting={outcome === "waiting"}
                          />
                          <p className="pb-3 text-[13px]">
                            <Link
                              to={`/playbooks/${playbook.id}`}
                              className="text-muted underline decoration-line-strong underline-offset-4 hover:text-fg"
                            >
                              About this playbook
                            </Link>
                          </p>
                        </div>
                      )}
                    </li>
                  );
                })}
            </ul>
          </Card>
        </section>
      ))}
    </>
  );
}
