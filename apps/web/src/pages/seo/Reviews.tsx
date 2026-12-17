// Reviews (/seo/reviews): the linked profile's Google reviews with the business's reply to each, a page at a time, filtered
// by reply, stars, time and words and ordered as asked; the filters and page are in the address, so a view can be sent or
// kept. The reviews are kept in the database and brought up to date from Google when the page opens (the server's
// reviews/sync.ts), so paging doesn't wait on Google. A member who may publish replies here (a drafted reply can be
// written first, by AI when a model is set up; many can be drafted, read and posted together), changes a reply or takes
// it down; it goes out under the business's name at once. Below, the link and QR code for asking customers to review.
// Linking the profile is in Search settings.
import { useCallback, useEffect, useRef, useState } from "react";
import { useSearchParams } from "react-router";
import { ChevronLeft, ChevronRight, RefreshCw, Sparkles, Star } from "lucide-react";
import { Badge, Button, Callout, Card, Empty, Input, SearchInput, Segmented, Select, Textarea, cn } from "../../components/ui";
import { Feedback, LoadError, useFeedback, useToast } from "../../components/Feedback";
import { messageOf } from "../../lib/api";
import { locationApi, type ReviewsView } from "./api";
import { Reading, Source } from "./parts";
import { ReviewRequest } from "./ReviewRequest";
import { announceCountsChanged } from "./navCounts";
import { SeoHeader, useSeo, useSeoNavigate } from "./Seo";

type Linked = Extract<ReviewsView, { linked: true }>;
type Review = Linked["reviews"][number];

/** Google takes a long reply; this is the app's own limit (reviews/reply.ts). */
const REPLY_MAX = 3000;

/** The API client hands dates over as Dates, not strings. */
const day = (iso: Date | string) => new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });

function Stars({ n, size = 15 }: { n: number; size?: number }) {
  return (
    <span role="img" aria-label={`${n} out of 5 stars`} className="inline-flex gap-0.5">
      {[1, 2, 3, 4, 5].map((i) => (
        <Star key={i} size={size} aria-hidden className={i <= Math.round(n) ? "fill-warn text-warn" : "text-line-strong"} />
      ))}
    </span>
  );
}

/** Writing, or changing, the reply to one review: the box, a draft button, and Post beside its own message. */
function ReplyBox({ review, onClose, onChange }: { review: Review; onClose: () => void; onChange: (c: RowChange) => void }) {
  const { orgId, location } = useSeo();
  const toast = useToast();
  const fb = useFeedback(true);
  const [text, setText] = useState(review.reply?.comment ?? review.draft?.text ?? "");
  const [by, setBy] = useState<"model" | "template" | null>(review.reply ? null : (review.draft?.by ?? null));
  // What the draft should say that the review alone doesn't tell it ("offer a free re-check").
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState<"draft" | "post" | null>(null);
  const one = () => locationApi(orgId, location.id).reviews({ reviewId: review.id });

  const draft = async () => {
    setBusy("draft");
    const r = await one().draft.post({ note: note.trim() || undefined });
    setBusy(null);
    if (r.error) return void fb.fail(messageOf(r.error), "Could not draft");
    setText(r.data.text);
    setBy(r.data.by);
    fb.clear();
    if (!review.reply) onChange({ id: review.id, draft: { text: r.data.text, by: r.data.by } }); // it is kept on the server
  };
  const post = async () => {
    setBusy("post");
    const r = await one().reply.put({ comment: text });
    setBusy(null);
    if (r.error) return void fb.fail(messageOf(r.error), "Could not post");
    toast.success(review.reply ? "Reply changed on Google" : "Reply posted on Google");
    onChange({ id: review.id, reply: { comment: text.trim(), updatedAt: new Date(), auto: false } });
    onClose();
  };
  return (
    <div className="mt-3 space-y-2">
      <Textarea
        value={text}
        onChange={(e) => setText(e.target.value)}
        rows={5}
        maxLength={REPLY_MAX}
        aria-label={`Reply to ${review.reviewer}'s review`}
        placeholder="Thank them, or say how you'll put it right."
        className="w-full"
      />
      <Input
        size="sm"
        value={note}
        onChange={(e) => setNote(e.target.value)}
        maxLength={500}
        placeholder="Optional: something the draft should say, like “offer a free re-check”"
        aria-label="What the draft should say"
      />
      {by && (
        <Callout>
          {by === "model"
            ? "Drafted by AI from the review. Read it, change anything that isn't right, then post."
            : "No AI model is set up, so this is a plain draft. Change it, then post."}
        </Callout>
      )}
      <div className="flex flex-wrap items-center gap-2">
        <Button variant="primary" size="sm" disabled={!!busy || !text.trim()} onClick={() => void post()}>
          {busy === "post" ? "Posting…" : review.reply ? "Save reply" : "Post reply"}
        </Button>
        <Button size="sm" icon={<Sparkles size={13} />} disabled={!!busy} onClick={() => void draft()}>
          {busy === "draft" ? "Drafting…" : text.trim() ? "Redraft with AI" : "Draft with AI"}
        </Button>
        <Button size="sm" variant="ghost" disabled={!!busy} onClick={onClose}>
          Cancel
        </Button>
        <span className="num ml-auto text-[12px] text-muted">
          {text.length} / {REPLY_MAX}
        </span>
        <Feedback {...fb.props} />
      </div>
      <p className="text-[12.5px] text-muted">Posting puts this under your business's name on Google at once.</p>
    </div>
  );
}

