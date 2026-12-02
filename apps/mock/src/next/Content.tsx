import { useState } from "react";
import { Check, Sparkles, Zap } from "lucide-react";
import { cn } from "../components/ui";
import { calendar, type ContentItem } from "./data";
import { Page } from "./Page";
import { Button, Card } from "./ui";

const kinds = ["All", "Google post", "Article", "FAQ", "Offer"] as const;

export default function Content() {
  const [kind, setKind] = useState<(typeof kinds)[number]>("All");
  const [state, setState] = useState<Record<string, ContentItem["state"]>>({});

  return (
    <Page
      title="Content"
      aside={
        <Button tone="ink" size="sm">
          Plan January
        </Button>
      }
    >
      <div className="-mx-4 mb-5 flex gap-2 overflow-x-auto px-4 [scrollbar-width:none] sm:mx-0 sm:px-0">
        {kinds.map((k) => (
          <button
            key={k}
            onClick={() => setKind(k)}
            className={cn(
              "h-8 shrink-0 rounded-full border px-3 text-[13px]",
              kind === k ? "border-ink bg-ink text-on-ink" : "border-line text-muted hover:bg-hover hover:text-fg",
            )}
          >
            {k}
          </button>
        ))}
      </div>

      <div className="space-y-6">
        {calendar.map((w) => {
          const items = w.items.filter((i) => kind === "All" || i.kind === kind);
          if (!items.length) return null;
          return (
            <section key={w.week}>
              <h2 className="mb-2 text-[13px] font-medium text-muted">{w.week}</h2>
              <Card className="divide-y divide-line">
                {items.map((i) => {
                  const s = state[i.id] ?? i.state;
                  return (
                    <div key={i.id} className="flex items-center gap-3 p-3.5 sm:p-4">
                      <span className="w-10 shrink-0 text-center">
                        <span className="block text-[11.5px] text-muted">{i.day}</span>
                        <span className="num block text-[15px] font-medium">{i.date.split(" ")[1]}</span>
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[14px]">{i.title}</span>
                        <span className="text-[12.5px] text-muted">{i.kind}</span>
                      </span>
                      {s === "draft" ? (
                        <Button tone="ink" size="sm" onClick={() => setState({ ...state, [i.id]: "scheduled" })}>
                          Approve
                        </Button>
                      ) : s === "scheduled" ? (
                        <span className="inline-flex shrink-0 items-center gap-1 text-[12.5px] text-muted">
                          <Zap size={12} aria-hidden /> Scheduled
                        </span>
                      ) : (
                        <span className="inline-flex shrink-0 items-center gap-1 text-[12.5px] text-good">
                          <Check size={13} aria-hidden /> Live
                        </span>
                      )}
                    </div>
                  );
                })}
              </Card>
            </section>
          );
        })}
      </div>

      <p className="mt-6 flex items-center gap-1.5 text-[13px] text-muted">
        <Sparkles size={13} className="text-muted" aria-hidden />
        Topics come from your keywords and what competitors post.
      </p>
    </Page>
  );
}
