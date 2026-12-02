import { useState } from "react";
import { Link } from "react-router";
import { Check, MessageCircle, Plug, Sparkles, Zap } from "lucide-react";
import { cn } from "../components/ui";
import { ask } from "./chat";
import { calendar, gaps, integrations, mapsTrend, rivalTrend, type Gap } from "./data";
import { set, useStore } from "./store";
import { Button, Card, Moves, Trend, VersusBar } from "./ui";

const steps: Record<string, string[]> = {
  photos: ["Take 10 photos: front door, waiting room, team, a treatment room.", "We'll post them to your Google profile."],
  listings: ["Claim your free profile on each site.", "Use the same name, address and phone as Google."],
};

/** One thing a competitor has and you don't, with the fix and where it stands. */
export function GapCard({ gap, compact }: { gap: Gap; compact?: boolean }) {
  const { gapState } = useStore();
  const state = gapState[gap.id];
  const [open, setOpen] = useState(false);
  const setState = (v: "approved" | "skipped") => set((s) => ({ gapState: { ...s.gapState, [gap.id]: v } }));
  if (state === "skipped") return null;

  return (
    <div className={cn("rounded-xl border border-line bg-surface p-4", compact && "p-3")}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="font-medium">{gap.title}</h3>
          {!compact && (
            <div className="mt-1">
              <Moves channels={gap.channels} />
            </div>
          )}
        </div>
        {!compact && (
          <button
            onClick={() =>
              ask(gap.id === "reviews" || gap.id === "categories" ? "Why is Bright Smile ahead of me?" : "What should I do this week?")
            }
            className="grid size-8 shrink-0 place-items-center rounded-lg text-muted hover:bg-hover hover:text-fg"
            aria-label={`Ask about ${gap.title}`}
          >
            <MessageCircle size={16} />
          </button>
        )}
      </div>

      <div className="mt-3">
        <VersusBar you={gap.you} them={gap.them} leader={gap.leader} />
      </div>

      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-line pt-3">
        <p className="flex min-w-0 items-center gap-1.5 text-[13px]">
          {state === "done" || state === "approved" ? (
            <Check size={14} className="shrink-0 text-good" aria-hidden />
          ) : state === "draft" ? (
            <Sparkles size={14} className="shrink-0 text-muted" aria-hidden />
          ) : null}
          <span className={cn(state === "done" || state === "approved" ? "text-muted" : "text-fg")}>{gap.fix}</span>
        </p>
        {state === "draft" && (
          <Button tone="ink" size="sm" onClick={() => setOpen((o) => !o)}>
            {open ? "Close" : "Review"}
          </Button>
        )}
        {state === "you" && (
          <Button tone="line" size="sm" onClick={() => setOpen((o) => !o)}>
            {open ? "Close" : "How to"}
          </Button>
        )}
        {state === "done" && (
          <span className="inline-flex items-center gap-1 text-[12.5px] text-muted">
            <Zap size={12} aria-hidden /> Autopilot
          </span>
        )}
        {state === "approved" && <span className="text-[12.5px] text-good">Approved</span>}
      </div>

      {open && state === "draft" && (
        <div className="anim-fade mt-3 rounded-lg bg-bg p-3">
          {gap.draft ? (
            <p className="text-[13px] text-muted">{gap.draft}</p>
          ) : (
            <ul className="space-y-1 text-[13px] text-muted">
              {(gap.items ?? []).map((x) => (
                <li key={x} className="flex items-center gap-2">
                  <span className="size-1 rounded-full bg-muted" aria-hidden />
                  {x}
                </li>
              ))}
            </ul>
          )}
          <div className="mt-3 flex gap-2">
            <Button tone="ink" size="sm" onClick={() => setState("approved")}>
              Approve
            </Button>
            <Button tone="line" size="sm">
              Edit
            </Button>
            <Button size="sm" onClick={() => setState("skipped")}>
              Skip
            </Button>
          </div>
        </div>
      )}
      {open && state === "you" && (
        <div className="anim-fade mt-3 rounded-lg bg-bg p-3">
          <ol className="list-decimal space-y-1 pl-4 text-[13px] text-muted">
            {(steps[gap.id] ?? []).map((s) => (
              <li key={s}>{s}</li>
            ))}
          </ol>
          <Button tone="line" size="sm" className="mt-3" onClick={() => setState("approved")}>
            Mark done
          </Button>
        </div>
      )}
    </div>
  );
}

/** Three approvals that close the biggest gaps. */
function WeekPlan() {
  const { gapState } = useStore();
  const open = gaps.filter((g) => gapState[g.id] === "draft").slice(0, 3);
  if (!open.length) return <p className="text-[13px] text-muted">Nothing waiting. Autopilot has the rest.</p>;
  return (
    <ul className="divide-y divide-line">
      {open.map((g) => (
        <li key={g.id} className="flex items-center justify-between gap-3 py-2">
          <span className="min-w-0 text-[13px]">{g.fix}</span>
          <Button tone="ink" size="sm" onClick={() => set((s) => ({ gapState: { ...s.gapState, [g.id]: "approved" } }))}>
            Approve
          </Button>
        </li>
      ))}
    </ul>
  );
}

