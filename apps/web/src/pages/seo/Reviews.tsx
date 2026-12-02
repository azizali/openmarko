// Reviews (/seo/reviews): the newest Google reviews of the linked profile, read from Google when the page opens, with
// the business's reply to each. A member who may publish replies here (a drafted reply can be written first, by AI when
// a model is set up), changes a reply or takes it down; it goes out under the business's name at once. Below, the link
// and QR code for asking customers to review. Linking the profile is in Search settings.
import { useState } from "react";
import { Sparkles, Star } from "lucide-react";
import { Badge, Button, Callout, Card, Empty, Input, SearchInput, Segmented, Select, Textarea, cn } from "../../components/ui";
import { Feedback, LoadError, useFeedback, useToast } from "../../components/Feedback";
import { messageOf } from "../../lib/api";
import { useLoad } from "../../lib/useLoad";
import { locationApi, type ReviewsView } from "./api";
import { Reading, Source } from "./parts";
import { ReviewRequest } from "./ReviewRequest";
import { SeoHeader, useSeo, useSeoNavigate } from "./Seo";

type Linked = Extract<ReviewsView, { linked: true }>;
type Review = Linked["reviews"][number];

/** Google takes a long reply; this is the app's own limit (reviews/reply.ts). */
const REPLY_MAX = 3000;