/** What one action did to one review, as the page can show it without asking again. */
type RowChange = { id: string; reply?: Review["reply"]; draft?: Review["draft"] };

/**
 * The page after one review changed: the review, the tab and filter counts and the match count follow, and a review that no
 * longer belongs under the reply filter (one just answered, under "No reply") leaves the list. Nothing is read again.
 */
function applyChange(v: Linked, filter: Query["reply"], c: RowChange): Linked {
  const old = v.reviews.find((r) => r.id === c.id);
  if (!old) return v;
  const next: Review = { ...old, ...("reply" in c && { reply: c.reply }), ...("draft" in c && { draft: c.draft }) };
  if (next.reply) next.draft = null; // a posted reply ends its draft
  const open = (r: Review) => !r.reply;
  const draftedOpen = (r: Review) => !r.reply && !!r.draft;
  const counts = {
    ...v.counts,
    open: v.counts.open + Number(open(next)) - Number(open(old)),
    replied: v.counts.replied + Number(!open(next)) - Number(!open(old)),
    drafted: v.counts.drafted + Number(draftedOpen(next)) - Number(draftedOpen(old)),
  };
  const stays = filter === "all" || (filter === "replied" ? !open(next) : filter === "drafted" ? draftedOpen(next) : open(next));
  return {
    ...v,
    counts,
    matching: v.matching - Number(!stays),
    reviews: stays ? v.reviews.map((r) => (r.id === c.id ? next : r)) : v.reviews.filter((r) => r.id !== c.id),
  };
}

/** What the Reviews page is asking for, as the address says it. */
type Query = {
  reply: "open" | "drafted" | "replied" | "all";
  stars: number[];
  since: number | null;
  q: string;
  sort: "attention" | "newest" | "oldest" | "lowest" | "highest";
  page: number;
};

const PAGE_SIZE = 25;
const noRows: Review[] = [];

const sinceLabels: [string, string][] = [
  ["", "Any time"],
  ["7", "Last 7 days"],
  ["30", "Last 30 days"],
  ["90", "Last 90 days"],
  ["365", "Last year"],
];
const sortLabels: [Query["sort"], string][] = [
  ["attention", "Needs attention first"],
  ["newest", "Newest first"],
  ["oldest", "Oldest first"],
  ["lowest", "Lowest rating first"],
  ["highest", "Highest rating first"],
];

