import { useState } from "react";
import { Link, Navigate, useParams } from "react-router";
import { Braces, ChevronRight } from "lucide-react";
import { groups, playbooks, recipe, runs, type Mode, type Playbook } from "./data";
import { set, useStore } from "./store";
import {
  Card,
  CardTitle,
  ModeSwitch,
  OutcomeTag,
  Page,
  StepList,
  modeLabel,
} from "./ui";

const setMode = (id: string, m: Mode) =>
  set((s) => ({ modes: { ...s.modes, [id]: m } }));

/** Settings → Playbooks: every playbook, and how each one acts. */
export function PlaybookList() {
  const { modes } = useStore();
  const count = (m: Mode) => playbooks.filter((p) => modes[p.id] === m).length;

  return (
    <>
      <p className="text-muted">
        {`A playbook is one job done for your business on a schedule. ${count("auto")} run on their own, ${count("ask")} ask you first, ${count("off")} ${count("off") === 1 ? "is" : "are"} off.`}
      </p>
      {groups.map((g) => (
        <section key={g} className="pt-2">
          <h2 className="mb-3 text-[15px] font-medium">{g}</h2>
          <Card>
            <ul className="divide-y divide-line">
              {playbooks
                .filter((p) => p.group === g)
                .map((p) => (
                  <li
                    key={p.id}
                    className="flex flex-col gap-3 px-5 py-4 md:flex-row md:items-center md:gap-5"
                  >
                    <Link
                      to={`/playbooks/${p.id}`}
                      className="group min-w-0 flex-1"
                    >
                      <span className="flex items-center gap-1 font-medium group-hover:underline group-hover:underline-offset-4">
                        {p.title}
                        <ChevronRight
                          size={14}
                          className="shrink-0 text-subtle"
                          aria-hidden
                        />
                      </span>
                      <span className="mt-0.5 block text-[13px] text-muted">
                        {modes[p.id] === "off"
                          ? "Off"
                          : `${p.every} · ${p.last}`}
                      </span>
                    </Link>
                    <ModeSwitch
                      playbook={p}
                      value={modes[p.id]}
                      onChange={(m) => setMode(p.id, m)}
                    />
                  </li>
                ))}
            </ul>
          </Card>
        </section>
      ))}
    </>
  );
}

export function PlaybookOne() {
  const { id } = useParams();
  const { modes } = useStore();
  const [json, setJson] = useState(false);
  const p = playbooks.find((x) => x.id === id);
  if (!p) return <Navigate replace to="/settings/playbooks" />;
  const mode = modes[p.id];
  const mine = runs.filter((r) => r.playbook === p.id);

  return (
    <Page
      title={p.title}
      sub={p.what}
      back={{ to: "/settings/playbooks", label: "Playbooks" }}
      wide
    >
      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="space-y-4">
          <Card>
            <CardTitle
              right={
                <button
                  onClick={() => setJson(!json)}
                  aria-pressed={json}
                  className="inline-flex items-center gap-1.5 text-[13px] text-muted hover:text-fg"
                >
                  <Braces size={14} aria-hidden />
                  {json ? "Show as steps" : "Show the recipe"}
                </button>
              }
            >
              What it does each time
            </CardTitle>
            {json ? (
              <pre className="num overflow-x-auto p-5 font-mono text-[12.5px] leading-[1.6]">
                {JSON.stringify(recipe(p), null, 2)}
              </pre>
            ) : (
              <div className="px-5 pt-5 pb-1">
                <StepList when={p.when} steps={p.steps} />
              </div>
            )}
          </Card>

          <Card>
            <CardTitle>Recent runs</CardTitle>
            {mine.length === 0 ? (
              <p className="p-5 text-muted">
                {mode === "off"
                  ? "This playbook is off, so it hasn't run."
                  : `Last run: ${p.last.toLowerCase()}.`}
              </p>
            ) : (
              <ul className="divide-y divide-line">
                {mine.map((r) => (
                  <li
                    key={r.id}
                    className="flex flex-wrap items-baseline gap-x-4 gap-y-1 px-5 py-3"
                  >
                    <span className="w-36 shrink-0 text-[13px] text-muted">
                      {r.day}, {r.time}
                    </span>
                    <span className="min-w-0 flex-1 basis-56">{r.result}</span>
                    <OutcomeTag outcome={r.outcome} />
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>

        <div className="space-y-4 lg:sticky lg:top-6">
          <Card className="p-5">
            <p className="mb-2 text-[12.5px] font-medium text-muted">
              How it acts
            </p>
            <ModeSwitch
              playbook={p}
              value={mode}
              onChange={(m) => setMode(p.id, m)}
            />
            <p className="mt-3 text-[13px] text-muted">{explain(p, mode)}</p>
          </Card>
          <Card>
            <dl className="divide-y divide-line text-[13.5px]">
              {[
                ["Runs", p.every],
                ["Next run", mode === "off" ? "Not scheduled" : p.next],
                ["Last time", p.last],
                [
                  "Made so far",
                  `${p.made} ${p.made === 1 ? "change" : "changes"}`,
                ],
                ["Reads", "Your services, areas, keywords and competitors"],
              ].map(([k, v]) => (
                <div key={k} className="flex justify-between gap-4 px-5 py-2.5">
                  <dt className="shrink-0 text-muted">{k}</dt>
                  <dd className="text-right">{v}</dd>
                </div>
              ))}
            </dl>
          </Card>
          {p.needs && (
            <Card className="p-5">
              <p className="font-medium">Works better with {p.needs}</p>
              <p className="mt-1 text-[13px] text-muted">
                Without it, a drop is noticed at the weekly check instead of the
                next day.
              </p>
              <Link
                to="/settings/connections"
                className="mt-2 inline-block text-[13px] underline decoration-line-strong underline-offset-4"
              >
                Connect it in Settings
              </Link>
            </Card>
          )}
        </div>
      </div>
    </Page>
  );
}

function explain(p: Playbook, mode: Mode) {
  if (mode === "off")
    return "It doesn't run. Nothing is checked, written or changed.";
  if (p.byHand)
    return "This work is yours to do, so it tells you exactly what's needed and waits.";
  if (mode === "auto")
    return "It does the whole job and tells you afterwards in Activity. Every change can be undone.";
  return `It does the research and the writing, then waits in To approve. Nothing goes out until you say yes. Choose “${modeLabel.auto}” to skip the wait.`;
}