/** The API client hands dates over as Dates, not strings. */
const time = (d: Date | string) => new Date(d).getTime();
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
function ReplyBox({ review, onClose, onSaved }: { review: Review; onClose: () => void; onSaved: () => Promise<void> }) {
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
  };
  const post = async () => {
    setBusy("post");
    const r = await one().reply.put({ comment: text });
    setBusy(null);
    if (r.error) return void fb.fail(messageOf(r.error), "Could not post");
    toast.success(review.reply ? "Reply changed on Google" : "Reply posted on Google");
    await onSaved();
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

/** The batch asked of the reviews now shown: AI drafts for those without one, and posting the drafts that are ready. */
function BulkReplies({ shown, onChanged }: { shown: Review[]; onChanged: () => Promise<void> }) {
  const { orgId, location } = useSeo();
  const toast = useToast();
  const fb = useFeedback();
  const [busy, setBusy] = useState<"draft" | "send" | null>(null);
  const [progress, setProgress] = useState("");
  const toDraft = shown.filter((r) => !r.reply && !r.draft);
  const ready = shown.filter((r) => !r.reply && r.draft);
  const api = () => locationApi(orgId, location.id).reviews;

  const draftAll = async () => {
    const n = toDraft.length;
    if (
      !confirm(
        `Write ${n} ${n === 1 ? "draft" : "drafts"}? Each one counts against your AI allowance. Nothing is posted: you read them first.`,
      )
    )
      return;
    setBusy("draft");
    fb.clear();
    const ids = toDraft.map((r) => r.id);
    let done = 0;
    let plain = 0;
    for (;;) {
      setProgress(`Drafting… ${done} of ${n}`);
      const r = await api()["draft-all"].post({ ids });
      if (r.error) {
        fb.fail(messageOf(r.error), "Could not draft");
        break;
      }
      done += r.data.drafted;
      plain += r.data.plain;
      if (!r.data.remaining || !r.data.drafted) break;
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
    const n = ready.length;
    if (
      !confirm(
        `Post ${n} ${n === 1 ? "reply" : "replies"} to Google under your business's name, as drafted? You can still edit or remove one afterwards.`,
      )
    )
      return;
    setBusy("send");
    fb.clear();
    const ids = ready.map((r) => r.id);
    let sent = 0;
    let failed = 0;
    for (let i = 0; i < ids.length; i += 25) {
      setProgress(`Posting… ${sent} of ${n}`);
      const r = await api()["send-drafts"].post({ ids: ids.slice(i, i + 25) });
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
    if (sent) toast.success(`${sent} ${sent === 1 ? "reply" : "replies"} posted on Google`);
    if (failed) fb.fail(`${failed} could not be posted (it already had a reply, or Google refused). The rest went out.`, "Some were left");
  };

  if (!toDraft.length && !ready.length && !fb.props.message) return null;
  return (
    <div className="space-y-2.5 border-b border-line bg-hover px-4 py-3.5 sm:px-5">
      <p className="max-w-[72ch] text-[13.5px]">
        {toDraft.length > 0 && (
          <>
            <b className="font-medium">{toDraft.length}</b> of the reviews shown {toDraft.length === 1 ? "has" : "have"} no draft.{" "}
          </>
        )}
        {ready.length > 0 && (
          <>
            <b className="font-medium">{ready.length}</b> {ready.length === 1 ? "has a draft" : "have drafts"} waiting for you to read.{" "}
          </>
        )}
        <span className="text-muted">Nothing is posted to Google until you press Post.</span>
      </p>
      <div className="flex flex-wrap items-center gap-2">
        {toDraft.length > 0 && (
          <Button size="sm" icon={<Sparkles size={13} />} disabled={!!busy} onClick={() => void draftAll()}>
            {busy === "draft" ? progress : `Draft ${toDraft.length} ${toDraft.length === 1 ? "reply" : "replies"}`}
          </Button>
        )}
        {ready.length > 0 && (
          <Button size="sm" variant="primary" disabled={!!busy} onClick={() => void sendAll()}>
            {busy === "send" ? progress : `Post ${ready.length} drafted ${ready.length === 1 ? "reply" : "replies"}`}
          </Button>
        )}
        <Feedback {...fb.props} />
      </div>
    </div>
  );
}

function ReviewRow({ review, canReply, onSaved }: { review: Review; canReply: boolean; onSaved: () => Promise<void> }) {
  const { orgId, location } = useSeo();
  const toast = useToast();
  const [writing, setWriting] = useState(false);
  const done = async () => {
    setWriting(false);
    await onSaved();
  };
  const one = () => locationApi(orgId, location.id).reviews({ reviewId: review.id });
  const [sending, setSending] = useState(false);
  const sendDraft = async () => {
    setSending(true);
    const r = await one().reply.put({ comment: review.draft!.text });
    setSending(false);
    if (r.error) return void toast.error(messageOf(r.error), "Could not post");
    toast.success("Reply posted on Google");
    await onSaved();
  };
  const discard = async () => {
    const r = await one().draft.delete();
    if (r.error) return void toast.error(messageOf(r.error), "Could not discard");
    await onSaved();
  };
  const take = async () => {
    const old = review.reply!.comment;
    const r = await locationApi(orgId, location.id).reviews({ reviewId: review.id }).reply.delete();
    if (r.error) return void toast.error(messageOf(r.error), "Could not remove the reply");
    await onSaved();
    toast.success("Reply removed", "", {
      label: "Undo",
      run: () =>
        void locationApi(orgId, location.id)
          .reviews({ reviewId: review.id })
          .reply.put({ comment: old })
          .then((u) => (u.error ? toast.error(messageOf(u.error), "Could not undo") : onSaved())),
    });
  };
  return (
    <li className="px-4 py-4 sm:px-5">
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
          <p className="text-[12px] font-medium text-muted">Your reply · {day(review.reply.updatedAt)}</p>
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
        <ReplyBox review={review} onClose={() => setWriting(false)} onSaved={done} />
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

type Show = "open" | "replied" | "all";
type When = "all" | "7" | "30" | "90" | "365";
type Sort = "newest" | "oldest" | "lowest" | "highest";

const whenLabels: Record<When, string> = {
  all: "Any time",
  "7": "Last 7 days",
  "30": "Last 30 days",
  "90": "Last 90 days",
  "365": "Last year",
};
const sortLabels: Record<Sort, string> = {
  newest: "Newest first",
  oldest: "Oldest first",
  lowest: "Lowest rating first",
  highest: "Highest rating first",
};

/** The reviews that pass every filter, in the order asked for. */
function filtered(
  reviews: Review[],
  f: { show: Show; stars: Set<number>; when: When; sort: Sort; text: string },
  now = Date.now(),
): Review[] {
  const since = f.when === "all" ? 0 : now - Number(f.when) * 86_400_000;
  const text = f.text.trim().toLowerCase();
  return reviews
    .filter(
      (r) =>
        (f.show === "all" || (f.show === "open" ? !r.reply : !!r.reply)) &&
        (f.stars.size === 0 || f.stars.has(r.stars)) &&
        time(r.createdAt) >= since &&
        (!text || `${r.reviewer} ${r.comment ?? ""} ${r.reply?.comment ?? ""}`.toLowerCase().includes(text)),
    )
    .toSorted((a, b) => {
      const newer = time(b.createdAt) - time(a.createdAt);
      return f.sort === "oldest"
        ? -newer
        : f.sort === "lowest"
          ? a.stars - b.stars || newer
          : f.sort === "highest"
            ? b.stars - a.stars || newer
            : newer;
    });
}

/** Whether anything besides the reply tab narrows the list. */
const narrowedBeyondReply = (stars: Set<number>, when: When, text: string) => stars.size > 0 || when !== "all" || !!text.trim();

export default function Reviews() {
  const { orgId, location, can } = useSeo();
  const go = useSeoNavigate();
  const data = useLoad(() => locationApi(orgId, location.id).reviews.get(), [orgId, location.id, location.profileName]);
  const [show, setShow] = useState<Show>("open");
  const [stars, setStars] = useState<Set<number>>(new Set());
  const [when, setWhen] = useState<When>("all");
  const [sort, setSort] = useState<Sort>("newest");
  const [text, setText] = useState("");
  const v = data.data;
  const linked = v?.linked ? v : null;
  const shown = linked ? filtered(linked.reviews, { show, stars, when, sort, text }) : [];
  const narrowed = show !== "open" || stars.size > 0 || when !== "all" || sort !== "newest" || !!text.trim();
  const clear = () => {
    setShow("open");
    setStars(new Set());
    setWhen("all");
    setSort("newest");
    setText("");
  };
  const starCount = (n: number) => linked?.reviews.filter((r) => r.stars === n).length ?? 0;
  const toggleStar = (n: number) => setStars((s) => (s.has(n) ? new Set([...s].filter((x) => x !== n)) : new Set([...s, n])));
  return (
    <>
      <SeoHeader
        tab="reviews"
        sub={
          !v
            ? "What customers say about the business on Google."
            : linked
              ? linked.unanswered
                ? `${linked.unanswered} of the newest ${linked.shown} reviews have no reply.`
                : `Every one of the newest ${linked.shown} reviews has a reply.`
              : "Link your Google Business Profile to read and answer your reviews."
        }
      />
      {data.error ? (
        <LoadError what="your Google reviews">{data.error}</LoadError>
      ) : !v ? (
        <Reading what="your reviews" />
      ) : (
        <div className="grid gap-4">
          {linked ? (
            <Card pad={false} className="overflow-hidden">
              {can("publish") && <BulkReplies shown={shown} onChanged={data.reload} />}
              <div className="flex flex-wrap items-center gap-x-8 gap-y-3 border-b border-line px-4 py-4 sm:px-5">
                <div>
                  <div className="flex items-baseline gap-2">
                    <span className="num text-[28px] leading-none font-medium">{linked.average?.toFixed(1) ?? "–"}</span>
                    {linked.average && <Stars n={linked.average} size={16} />}
                  </div>
                  <p className="mt-1 text-[12.5px] text-muted">{linked.total.toLocaleString("en-US")} reviews on Google</p>
                </div>
              </div>
              {linked.shown > 0 && (
                <div className="space-y-3 border-b border-line px-4 py-3 sm:px-5">
                  <div className="flex flex-wrap items-center gap-2">
                    <Segmented<Show>
                      label="Which reviews"
                      value={show}
                      onChange={setShow}
                      options={[
                        { id: "open", label: `No reply (${linked.unanswered})` },
                        { id: "replied", label: `Replied (${linked.shown - linked.unanswered})` },
                        { id: "all", label: `All (${linked.shown})` },
                      ]}
                    />
                    <div role="group" aria-label="Stars" className="flex gap-1">
                      {[5, 4, 3, 2, 1].map((n) => (
                        <button
                          key={n}
                          type="button"
                          aria-pressed={stars.has(n)}
                          disabled={starCount(n) === 0 && !stars.has(n)}
                          onClick={() => toggleStar(n)}
                          className={cn(
                            "inline-flex h-7 items-center gap-1 rounded-md border px-2 text-[13px] transition-colors disabled:opacity-40 pointer-coarse:h-9",
                            stars.has(n) ? "border-fg bg-fg text-bg" : "border-line text-muted hover:bg-hover hover:text-fg",
                          )}
                        >
                          {n}
                          <Star size={12} aria-hidden className={stars.has(n) ? "fill-current" : "fill-warn text-warn"} />
                          <span className="num text-[12px] opacity-70">{starCount(n)}</span>
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <SearchInput
                      size="sm"
                      value={text}
                      onChange={(e) => setText(e.target.value)}
                      placeholder="Search names and words"
                      aria-label="Search reviews"
                      className="w-56 max-w-full"
                    />
                    <Select size="sm" value={when} onChange={(e) => setWhen(e.target.value as When)} aria-label="When">
                      {(Object.keys(whenLabels) as When[]).map((k) => (
                        <option key={k} value={k}>
                          {whenLabels[k]}
                        </option>
                      ))}
                    </Select>
                    <Select size="sm" value={sort} onChange={(e) => setSort(e.target.value as Sort)} aria-label="Order">
                      {(Object.keys(sortLabels) as Sort[]).map((k) => (
                        <option key={k} value={k}>
                          {sortLabels[k]}
                        </option>
                      ))}
                    </Select>
                    {narrowed && (
                      <Button size="sm" variant="ghost" onClick={clear}>
                        Clear filters
                      </Button>
                    )}
                    <span className="num ml-auto text-[12.5px] text-muted">
                      {shown.length} of {linked.shown}
                    </span>
                  </div>
                </div>
              )}
              {shown.length === 0 ? (
                <Empty
                  icon={<Star size={28} aria-hidden />}
                  title={linked.shown === 0 ? "No reviews yet" : "No reviews match"}
                  sub={
                    linked.shown === 0
                      ? "Ask a few happy customers with the link or code below."
                      : show === "open" && !narrowedBeyondReply(stars, when, text)
                        ? "Every review has a reply."
                        : "Try fewer filters."
                  }
                  action={
                    linked.shown > 0 && narrowed ? (
                      <Button size="sm" onClick={clear}>
                        Clear filters
                      </Button>
                    ) : undefined
                  }
                />
              ) : (
                <ul className="divide-y divide-line">
                  {shown.map((r) => (
                    <ReviewRow key={r.id} review={r} canReply={can("publish")} onSaved={data.reload} />
                  ))}
                </ul>
              )}
              {linked.total > linked.shown && (
                <p className="border-t border-line px-4 py-3 text-[12.5px] text-muted sm:px-5">
                  Showing the newest {linked.shown} of {linked.total.toLocaleString("en-US")} reviews.
                </p>
              )}
            </Card>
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
          <Source>Your reviews as Google has them when this page opens, through the Google Business Profile API.</Source>
        </div>
      )}
    </>
  );
}
