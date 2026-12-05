import { useState } from "react";
import { Link } from "react-router";
import { ChevronLeft, ChevronRight, Plus } from "lucide-react";
import { Modal, Textarea, cn } from "../components/ui";
import { TODAY, dates, pieces, platforms, type PieceState } from "./pieces";
import { set, stateOf, useStore } from "./store";
import { Button, Card } from "./ui";

// The content calendar: one month, every piece on its day. The owner writes a post of their own here (text, the
// platforms it goes to, the day), and it sits among the written pieces.

type Item = {
  id: string;
  title: string;
  date: string;
  state: PieceState;
  /** Where it goes, for a post. */
  on?: string[];
  /** The approval page, for a draft that waits. */
  to?: string;
  /** The owner's own post: opens to edit. */
  mine?: boolean;
};

const chip: Record<PieceState, string> = {
  waiting: "bg-accent-soft text-accent",
  writing: "bg-info-soft text-info",
  planned: "bg-hover text-fg",
  published: "bg-good-soft text-good",
};

const iso = (y: number, m: number, d: number) =>
  `${y}-${String(m + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`;

const sample =
  "Heating tip: change your furnace filter every 3 months. A clogged one makes it work harder and costs you more. Questions? Call us.";

export default function Calendar() {
  const s = useStore();
  const [y0, m0] = TODAY.split("-").map(Number);
  const [month, setMonth] = useState({ y: y0, m: m0 - 1 });
  const [edit, setEdit] = useState<{
    id?: string;
    text: string;
    on: string[];
    date: string;
  } | null>(null);

  const items: Item[] = [
    ...s.asked.map((a, i) => ({
      id: `asked-${i}`,
      title: a.title,
      date: "2026-12-05",
      state: "writing" as const,
    })),
    ...pieces
      .filter((p) => !p.approval || stateOf(s, p.approval) !== "skipped")
      .map((p): Item => {
        const done = p.approval && stateOf(s, p.approval) === "done";
        return {
          id: p.id,
          title: p.title,
          date: done ? TODAY : dates[p.id],
          state: done ? "published" : p.state,
          on: p.on ? [p.on] : undefined,
          to:
            p.state === "waiting" && !done
              ? `/approve/${p.approval}`
              : undefined,
        };
      }),
    ...s.posts.map((p) => ({
      id: p.id,
      title: p.text,
      date: p.date,
      state: p.date < TODAY ? ("published" as const) : ("planned" as const),
      on: p.on,
      mine: true,
    })),
  ];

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

  const save = () => {
    if (!edit || !edit.text.trim() || !edit.on.length) return;
    const post = {
      id: edit.id ?? `post-${Date.now()}`,
      text: edit.text.trim(),
      on: edit.on,
      date: edit.date,
    };
    set({
      posts: edit.id
        ? s.posts.map((p) => (p.id === edit.id ? post : p))
        : [...s.posts, post],
    });
    setEdit(null);
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1">
          <button
            onClick={() => go(-1)}
            aria-label="Previous month"
            className="grid size-8 place-items-center rounded-lg text-muted hover:bg-hover hover:text-fg"
          >
            <ChevronLeft size={16} aria-hidden />
          </button>
          <h2 className="min-w-36 text-center font-serif text-[20px]">
            {name}
          </h2>
          <button
            onClick={() => go(1)}
            aria-label="Next month"
            className="grid size-8 place-items-center rounded-lg text-muted hover:bg-hover hover:text-fg"
          >
            <ChevronRight size={16} aria-hidden />
          </button>
        </div>
        <Button
          tone="ink"
          onClick={() =>
            setEdit({ text: "", on: ["Google profile"], date: TODAY })
          }
        >
          <Plus size={15} aria-hidden />
          Write a post
        </Button>
      </div>

      <Card>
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
                    className={cn(
                      "group min-h-[104px] border-r border-b border-line p-1.5 [&:nth-child(7n)]:border-r-0",
                      !inMonth && "bg-hover/50",
                    )}
                  >
                    {inMonth && (
                      <>
                        <div className="flex items-center justify-between px-1">
                          <span
                            className={cn(
                              "num text-[12.5px] text-muted",
                              day === TODAY &&
                                "grid size-5 place-items-center rounded-full bg-ink text-on-ink",
                            )}
                          >
                            {n}
                          </span>
                          {day >= TODAY && (
                            <button
                              onClick={() =>
                                setEdit({
                                  text: "",
                                  on: ["Google profile"],
                                  date: day,
                                })
                              }
                              aria-label={`Write a post for ${day}`}
                              className="grid size-5 place-items-center rounded text-subtle opacity-0 group-hover:opacity-100 hover:bg-hover hover:text-fg focus-visible:opacity-100"
                            >
                              <Plus size={13} aria-hidden />
                            </button>
                          )}
                        </div>
                        <ul className="mt-1 space-y-1">
                          {here.map((x) => {
                            const cls = cn(
                              "block w-full truncate rounded px-1.5 py-1 text-left text-[12px] leading-tight",
                              chip[x.state],
                            );
                            const label = x.on?.length
                              ? `${x.title} · ${x.on.join(", ")}`
                              : x.title;
                            return (
                              <li key={x.id}>
                                {x.mine ? (
                                  <button
                                    title={label}
                                    className={cls}
                                    onClick={() => {
                                      const p = s.posts.find(
                                        (p) => p.id === x.id,
                                      )!;
                                      setEdit({ ...p });
                                    }}
                                  >
                                    {x.title}
                                  </button>
                                ) : x.to ? (
                                  <Link to={x.to} title={label} className={cls}>
                                    {x.title}
                                  </Link>
                                ) : (
                                  <span
                                    title={label}
                                    className={cn(cls, "cursor-default")}
                                  >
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

      <p className="flex flex-wrap gap-x-4 gap-y-1 px-1 text-[12.5px] text-muted">
        <span>Orange: waits for your yes</span>
        <span>Blue: being written</span>
        <span>Grey: planned</span>
        <span>Green: published</span>
      </p>

      <Modal
        open={!!edit}
        onClose={() => setEdit(null)}
        title={edit?.id ? "Your post" : "Write a post"}
        footer={
          edit && (
            <>
              {edit.id && (
                <Button
                  tone="ghost"
                  className="mr-auto"
                  onClick={() => {
                    set({ posts: s.posts.filter((p) => p.id !== edit.id) });
                    setEdit(null);
                  }}
                >
                  Delete
                </Button>
              )}
              <Button tone="ghost" onClick={() => setEdit(null)}>
                Cancel
              </Button>
              <Button
                tone="ink"
                onClick={save}
                disabled={!edit.text.trim() || !edit.on.length}
              >
                {edit.id ? "Save" : "Schedule"}
              </Button>
            </>
          )
        }
      >
        {edit && (
          <div className="space-y-4">
            <div>
              <Textarea
                rows={5}
                aria-label="What the post says"
                placeholder="What do you want to say?"
                value={edit.text}
                onChange={(e) => setEdit({ ...edit, text: e.target.value })}
              />
              <button
                onClick={() => setEdit({ ...edit, text: sample })}
                className="mt-1.5 text-[13px] text-muted underline decoration-line-strong underline-offset-4 hover:text-fg"
              >
                Write it for me
              </button>
            </div>
            <fieldset>
              <legend className="mb-1.5 text-[13px] text-muted">
                Post it on
              </legend>
              <div className="flex flex-wrap gap-x-5 gap-y-2">
                {platforms.map((pl) => {
                  const off = pl !== "Google profile" && !s.connected.fb;
                  return (
                    <label
                      key={pl}
                      className={cn(
                        "flex items-center gap-2 text-[14px]",
                        off && "text-subtle",
                      )}
                    >
                      <input
                        type="checkbox"
                        className="size-4 accent-[var(--ink)]"
                        disabled={off}
                        checked={edit.on.includes(pl)}
                        onChange={(e) =>
                          setEdit({
                            ...edit,
                            on: e.target.checked
                              ? [...edit.on, pl]
                              : edit.on.filter((x) => x !== pl),
                          })
                        }
                      />
                      {pl}
                    </label>
                  );
                })}
              </div>
              {!s.connected.fb && (
                <button
                  onClick={() =>
                    set({ connected: { ...s.connected, fb: true } })
                  }
                  className="mt-2 text-[13px] text-muted underline decoration-line-strong underline-offset-4 hover:text-fg"
                >
                  Connect Facebook and Instagram
                </button>
              )}
            </fieldset>
            <label className="block">
              <span className="mb-1.5 block text-[13px] text-muted">Day</span>
              <input
                type="date"
                min={TODAY}
                value={edit.date}
                onChange={(e) =>
                  setEdit({ ...edit, date: e.target.value || TODAY })
                }
                className="h-9 rounded-lg border border-line bg-surface px-3 text-[14px] outline-none focus:border-line-strong"
              />
            </label>
          </div>
        )}
      </Modal>
    </div>
  );
}