function PostDraft() {
  const [done, setDone] = useState(false);
  return (
    <div>
      <div className="rounded-lg bg-bg p-3 text-[13px]">
        <p className="font-medium">Straighter teeth, no metal</p>
        <p className="mt-1 text-muted">
          Invisalign at Maple &amp; Main: a free scan, a plan in one visit, and clear aligners you swap every two weeks. Book your scan on
          South Congress.
        </p>
      </div>
      <div className="mt-2 flex gap-2">
        {done ? (
          <span className="inline-flex items-center gap-1 text-[12.5px] text-good">
            <Check size={13} /> Scheduled for Thu, Dec 4
          </span>
        ) : (
          <>
            <Button tone="ink" size="sm" onClick={() => setDone(true)}>
              Schedule Thu
            </Button>
            <Button tone="line" size="sm">
              Edit
            </Button>
          </>
        )}
      </div>
    </div>
  );
}

const assistants = [
  { name: "ChatGPT", named: 1, of: 4 },
  { name: "Google AI Overview", named: 2, of: 4 },
  { name: "Perplexity", named: 0, of: 4 },
];

function AiTable() {
  return (
    <ul className="space-y-2">
      {assistants.map((a) => (
        <li key={a.name} className="flex items-center gap-3 text-[13px]">
          <span className="w-36 shrink-0 truncate">{a.name}</span>
          <span className="flex gap-1" aria-label={`${a.named} of ${a.of} answers name you`}>
            {Array.from({ length: a.of }, (_, i) => (
              <span key={i} className={cn("size-3 rounded-sm", i < a.named ? "bg-[var(--check-ai)]" : "bg-hover")} />
            ))}
          </span>
          <span className="num text-muted">
            {a.named}/{a.of}
          </span>
        </li>
      ))}
    </ul>
  );
}

/** The integrations not yet connected: one slim row on a page, a list in the chat. */
export function ConnectPrompt({ inline }: { inline?: boolean }) {
  const { connected } = useStore();
  const missing = integrations.filter((i) => !connected[i.id]);
  if (!missing.length) return null;
  const connect = (id: string) => set((s) => ({ connected: { ...s.connected, [id]: true } }));
  if (!inline)
    return (
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-xl border border-line bg-surface px-4 py-3">
        <p className="flex min-w-0 flex-1 basis-56 items-center gap-2 text-[13.5px]">
          <Plug size={15} className="shrink-0 text-muted" aria-hidden />
          {connected.gbp
            ? "Connect the rest to see which searches and visits come from your website."
            : "Connect Google to see clicks, calls and visits."}
        </p>
        <div className="flex flex-wrap gap-2">
          {missing.map((i) => (
            <Button key={i.id} tone="line" size="sm" onClick={() => connect(i.id)}>
              {i.short}
            </Button>
          ))}
        </div>
      </div>
    );
  return (
    <ul className="divide-y divide-line">
      {missing.map((i) => (
        <li key={i.id} className="flex items-center justify-between gap-3 py-2">
          <span className="min-w-0">
            <span className="block text-[13px] font-medium">{i.short}</span>
            <span className="block text-[12.5px] text-muted">{i.gives}</span>
          </span>
          <Button tone="line" size="sm" onClick={() => connect(i.id)}>
            Connect
          </Button>
        </li>
      ))}
    </ul>
  );
}

export function Widget({ id }: { id: string }) {
  const body =
    id === "gaps" ? (
      <div className="space-y-2">
        {gaps
          .filter((g) => ["reviews", "categories", "pages"].includes(g.id))
          .map((g) => (
            <GapCard key={g.id} gap={g} compact />
          ))}
      </div>
    ) : id === "week" ? (
      <WeekPlan />
    ) : id === "trend" ? (
      <Trend you={mapsTrend} them={rivalTrend} height={110} />
    ) : id === "post" ? (
      <PostDraft />
    ) : id === "ai" ? (
      <AiTable />
    ) : id === "connect" ? (
      <ConnectPrompt inline />
    ) : null;
  const link = id === "gaps" ? "/next/competitors/bright" : id === "post" ? "/next/content" : null;
  return (
    <Card className={cn("mt-2 p-3", id === "gaps" && "border-0 bg-transparent p-0")}>
      {body}
      {link && (
        <Link to={link} className="mt-2 block text-[12.5px] text-muted underline underline-offset-2 hover:text-fg">
          {id === "gaps" ? "Compare with Bright Smile" : "Open the calendar"}
        </Link>
      )}
    </Card>
  );
}

export const scheduledCount = calendar.flatMap((w) => w.items).filter((i) => i.state === "scheduled").length;