/** The filters in the address ("?reply=open&stars=1,2&page=3"); what isn't there is the default. */
function useQuery(): [Query, (patch: Partial<Query>) => void] {
  const [params, setParams] = useSearchParams();
  const num = (k: string) => (params.get(k) && /^\d+$/.test(params.get(k)!) ? Number(params.get(k)) : null);
  const reply = params.get("reply");
  const sort = params.get("sort");
  const query: Query = {
    reply: reply === "replied" || reply === "all" || reply === "drafted" ? reply : "open",
    stars: (params.get("stars") ?? "")
      .split(",")
      .map(Number)
      .filter((n) => n >= 1 && n <= 5),
    since: num("since"),
    q: params.get("q") ?? "",
    sort: sortLabels.some(([k]) => k === sort) ? (sort as Query["sort"]) : "attention",
    page: Math.max(1, num("page") ?? 1),
  };
  const set = (patch: Partial<Query>) => {
    const next = { ...query, page: 1, ...patch };
    setParams(
      (old) => {
        const out = new URLSearchParams(old); // keeps the Location
        const put = (k: string, v: string | null) => (v ? out.set(k, v) : out.delete(k));
        put("reply", next.reply === "open" ? null : next.reply);
        put("stars", next.stars.length ? next.stars.join(",") : null);
        put("since", next.since ? String(next.since) : null);
        put("q", next.q.trim() || null);
        put("sort", next.sort === "attention" ? null : next.sort);
        put("page", next.page > 1 ? String(next.page) : null);
        return out;
      },
      { replace: true },
    );
  };
  return [query, set];
}

/** The query as the API takes it. */
const asApi = (q: Query) => ({
  reply: q.reply,
  stars: q.stars.length ? q.stars.join(",") : undefined,
  since: q.since ?? undefined,
  q: q.q.trim() || undefined,
});

/**
 * One page of reviews for the query. What was shown stays on screen, dimmed, while the next page loads, so moving
 * between pages or changing a filter never blanks the page; only a different Location does.
 */
