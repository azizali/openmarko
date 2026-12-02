import { Link, useParams } from "react-router";
import { Check, ChevronRight, Star } from "lucide-react";
import { cn } from "../components/ui";
import { ask } from "./chat";
import { gaps, rivals } from "./data";
import { Page } from "./Page";
import { useStore } from "./store";
import { Button, Card, channelMeta } from "./ui";

const channels = ["maps", "search", "ai"] as const;

export default function Competitors() {
  const { id } = useParams();
  const rival = rivals.find((r) => r.id === id);
  return rival ? <Rival r={rival} /> : <List />;
}

function List() {
  return (
    <Page title="Competitors">
      <Card className="divide-y divide-line">
        {rivals.map((r) => {
          const behind = r.facts.filter((f) => f.behind).length;
          return (
            <Link key={r.id} to={`/next/competitors/${r.id}`} className="flex items-center gap-3 p-4 hover:bg-hover">
              <span className="min-w-0 flex-1">
                <span className="block truncate font-medium">{r.name}</span>
                <span className="mt-1 flex flex-wrap gap-x-3 gap-y-1 text-[12.5px] text-muted">
                  {channels.map((c) => {
                    const m = channelMeta[c];
                    return (
                      <span key={c} className="num inline-flex items-center gap-1">
                        <m.icon size={12} style={{ color: m.color }} aria-hidden />
                        Ahead on {r.beats[c]}
                      </span>
                    );
                  })}
                </span>
              </span>
              <span className={cn("num shrink-0 text-[13px]", behind ? "text-fg" : "text-muted")}>
                {behind ? `${behind} gaps` : "No gaps"}
              </span>
              <ChevronRight size={16} className="shrink-0 text-subtle" aria-hidden />
            </Link>
          );
        })}
      </Card>
    </Page>
  );
}

function Rival({ r }: { r: (typeof rivals)[number] }) {
  const { gapState } = useStore();
  const behind = r.facts.filter((f) => f.behind);
  const ahead = r.facts.filter((f) => !f.behind);
  return (
    <Page title={r.name} back={{ to: "/next/competitors", label: "Competitors" }}>
      <p className="-mt-4 mb-6 flex items-center gap-1.5 text-[13.5px] text-muted">
        <Star size={13} className="fill-current text-warn" aria-hidden />
        <span className="num">
          {r.rating} stars, {r.reviews} reviews
        </span>
      </p>

      <div className="grid grid-cols-3 gap-3">
        {channels.map((c) => {
          const m = channelMeta[c];
          return (
            <Card key={c} className="p-3.5">
              <p className="flex items-center gap-1.5 text-[12.5px] text-muted">
                <m.icon size={13} style={{ color: m.color }} aria-hidden />
                {m.label}
              </p>
              <p className="num mt-1 text-[22px] font-medium leading-none">{r.beats[c]}</p>
              <p className="mt-1 text-[12px] text-muted">{c === "ai" ? "questions" : "keywords"} ahead</p>
            </Card>
          );
        })}
      </div>

      <h2 className="mb-3 mt-8 text-[17px] font-medium">They have, you don't</h2>
      <Card className="divide-y divide-line">
        {behind.map((f) => {
          const gap = gaps.find((g) => g.id === f.gap);
          const st = gap ? gapState[gap.id] : undefined;
          return (
            <div key={f.label} className="flex flex-wrap items-center gap-x-4 gap-y-2 p-4">
              <span className="min-w-0 flex-1">
                <span className="block text-[14px]">{f.label}</span>
                <span className="num text-[13px] text-muted">
                  Them <span className="font-medium text-fg">{f.them}</span>, you {f.you}
                </span>
              </span>
              {st === "done" || st === "approved" ? (
                <span className="inline-flex items-center gap-1 text-[13px] text-good">
                  <Check size={14} aria-hidden /> Fixing
                </span>
              ) : st === "draft" ? (
                <Link
                  to="/next"
                  className="inline-flex h-8 items-center rounded-lg bg-ink px-3 text-[13px] font-medium text-on-ink hover:opacity-90"
                >
                  Review fix
                </Link>
              ) : (
                <Button tone="line" size="sm" onClick={() => ask("What should I do this week?")}>
                  How to
                </Button>
              )}
            </div>
          );
        })}
      </Card>

      {ahead.length > 0 && (
        <>
          <h2 className="mb-3 mt-8 text-[17px] font-medium">Where you're ahead</h2>
          <Card className="divide-y divide-line">
            {ahead.map((f) => (
              <div key={f.label} className="flex items-center gap-3 p-4 text-[14px]">
                <span className="flex-1">{f.label}</span>
                <span className="num text-[13px] text-muted">
                  You <span className="font-medium text-fg">{f.you}</span>, them {f.them}
                </span>
              </div>
            ))}
          </Card>
        </>
      )}
    </Page>
  );
}
