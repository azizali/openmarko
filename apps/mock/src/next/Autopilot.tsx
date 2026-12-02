import { taskKinds, type Mode } from "./data";
import { set, useStore } from "./store";
import { Card, ModeSwitch } from "./ui";
import { Page } from "./Page";

const groups = [
  { title: "Goes live on its own", ids: ["post", "review_reply", "tracking"] },
  { title: "Waits for your approval", ids: ["review_ask", "category", "description", "page", "faq"] },
  { title: "Needs you", ids: ["listing", "link"] },
];

/** Each kind of task with what Marko does with it; the defaults come from the task's risk. */
export function AutopilotList() {
  const { modes } = useStore();
  const setMode = (id: string, m: Mode) => set((s) => ({ modes: { ...s.modes, [id]: m } }));
  return (
    <div className="space-y-5">
      {groups.map((g) => (
        <div key={g.title}>
          <h2 className="mb-2 text-[13px] font-medium text-muted">{g.title}</h2>
          <Card className="divide-y divide-line">
            {g.ids.map((id) => {
              const t = taskKinds.find((k) => k.id === id)!;
              return (
                <div key={id} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 px-4 py-3">
                  <span className="text-[14px]">{t.label}</span>
                  <ModeSwitch value={modes[t.id]} manual={t.manual} onChange={(m) => setMode(t.id, m)} />
                </div>
              );
            })}
          </Card>
        </div>
      ))}
    </div>
  );
}

export default function Autopilot() {
  return (
    <Page title="Autopilot">
      <AutopilotList />
    </Page>
  );
}