function useReviewPage(query: Query) {
  const { orgId, location } = useSeo();
  const [state, setState] = useState<{ data: ReviewsView | null; error: string | null; loading: boolean; locationId: string }>({
    data: null,
    error: null,
    loading: true,
    locationId: location.id,
  });
  const seq = useRef(0);
  const key = JSON.stringify(query);
  const load = useCallback(
    async (refresh = false) => {
      const mine = ++seq.current;
      setState((s) => ({ ...s, loading: true, ...(s.locationId !== location.id && { data: null, error: null, locationId: location.id }) }));
      const r = await locationApi(orgId, location.id).reviews.get({
        query: {
          ...asApi(JSON.parse(key) as Query),
          sort: query.sort,
          page: query.page,
          pageSize: PAGE_SIZE,
          ...(refresh && { refresh: "1" as const }),
        },
      });
      if (mine !== seq.current) return;
      setState((s) => ({ ...s, data: r.error ? s.data : r.data, error: r.error ? messageOf(r.error) : null, loading: false }));
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [orgId, location.id, location.profileName, key],
  );
  useEffect(() => void load(), [load]);
  return {
    data: state.locationId === location.id ? state.data : null,
    error: state.error,
    loading: state.loading,
    reload: () => load(),
    refresh: () => load(true),
    change: (c: RowChange) => {
      setState((s) => (s.data?.linked ? { ...s, data: applyChange(s.data, query.reply, c) } : s));
      // A reply posted or taken down changes the number beside Reviews in the sidebar.
      if ("reply" in c) announceCountsChanged();
    },
  };
}

/** A list cut into parts of at most `n`. */
const chunks = <T,>(all: T[], n: number) => Array.from({ length: Math.ceil(all.length / n) }, (_, i) => all.slice(i * n, i * n + n));

/** The batch asked of the reviews matching the filters: AI drafts for those without one, and posting the drafts that are ready. */
function BulkReplies({
  query,
  counts,
  onItsOwn,
  onChanged,
  onShowDrafts,
}: {
  query: Query;
  counts: Linked["counts"];
  /** Auto-apply posts some replies with nobody pressing Post: the line below must not say otherwise. */
  onItsOwn: boolean;
  onChanged: () => Promise<void>;
  onShowDrafts: () => void;
}) {
  const { orgId, location } = useSeo();
  const toast = useToast();
  const fb = useFeedback();
  const [busy, setBusy] = useState<"draft" | "send" | null>(null);
  const [progress, setProgress] = useState("");
  const api = () => locationApi(orgId, location.id).reviews;
  const idsOf = async (want: "drafted" | "undrafted") => {
    const r = await api().ids.get({ query: { ...asApi(query), want } });
    if (r.error) {
      fb.fail(messageOf(r.error), "Could not look");
      return null;
    }
    return r.data.ids;
  };

  const draftAll = async () => {
    fb.clear();
    setBusy("draft");
    setProgress("Looking…");
    const ids = await idsOf("undrafted");
    if (!ids) return void setBusy(null);
    if (!ids.length) {
      setBusy(null);
      return void toast.success("Nothing to draft", "Every review matching the filters already has a draft.");
    }
    if (
      !confirm(
        `Write ${ids.length} ${ids.length === 1 ? "draft" : "drafts"}? Each one counts against your AI allowance. Nothing is posted: you read them first.`,
      )
    )
      return void setBusy(null);
    let done = 0;
    let plain = 0;
    for (const part of chunks(ids, 25)) {
      setProgress(`Drafting… ${done} of ${ids.length}`);
      const r = await api()["draft-all"].post({ ids: part });
      if (r.error) {
        fb.fail(messageOf(r.error), "Could not draft");
        break;
      }
      done += r.data.drafted;
      plain += r.data.plain;
    }
    setBusy(null);
    setProgress("");
    await onChanged();
    if (done)
      toast.success(
        `${done} ${done === 1 ? "draft" : "drafts"} ready`,
        plain ? `${plain} used plain wording because no AI model answered. Read them before posting.` : "Read them, then post.",
      );
  };

  const sendAll = async () => {
    fb.clear();
    setBusy("send");
    setProgress("Looking…");
    const ids = await idsOf("drafted");
    if (!ids) return void setBusy(null);
    if (!ids.length) {
      setBusy(null);
      return void toast.success("Nothing to post", "No review matching the filters has a draft.");
    }
    if (
      !confirm(
        `Post ${ids.length} ${ids.length === 1 ? "reply" : "replies"} to Google under your business's name, as drafted? You can still edit or remove one afterwards.`,
      )
    )
      return void setBusy(null);
    let sent = 0;
    let failed = 0;
    for (const part of chunks(ids, 25)) {
      setProgress(`Posting… ${sent} of ${ids.length}`);
      const r = await api()["send-drafts"].post({ ids: part });
      if (r.error) {
        fb.fail(messageOf(r.error), "Could not post");
        break;
      }
      sent += r.data.sent;
      failed += r.data.failed.length;
    }
    setBusy(null);
    setProgress("");
    await onChanged();
    if (sent) announceCountsChanged();
    if (sent) toast.success(`${sent} ${sent === 1 ? "reply" : "replies"} posted on Google`);
    if (failed) fb.fail(`${failed} could not be posted (it already had a reply, or Google refused). The rest went out.`, "Some were left");
  };

  const waiting = counts.open - counts.drafted;
  if (!counts.open && !fb.props.message) return null;
  return (
    <div className="space-y-2.5 border-b border-line bg-hover px-4 py-3.5 sm:px-5">
      <p className="max-w-[72ch] text-[13.5px]">
        <b className="font-medium">{counts.open}</b> {counts.open === 1 ? "review has" : "reviews have"} no reply
        {counts.drafted > 0 && (
          <>
            , and{" "}
            <button type="button" onClick={onShowDrafts} className="font-medium underline underline-offset-2 hover:no-underline">
              {counts.drafted}
            </button>{" "}
            {counts.drafted === 1 ? "has a draft" : "have drafts"} waiting for you to read
          </>
        )}
        .{" "}
        <span className="text-muted">
          The buttons act on the reviews matching the filters below.{" "}
          {onItsOwn
            ? "Replies to new 4 and 5 star reviews are posted for you once a day (Auto-apply); the rest wait until you press Post."
            : "Nothing is posted until you press Post."}
        </span>
      </p>
      <div className="flex flex-wrap items-center gap-2">
        {waiting > 0 && (
          <Button size="sm" icon={<Sparkles size={13} />} disabled={!!busy} onClick={() => void draftAll()}>
            {busy === "draft" ? progress : "Draft replies"}
          </Button>
        )}
        {counts.drafted > 0 && (
          <Button size="sm" variant="primary" disabled={!!busy} onClick={() => void sendAll()}>
            {busy === "send" ? progress : "Post drafted replies"}
          </Button>
        )}
        <Feedback {...fb.props} />
      </div>
    </div>
  );
}

/** A keyboard command for one review: what to do, and a counter so the same command twice still runs twice. */
type Command = { id: string; action: "post" | "edit" | "discard"; n: number };

function ReviewRow({
  review,
  canReply,
  focused,
  command,
  onFocus,
  onChange,
}: {
  review: Review;
  canReply: boolean;
  focused: boolean;
  command: Command | null;
  onFocus: () => void;
  onChange: (c: RowChange) => void;
}) {
  const { orgId, location } = useSeo();
  const toast = useToast();
  const [writing, setWriting] = useState(false);
  const [sending, setSending] = useState(false);
  const row = useRef<HTMLLIElement>(null);
  const one = () => locationApi(orgId, location.id).reviews({ reviewId: review.id });
  const posted = (comment: string) => onChange({ id: review.id, reply: { comment, updatedAt: new Date(), auto: false } });
  const sendDraft = async () => {
    if (sending || !review.draft) return;
    setSending(true);
    const text = review.draft.text;
    const r = await one().reply.put({ comment: text });
    setSending(false);
    if (r.error) return void toast.error(messageOf(r.error), "Could not post");
    toast.success("Reply posted on Google");
    posted(text);
  };
  const discard = async () => {
    const r = await one().draft.delete();
    if (r.error) return void toast.error(messageOf(r.error), "Could not discard");
    onChange({ id: review.id, draft: null });
  };
  const take = async () => {
    const old = review.reply!.comment;
    const r = await one().reply.delete();
    if (r.error) return void toast.error(messageOf(r.error), "Could not remove the reply");
    onChange({ id: review.id, reply: null });
    toast.success("Reply removed", "", {
      label: "Undo",
      run: () =>
        void one()
          .reply.put({ comment: old })
          .then((u) => (u.error ? toast.error(messageOf(u.error), "Could not undo") : posted(old))),
    });
  };
  // The keyboard asks the row for what it would do with its own buttons.
  useEffect(() => {
    if (!command || command.id !== review.id || !canReply) return;
    if (command.action === "post" && review.draft && !review.reply) void sendDraft();
    else if (command.action === "edit") setWriting(true);
    else if (command.action === "discard" && review.draft && !review.reply) void discard();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [command?.n]);
  useEffect(() => {
    if (focused) row.current?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, [focused]);
  return (
    <li
      ref={row}
      onClick={onFocus}
      aria-current={focused || undefined}
      className={cn("px-4 py-4 transition-colors sm:px-5", focused && "bg-hover/60 shadow-[inset_3px_0_0_var(--ink)]")}
    >
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <Stars n={review.stars} />
        <span className="text-[14px] font-medium">{review.reviewer}</span>
        <span className="text-[12.5px] text-muted">{day(review.createdAt)}</span>
        {!review.reply && review.stars <= 2 && <Badge tone="bad">Needs a reply</Badge>}
        {!review.reply && review.stars > 2 && <Badge tone="warn">No reply yet</Badge>}
        {!review.reply && review.draft && <Badge tone="info">Draft ready</Badge>}
      </div>
      <p className="mt-1.5 max-w-[72ch] text-[13.5px] whitespace-pre-line">
        {review.comment ?? <span className="text-muted">Left stars only, no text.</span>}
      </p>
      {review.reply && !writing && (
        <div className="mt-3 max-w-[72ch] rounded-lg bg-hover px-3.5 py-3">
          <p className="text-[12px] font-medium text-muted">
            Your reply · {day(review.reply.updatedAt)}
            {review.reply.auto && " · posted automatically"}
          </p>
          <p className="mt-1 text-[13.5px] whitespace-pre-line">{review.reply.comment}</p>
          {canReply && (
            <div className="mt-2 flex gap-1.5">
              <Button size="sm" variant="ghost" onClick={() => setWriting(true)}>
                Edit
              </Button>
              <Button size="sm" variant="ghost" onClick={() => void take()}>
                Remove
              </Button>
            </div>
          )}
        </div>
      )}
      {!review.reply && review.draft && !writing && (
        <div className="mt-3 max-w-[72ch] rounded-lg border border-dashed border-line px-3.5 py-3">
          <p className="text-[12px] font-medium text-muted">
            Draft reply · {review.draft.by === "model" ? "written by AI" : "plain wording"}. Not sent yet.
          </p>
          <p className="mt-1 text-[13.5px] whitespace-pre-line">{review.draft.text}</p>
          {canReply && (
            <div className="mt-2 flex flex-wrap gap-1.5">
              <Button variant="primary" size="sm" disabled={sending} onClick={() => void sendDraft()}>
                {sending ? "Posting…" : "Post this reply"}
              </Button>
              <Button size="sm" onClick={() => setWriting(true)}>
                Edit
              </Button>
              <Button size="sm" variant="ghost" disabled={sending} onClick={() => void discard()}>
                Discard
              </Button>
            </div>
          )}
        </div>
      )}
      {writing ? (
        <ReplyBox review={review} onClose={() => setWriting(false)} onChange={onChange} />
      ) : (
        !review.reply &&
        !review.draft &&
        canReply && (
          <Button className="mt-3" size="sm" onClick={() => setWriting(true)}>
            Reply
          </Button>
        )
      )}
    </li>
  );
}

const Key = ({ children }: { children: string }) => (
  <kbd className="rounded border border-line bg-surface px-1 font-sans text-[11px] text-fg">{children}</kbd>
);

/** How long ago, in the words a person would use. */
function ago(d: Date | string): string {
  const s = Math.max(0, (Date.now() - new Date(d).getTime()) / 1000);
  if (s < 90) return "just now";
  if (s < 5400) return `${Math.round(s / 60)} minutes ago`;
  if (s < 129_600) return `${Math.round(s / 3600)} hours ago`;
  return `${Math.round(s / 86_400)} days ago`;
}

export default function Reviews() {
  const { can } = useSeo();
  const go = useSeoNavigate();
  const toast = useToast();
  const [query, set] = useQuery();
  const { data, error, loading, reload, refresh, change } = useReviewPage(query);
  const [focus, setFocus] = useState(-1);
  const [command, setCommand] = useState<Command | null>(null);
  const top = useRef<HTMLDivElement>(null);
  // Words are typed freely and sent to the address a moment after the last key.
  const [typed, setTyped] = useState(query.q);
  useEffect(() => setTyped(query.q), [query.q]);
  useEffect(() => {
    if (typed.trim() === query.q.trim()) return;
    const t = setTimeout(() => set({ q: typed }), 350);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [typed]);
  const linked = data?.linked ? data : null;
  const rows = linked?.reviews ?? noRows;
  // Keyboard: J and K move through the reviews, Enter posts the draft (or opens the reply box), E edits, X discards the
  // draft. Not while typing, and not with a panel open.
  const canReply = can("publish");
  useEffect(() => {
    if (!canReply) return;
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (e.metaKey || e.ctrlKey || e.altKey || t?.closest("input, textarea, select, [contenteditable], dialog")) return;
      // Enter on a button or link does what that control says, not what the focused review would do.
      if (e.key === "Enter" && t?.closest("button, a")) return;
      if (document.querySelector("dialog[open]")) return;
      const run = (action: Command["action"]) => {
        const r = rows[focus];
        if (r) setCommand((c) => ({ id: r.id, action, n: (c?.n ?? 0) + 1 }));
      };
      if (e.key === "j") setFocus((f) => Math.min(rows.length - 1, f + 1));
      else if (e.key === "k") setFocus((f) => Math.max(0, f - 1));
      else if (e.key === "Escape") setFocus(-1);
      else if (e.key === "Enter") run(rows[focus]?.draft && !rows[focus]?.reply ? "post" : "edit");
      else if (e.key === "e") run("edit");
      else if (e.key === "x") run("discard");
      else return;
      e.preventDefault();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [canReply, rows, focus]);
  // Rows leave as they're answered: keep the focus on a row that exists, and fetch the next ones when a page runs out.
  useEffect(() => setFocus((f) => Math.min(f, rows.length - 1)), [rows.length]);
  useEffect(() => {
    if (linked && !rows.length && linked.matching > 0 && !loading) void reload();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rows.length, linked?.matching]);
  const narrowed = query.reply !== "open" || query.stars.length > 0 || !!query.since || !!query.q.trim() || query.sort !== "attention";
  const clear = () => {
    setTyped("");
    set({ reply: "open", stars: [], since: null, q: "", sort: "attention" });
  };
  const toggleStar = (n: number) => set({ stars: query.stars.includes(n) ? query.stars.filter((x) => x !== n) : [...query.stars, n] });
  const turn = (page: number) => {
    set({ page });
    top.current?.scrollIntoView({ block: "start", behavior: "smooth" });
  };
  const from = linked ? (linked.page - 1) * linked.pageSize + 1 : 0;
  return (
    <>
      <SeoHeader
        tab="reviews"
        sub={
          !data
            ? "What customers say about the business on Google."
            : linked
              ? linked.counts.open
                ? `${linked.counts.open} of ${linked.counts.all} reviews have no reply.`
                : linked.counts.all
                  ? `Every one of the ${linked.counts.all} reviews has a reply.`
                  : "No reviews yet."
              : "Link your Google Business Profile to read and answer your reviews."
        }
      />
      {error && !data ? (
        <LoadError what="your Google reviews">{error}</LoadError>
      ) : !data ? (
        <Reading what="your reviews" />
      ) : (
        <div className="grid gap-4">
          {linked ? (
            <div ref={top} className="scroll-mt-4">
              {error && <LoadError what="your Google reviews">{error}</LoadError>}
              {linked.syncError && (
                <Callout>
                  Google couldn't be read just now, so these are the reviews kept from {ago(linked.syncedAt)}. {linked.syncError}
                </Callout>
              )}
              <Card pad={false} className="overflow-hidden">
                {can("publish") && (
                  <BulkReplies
                    query={query}
                    counts={linked.counts}
                    onItsOwn={linked.autoReply === "on"}
                    onChanged={reload}
                    onShowDrafts={() => set({ reply: "drafted" })}
                  />
                )}
                <div className="flex flex-wrap items-center gap-x-8 gap-y-3 border-b border-line px-4 py-4 sm:px-5">
                  <div>
                    <div className="flex items-baseline gap-2">
                      <span className="num text-[28px] leading-none font-medium">{linked.average?.toFixed(1) ?? "–"}</span>
                      {linked.average && <Stars n={linked.average} size={16} />}
                    </div>
                    <p className="mt-1 text-[12.5px] text-muted">{linked.total.toLocaleString("en-US")} reviews on Google</p>
                  </div>
                  <Segmented<Query["reply"]>
                    label="Which reviews"
                    value={query.reply}
                    onChange={(reply) => set({ reply })}
                    options={[
                      { id: "open", label: `No reply (${linked.counts.open})` },
                      { id: "drafted", label: `Drafts ready (${linked.counts.drafted})` },
                      { id: "replied", label: `Replied (${linked.counts.replied})` },
                      { id: "all", label: `All (${linked.counts.all})` },
                    ]}
                  />
                </div>
                {linked.counts.all > 0 && (
                  <div className="space-y-3 border-b border-line px-4 py-3 sm:px-5">
                    <div role="group" aria-label="Stars" className="flex flex-wrap gap-1">
                      {[5, 4, 3, 2, 1].map((n) => {
                        const on = query.stars.includes(n);
                        const c = linked.counts.byStars[n as 1];
                        return (
                          <button
                            key={n}
                            type="button"
                            aria-pressed={on}
                            disabled={c === 0 && !on}
                            onClick={() => toggleStar(n)}
                            className={cn(
                              "inline-flex h-7 items-center gap-1 rounded-md border px-2 text-[13px] transition-colors disabled:opacity-40 pointer-coarse:h-9",
                              on ? "border-fg bg-fg text-bg" : "border-line text-muted hover:bg-hover hover:text-fg",
                            )}
                          >
                            {n}
                            <Star size={12} aria-hidden className={on ? "fill-current" : "fill-warn text-warn"} />
                            <span className="num text-[12px] opacity-70">{c}</span>
                          </button>
                        );
                      })}
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <SearchInput
                        size="sm"
                        value={typed}
                        onChange={(e) => setTyped(e.target.value)}
                        placeholder="Search names and words"
                        aria-label="Search reviews"
                        className="w-56 max-w-full"
                      />
                      <Select
                        size="sm"
                        value={String(query.since ?? "")}
                        onChange={(e) => set({ since: e.target.value ? Number(e.target.value) : null })}
                        aria-label="When"
                      >
                        {sinceLabels.map(([v, label]) => (
                          <option key={v} value={v}>
                            {label}
                          </option>
                        ))}
                      </Select>
                      <Select
                        size="sm"
                        value={query.sort}
                        onChange={(e) => set({ sort: e.target.value as Query["sort"] })}
                        aria-label="Order"
                      >
                        {sortLabels.map(([v, label]) => (
                          <option key={v} value={v}>
                            {label}
                          </option>
                        ))}
                      </Select>
                      {narrowed && (
                        <Button size="sm" variant="ghost" onClick={clear}>
                          Clear filters
                        </Button>
                      )}
                      <span className="num ml-auto text-[12.5px] text-muted">{linked.matching.toLocaleString("en-US")} match</span>
                    </div>
                  </div>
                )}
                {canReply && linked.reviews.length > 0 && (
                  <p className="hidden border-b border-line px-4 py-2 text-[12px] text-muted sm:block sm:px-5">
                    Keyboard: <Key>J</Key> <Key>K</Key> move · <Key>Enter</Key> posts the draft · <Key>E</Key> edits · <Key>X</Key> discards
                    a draft · <Key>Esc</Key> lets go
                  </p>
                )}
                <div className={cn("transition-opacity duration-150", loading && "opacity-50")} aria-busy={loading}>
                  {linked.reviews.length === 0 ? (
                    <Empty
                      icon={<Star size={28} aria-hidden />}
                      title={linked.counts.all === 0 ? "No reviews yet" : "No reviews match"}
                      sub={
                        linked.counts.all === 0
                          ? "Ask a few happy customers with the link or code below."
                          : query.reply === "open" && !query.stars.length && !query.since && !query.q.trim()
                            ? "Every review has a reply."
                            : "Try fewer filters."
                      }
                      action={
                        linked.counts.all > 0 && narrowed ? (
                          <Button size="sm" onClick={clear}>
                            Clear filters
                          </Button>
                        ) : undefined
                      }
                    />
                  ) : (
                    <ul className="divide-y divide-line">
                      {linked.reviews.map((r, i) => (
                        <ReviewRow
                          key={r.id}
                          review={r}
                          canReply={canReply}
                          focused={i === focus}
                          command={command?.id === r.id ? command : null}
                          onFocus={() => setFocus(i)}
                          onChange={change}
                        />
                      ))}
                    </ul>
                  )}
                </div>
                <div className="flex flex-wrap items-center gap-x-3 gap-y-2 border-t border-line px-4 py-3 text-[12.5px] text-muted sm:px-5">
                  {linked.pages > 1 || linked.matching > 0 ? (
                    <span className="num">
                      {linked.matching === 0
                        ? "0"
                        : `${from.toLocaleString("en-US")}–${(from + linked.reviews.length - 1).toLocaleString("en-US")}`}{" "}
                      of {linked.matching.toLocaleString("en-US")}
                    </span>
                  ) : null}
                  <span className="ml-auto flex items-center gap-1.5">
                    <Button
                      size="sm"
                      variant="ghost"
                      icon={<ChevronLeft size={14} />}
                      disabled={linked.page <= 1 || loading}
                      onClick={() => turn(linked.page - 1)}
                    >
                      Previous
                    </Button>
                    <span className="num">
                      Page {linked.page} of {linked.pages}
                    </span>
                    <Button
                      size="sm"
                      variant="ghost"
                      disabled={linked.page >= linked.pages || loading}
                      onClick={() => turn(linked.page + 1)}
                    >
                      Next <ChevronRight size={14} aria-hidden />
                    </Button>
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-2 border-t border-line px-4 py-3 text-[12.5px] text-muted sm:px-5">
                  Read from Google {ago(linked.syncedAt)}.
                  <Button
                    size="sm"
                    variant="ghost"
                    icon={<RefreshCw size={13} className={cn(loading && "animate-spin")} />}
                    disabled={loading}
                    onClick={() => void refresh().then(() => toast.success("Reviews read again from Google"))}
                  >
                    Refresh from Google
                  </Button>
                </div>
              </Card>
            </div>
          ) : (
            <Card>
              <p className="text-[13.5px] text-muted">
                Linking your profile lets you read your reviews here and reply to them. The review link and code below work without it.
              </p>
              {can("manage") && (
                <Button className="mt-3" variant="primary" onClick={() => go("/seo/settings?link=profile")}>
                  Link Google Business Profile
                </Button>
              )}
            </Card>
          )}
          <ReviewRequest />
          <Source>
            Your reviews are kept here and brought up to date from Google, through the Google Business Profile API, whenever this page
            opens.
          </Source>
        </div>
      )}
    </>
  );
}
