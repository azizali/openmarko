import { useState } from "react";
import { Link } from "react-router";
import { cn } from "../components/ui";
import { approvals, playbookById } from "./data";
import { reviewTotals, reviews, type Review } from "./rivals";
import { set, stateOf, useStore } from "./store";
import { Button, Card, CardTitle, Page, Stars, modeLabel } from "./ui";

type Filter = "all" | "todo" | "replied" | "low";

// Where a review stands: its reply is on Google, one is written and waits, or there is none.
function useReplies() {
  const s = useStore();
  return (r: Review) => {
    const a = approvals.find((x) => x.id === r.approval);
    const draft = a?.kind === "reply" ? a.reply : r.draft;
    const posted =
      s.replies[r.id] ??
      r.reply ??
      (a && stateOf(s, a.id) === "done" ? draft : undefined);
    return { posted, draft: posted ? undefined : draft };
  };
}

export default function Reviews() {
  const s = useStore();
  const of = useReplies();
  const [filter, setFilter] = useState<Filter>("all");
  const todo = reviews.filter((r) => !of(r).posted);
  const filters: { id: Filter; label: string; n?: number }[] = [
    { id: "all", label: "All" },
    { id: "todo", label: "Needs a reply", n: todo.length },
    { id: "replied", label: "Replied" },
    { id: "low", label: "3 stars and under" },
  ];
  const shown = reviews.filter((r) =>
    filter === "todo"
      ? !of(r).posted
      : filter === "replied"
        ? !!of(r).posted
        : filter === "low"
          ? r.stars <= 3
          : true,
  );
  const replies = playbookById("review-replies");
  const asks = playbookById("ask-reviews");
  const max = Math.max(...reviewTotals.spread);

  return (
    <Page wide title="Reviews">
      <div className="grid items-start gap-4 lg:grid-cols-[320px_minmax(0,1fr)]">
        <div className="space-y-4 lg:sticky lg:top-6">
          <Card className="p-5">
            <p className="flex items-end gap-3">
              <span className="num font-serif text-[44px] leading-none tracking-[-0.02em]">
                {reviewTotals.rating}
              </span>
              <span className="pb-1">
                <Stars n={5} size={15} />
                <span className="mt-1 block text-[13px] text-muted">
                  {reviewTotals.count} reviews on Google
                </span>
              </span>
            </p>
            <ul className="mt-5 space-y-1.5">
              {reviewTotals.spread.map((n, i) => (
                <li key={i} className="flex items-center gap-3 text-[13px]">
                  <span className="num w-12 text-muted">
                    {5 - i} {i === 4 ? "star" : "stars"}
                  </span>
                  <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-line">
                    <span
                      className="block h-full rounded-full bg-warn"
                      style={{ width: `${Math.max((n / max) * 100, 1.5)}%` }}
                    />
                  </span>
                  <span className="num w-8 text-right">{n}</span>
                </li>
              ))}
            </ul>
            <p className="mt-5 border-t border-line pt-4 text-[13.5px]">
              <span className="num font-medium">{reviewTotals.fresh}</span> new
              this month.{" "}
              <Link
                to="/tracking/competitors"
                className="text-muted underline decoration-line-strong underline-offset-4 hover:text-fg"
              >
                Sound Comfort got 27
              </Link>
            </p>
          </Card>

          <AskLink />

          <Card>
            <ul className="divide-y divide-line">
              {[replies, asks].map((p) => (
                <li key={p.id}>
                  <Link
                    to={`/playbooks/${p.id}`}
                    className="flex items-center justify-between gap-4 px-5 py-3.5 hover:bg-hover"
                  >
                    <span className="font-medium">{p.title}</span>
                    <span
                      className={cn(
                        "shrink-0 text-[13px]",
                        s.modes[p.id] === "off" ? "text-muted" : "text-good",
                      )}
                    >
                      {modeLabel[s.modes[p.id]]}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </Card>
        </div>

        <div>
          <div
            role="radiogroup"
            aria-label="Show"
            className="-mx-4 mb-4 flex gap-2 overflow-x-auto px-4 [scrollbar-width:none] sm:mx-0 sm:px-0"
          >
            {filters.map((f) => (
              <button
                key={f.id}
                role="radio"
                aria-checked={filter === f.id}
                onClick={() => setFilter(f.id)}
                className={cn(
                  "flex h-8 shrink-0 items-center gap-1.5 rounded-full border px-3 text-[13px] transition-colors duration-150",
                  filter === f.id
                    ? "border-ink bg-ink font-medium text-on-ink"
                    : "border-line bg-surface text-muted hover:border-line-strong hover:text-fg",
                )}
              >
                {f.label}
                {!!f.n && <span className="num">{f.n}</span>}
              </button>
            ))}
          </div>

          {shown.length === 0 ? (
            <Card className="p-8 text-center text-muted">
              Every review has a reply.
            </Card>
          ) : (
            <Card>
              <ul className="divide-y divide-line">
                {shown.map((r) => (
                  <One key={r.id} r={r} {...of(r)} />
                ))}
              </ul>
            </Card>
          )}
        </div>
      </div>
    </Page>
  );
}

function One({
  r,
  posted,
  draft,
}: {
  r: Review;
  posted?: string;
  draft?: string;
}) {
  // Editing a posted reply, or writing one where there is none.
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState(posted ?? draft ?? "");
  const open = editing || (!posted && draft !== undefined);

  const post = () => {
    if (!text.trim()) return;
    set((s) => ({
      replies: { ...s.replies, [r.id]: text.trim() },
      approvals: r.approval
        ? { ...s.approvals, [r.approval]: "done" }
        : s.approvals,
    }));
    setEditing(false);
  };
  const write = () => {
    setText(
      `${r.name.split(" ")[0]}, I'm sorry. You should have had a call back the same day. I'd like to make it right: call me directly at (253) 555-0142. — Dana, owner`,
    );
    setEditing(true);
  };

  return (
    <li className="p-5">
      <p className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <span className="font-medium">{r.name}</span>
        <Stars n={r.stars} />
        <span className="text-[13px] text-muted">{r.when}</span>
      </p>
      {r.text ? (
        <p className="mt-2 max-w-[65ch] leading-[1.6]">{r.text}</p>
      ) : (
        <p className="mt-2 text-[13.5px] text-muted">A rating with no words.</p>
      )}

      {open ? (
        <div className="mt-4 max-w-[65ch]">
          <label
            htmlFor={`reply-${r.id}`}
            className={cn(
              "mb-1.5 block text-[12.5px] font-medium",
              posted ? "text-muted" : "text-accent",
            )}
          >
            {posted
              ? "Your reply on Google"
              : "A reply is written. Change anything, then post it."}
          </label>
          <textarea
            id={`reply-${r.id}`}
            value={text}
            onChange={(e) => setText(e.target.value)}
            rows={5}
            className="w-full resize-y rounded-lg border border-line bg-surface p-3 leading-[1.6] outline-none focus:border-line-strong"
          />
          <div className="mt-2 flex gap-2">
            <Button tone="ink" size="sm" onClick={post} disabled={!text.trim()}>
              {posted ? "Save reply" : "Post reply"}
            </Button>
            {editing && (
              <Button
                tone="ghost"
                size="sm"
                onClick={() => {
                  setEditing(false);
                  setText(posted ?? draft ?? "");
                }}
              >
                Cancel
              </Button>
            )}
          </div>
        </div>
      ) : posted ? (
        <div className="mt-4 max-w-[65ch] rounded-lg bg-bg px-4 py-3">
          <p className="flex items-center justify-between gap-3 text-[12.5px] text-muted">
            <span>
              Your reply · {posted === r.reply ? r.replied : "Posted by you"}
            </span>
            <button
              onClick={() => {
                setText(posted);
                setEditing(true);
              }}
              className="font-medium underline decoration-line-strong underline-offset-4 hover:text-fg"
            >
              Edit
            </button>
          </p>
          <p className="mt-1.5 leading-[1.6]">{posted}</p>
        </div>
      ) : (
        <div className="mt-3 flex items-center gap-3">
          <span className="text-[13px] text-muted">No reply yet.</span>
          <Button size="sm" onClick={write}>
            Write a reply
          </Button>
        </div>
      )}
    </li>
  );
}

const reviewUrl = "g.page/r/harbor-heating-air/review";

// A stand-in for the real code: the same look, drawn from the link so it is always the same.
function Qr({ size = 112 }: { size?: number }) {
  const n = 25;
  const corner = (x: number, y: number) =>
    (x < 8 && y < 8) || (x > n - 9 && y < 8) || (x < 8 && y > n - 9);
  const finder = (x: number, y: number) => {
    const fx = x > n - 9 ? x - (n - 7) : x;
    const fy = y > n - 9 ? y - (n - 7) : y;
    if (fx < 0 || fy < 0 || fx > 6 || fy > 6) return false;
    const ring = Math.max(Math.abs(fx - 3), Math.abs(fy - 3));
    return ring !== 2;
  };
  let seed = [...reviewUrl].reduce((a, c) => (a * 31 + c.charCodeAt(0)) | 0, 7);
  const cells: [number, number][] = [];
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      seed = (seed * 1103515245 + 12345) & 0x7fffffff;
      if (corner(x, y) ? finder(x, y) : seed % 100 < 48) cells.push([x, y]);
    }
  return (
    <svg
      viewBox={`-2 -2 ${n + 4} ${n + 4}`}
      width={size}
      height={size}
      role="img"
      aria-label="QR code for your review link"
      className="shrink-0 rounded-lg border border-line bg-white"
      shapeRendering="crispEdges"
    >
      {cells.map(([x, y]) => (
        <rect key={`${x}-${y}`} x={x} y={y} width="1" height="1" fill="#111" />
      ))}
    </svg>
  );
}

/** The link and code that take a customer straight to writing a review. */
function AskLink() {
  const [copied, setCopied] = useState(false);
  return (
    <Card>
      <CardTitle>Ask for a review</CardTitle>
      <div className="p-5">
        <div className="flex items-start gap-4">
          <Qr />
          <p className="min-w-0 text-[13px] text-muted">
            A customer scans it and lands on your Google review box.
          </p>
        </div>
        <p className="num mt-4 truncate rounded-lg bg-bg px-3 py-2 text-[13px]">
          {reviewUrl}
        </p>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <Button
            size="sm"
            onClick={() => {
              void navigator.clipboard?.writeText(`https://${reviewUrl}`);
              setCopied(true);
            }}
          >
            {copied ? "Copied" : "Copy link"}
          </Button>
          <Button size="sm">Download code</Button>
          <Button tone="ghost" size="sm">
            Print a counter card
          </Button>
        </div>
      </div>
    </Card>
  );
}
