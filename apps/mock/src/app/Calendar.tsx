import { useState } from "react";
import { Link } from "react-router";
import { ChevronLeft, ChevronRight, Plus } from "lucide-react";
import { cn } from "../components/ui";
import type { Item } from "./content";
import { TODAY, type PieceState } from "./pieces";
import { Card } from "./ui";

// Content as a month: every item on its day. A + on a day to come starts something for that day; the owner's own
// item opens to change, a draft that waits opens to its approval.

const chip: Record<PieceState, string> = {
  waiting: "bg-accent-soft text-accent",
  writing: "bg-info-soft text-info",
  planned: "bg-hover text-fg",
  published: "bg-good-soft text-good",
};

const iso = (y: number, m: number, d: number) => `${y}-${String(m + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`;

export default function Calendar({
  items,
  onWrite,
  onOpen,
}: {
  items: Item[];
  onWrite: (date: string) => void;
  onOpen: (item: Item) => void;
}) {
  const [y0, m0] = TODAY.split("-").map(Number);
  const [month, setMonth] = useState({ y: y0, m: m0 - 1 });

  const first = new Date(Date.UTC(month.y, month.m, 1));
  const lead = (first.getUTCDay() + 6) % 7; // Monday first
  const days = new Date(Date.UTC(month.y, month.m + 1, 0)).getUTCDate();
  const cells = Math.ceil((lead + days) / 7) * 7;
  const name = first.toLocaleDateString("en-US", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });
  const go = (by: number) =>
    setMonth(({ y, m }) => {
      const d = new Date(Date.UTC(y, m + by, 1));
      return { y: d.getUTCFullYear(), m: d.getUTCMonth() };
    });
  const arrow = "grid size-8 place-items-center rounded-lg text-muted hover:bg-hover hover:text-fg";

  return (
    <Card>
      <div className="flex items-center gap-1 border-b border-line px-3 py-2">
        <button onClick={() => go(-1)} aria-label="Previous month" className={arrow}>
          <ChevronLeft size={16} aria-hidden />
        </button>
        <h2 className="min-w-36 text-center text-[14px] font-medium">{name}</h2>
        <button onClick={() => go(1)} aria-label="Next month" className={arrow}>
          <ChevronRight size={16} aria-hidden />
        </button>
      </div>
      <div className="overflow-x-auto">
        <div className="min-w-[720px]">
          <div className="grid grid-cols-7 border-b border-line text-[12.5px] text-muted">
            {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((d) => (
              <span key={d} className="px-3 py-2">
                {d}
              </span>
            ))}
          </div>
          <div className="grid grid-cols-7">
            {Array.from({ length: cells }, (_, i) => {
              const n = i - lead + 1;
              const inMonth = n >= 1 && n <= days;
              const day = iso(month.y, month.m, n);
              const here = inMonth ? items.filter((x) => x.date === day) : [];
              return (
                <div
                  key={i}
                  className={cn("group min-h-[104px] border-b border-line p-1.5 [&:not(:nth-child(7n))]:border-r", !inMonth && "bg-bg")}
                >
                  {inMonth && (
                    <>
                      <div className="flex items-center justify-between px-1">
                        <span
                          className={cn(
                            "num text-[12.5px] text-muted",
                            day === TODAY && "grid size-5 place-items-center rounded-full bg-ink text-on-ink",
                          )}
                        >
                          {n}
                        </span>
                        {day >= TODAY && (
                          <button
                            onClick={() => onWrite(day)}
                            aria-label={`Write something for ${day}`}
                            className="grid size-5 place-items-center rounded text-subtle opacity-0 group-hover:opacity-100 hover:bg-hover hover:text-fg focus-visible:opacity-100"
                          >
                            <Plus size={13} aria-hidden />
                          </button>
                        )}
                      </div>
                      <ul className="mt-1 space-y-1">
                        {here.map((x) => {
                          const cls = cn("block w-full truncate rounded px-1.5 py-1 text-left text-[12px] leading-tight", chip[x.state]);
                          const label = x.on?.length ? `${x.title} · ${x.on.join(", ")}` : x.title;
                          return (
                            <li key={x.id}>
                              {x.approve ? (
                                <Link to={x.approve} title={label} className={cls}>
                                  {x.title}
                                </Link>
                              ) : x.mine ? (
                                <button title={label} className={cls} onClick={() => onOpen(x)}>
                                  {x.title}
                                </button>
                              ) : (
                                <span title={label} className={cls}>
                                  {x.title}
                                </span>
                              )}
                            </li>
                          );
                        })}
                      </ul>
                    </>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </Card>
  );
}
