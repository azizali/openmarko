import { useState } from "react";
import { Link, Navigate, useParams } from "react-router";
import { Check, ChevronRight, Globe, Phone, Star } from "lucide-react";
import { cn } from "../components/ui";
import {
  approvals,
  business,
  playbookById,
  whatIs,
  type Approval,
} from "./data";
import { set, stateOf, useStore, type ApprovalState } from "./store";
import { Button, Card, CardTitle, KindTag, Page, StepList } from "./ui";

const mark = (id: string, v: ApprovalState) =>
  set((s) => ({ approvals: { ...s.approvals, [id]: v } }));

export function ApproveList() {
  const s = useStore();
  const waiting = approvals.filter((a) => stateOf(s, a.id) === "waiting");
  const rest = approvals.filter((a) => stateOf(s, a.id) !== "waiting");

  return (
    <>
      {waiting.length === 0 ? (
        <Card className="p-8 text-center">
          <p className="font-medium">You're all caught up</p>
          <p className="mx-auto mt-1 max-w-sm text-[13px] text-muted">
            New drafts are written most mornings. You'll get an email when one
            is ready, and it will show up here.
          </p>
        </Card>
      ) : (
        <Card>
          <ul className="divide-y divide-line">
            {waiting.map((a) => (
              <li
                key={a.id}
                className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center sm:gap-5"
              >
                <div className="min-w-0 flex-1">
                  <KindTag kind={whatIs(a).kind} />
                  <Link
                    to={`/approve/${a.id}`}
                    className="mt-1.5 block text-[15px] font-medium hover:underline hover:underline-offset-4"
                  >
                    {a.title}
                  </Link>
                  <p className="mt-0.5 text-[13px] break-words text-muted">
                    {whatIs(a).where}
                  </p>
                  <p className="mt-2 max-w-[42rem] text-[13.5px]">
                    <span className="text-muted">Why: </span>
                    {a.why}
                  </p>
                  <p className="mt-1.5 text-[12.5px] text-muted">
                    {playbookById(a.playbook).title} · {a.made}
                  </p>
                </div>
                <div className="flex shrink-0 gap-2">
                  <Link
                    to={`/approve/${a.id}`}
                    className="inline-flex h-8 items-center rounded-lg border border-line bg-surface px-3 text-[13px] font-medium shadow-card hover:border-line-strong hover:bg-hover"
                  >
                    Read it
                  </Link>
                  <Button
                    tone="ink"
                    size="sm"
                    onClick={() => mark(a.id, "done")}
                  >
                    {a.action}
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        </Card>
      )}

      {rest.length > 0 && (
        <>
          <h2 className="mt-10 mb-3 text-[15px] font-medium">Answered</h2>
          <Card>
            <ul className="divide-y divide-line">
              {rest.map((a) => {
                const done = stateOf(s, a.id) === "done";
                return (
                  <li
                    key={a.id}
                    className="flex flex-wrap items-center gap-x-4 gap-y-1 px-5 py-3"
                  >
                    <span className="min-w-0 flex-1 basis-56">
                      <Link
                        to={`/approve/${a.id}`}
                        className="font-medium hover:underline hover:underline-offset-4"
                      >
                        {a.title}
                      </Link>
                      <span
                        className={cn(
                          "block text-[13px]",
                          done ? "text-good" : "text-muted",
                        )}
                      >
                        {done ? a.done : "Skipped. Nothing was changed."}
                      </span>
                    </span>
                    <Button
                      tone="ghost"
                      size="sm"
                      onClick={() => mark(a.id, "waiting")}
                    >
                      Undo
                    </Button>
                  </li>
                );
              })}
            </ul>
          </Card>
        </>
      )}
    </>
  );
}

export function ApproveOne() {
  const { id } = useParams();
  const s = useStore();
  const a = approvals.find((x) => x.id === id);
  const [asking, setAsking] = useState(false);
  const [note, setNote] = useState("");
  const [sent, setSent] = useState(false);
  if (!a) return <Navigate replace to="/activity/todo" />;

  const state = stateOf(s, a.id);
  const playbook = playbookById(a.playbook);
  const askAt = playbook.steps.findIndex((st) => st.verb === "ask");
  const next = approvals.find(
    (x) => x.id !== a.id && stateOf(s, x.id) === "waiting",
  );
  // Steps up to the yes are done; after a yes, the publish step is too.
  const found = playbook.steps
    .slice(0, state === "done" ? askAt + 2 : askAt)
    .map(() => "");

  return (
    <Page
      wide
      title={a.title}
      sub={
        <span className="flex flex-wrap items-center gap-x-2.5 gap-y-1.5">
          <KindTag kind={whatIs(a).kind} />
          {whatIs(a).where}
        </span>
      }
      back={{ to: "/activity/todo", label: "To approve" }}
    >
      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_360px]">
        <Preview a={a} />

        <div className="space-y-4 lg:sticky lg:top-6">
          <Card className="p-5">
            {state === "waiting" ? (
              <>
                <div className="flex flex-wrap gap-2">
                  <Button
                    tone="ink"
                    className="flex-1"
                    onClick={() => mark(a.id, "done")}
                  >
                    {a.action}
                  </Button>
                  <Button onClick={() => mark(a.id, "skipped")}>Skip</Button>
                </div>
                {sent ? (
                  <p className="mt-3 text-[13px] text-good" role="status">
                    Rewriting it now. The new draft will be here in about a
                    minute.
                  </p>
                ) : asking ? (
                  <form
                    className="mt-3"
                    onSubmit={(e) => {
                      e.preventDefault();
                      if (note.trim()) setSent(true);
                    }}
                  >
                    <label
                      htmlFor="note"
                      className="mb-1.5 block text-[12.5px] font-medium text-muted"
                    >
                      What should change?
                    </label>
                    <textarea
                      id="note"
                      autoFocus
                      value={note}
                      onChange={(e) => setNote(e.target.value)}
                      rows={3}
                      placeholder="We don't work on Sundays. Mention our 10 year warranty."
                      className="w-full resize-y rounded-lg border border-line bg-surface p-3 text-[13.5px] outline-none placeholder:text-subtle focus:border-line-strong"
                    />
                    <Button size="sm" className="mt-2" disabled={!note.trim()}>
                      Rewrite it
                    </Button>
                  </form>
                ) : (
                  <button
                    onClick={() => setAsking(true)}
                    className="mt-3 text-[13px] text-muted underline decoration-line-strong underline-offset-4 hover:text-fg"
                  >
                    Ask for a change
                  </button>
                )}
              </>
            ) : (
              <>
                <p
                  className={cn(
                    "flex items-start gap-2 font-medium",
                    state === "done" && "text-good",
                  )}
                  role="status"
                >
                  {state === "done" && (
                    <Check size={16} className="mt-0.5 shrink-0" aria-hidden />
                  )}
                  {state === "done" ? a.done : "Skipped. Nothing was changed."}
                </p>
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  {next && (
                    <Link
                      to={`/approve/${next.id}`}
                      className="inline-flex h-8 items-center gap-1 rounded-lg bg-ink px-3 text-[13px] font-medium text-on-ink hover:opacity-85"
                    >
                      Next:{" "}
                      {next.title.length > 24 ? "the next one" : next.title}{" "}
                      <ChevronRight size={14} aria-hidden />
                    </Link>
                  )}
                  <Button
                    tone="ghost"
                    size="sm"
                    onClick={() => mark(a.id, "waiting")}
                  >
                    Undo
                  </Button>
                </div>
              </>
            )}
          </Card>

          <Card>
            <CardTitle>Why this</CardTitle>
            <div className="p-5">
              <p>{a.why}</p>
              <dl className="mt-4 divide-y divide-line border-y border-line text-[13.5px]">
                {a.evidence.map((e) => (
                  <div
                    key={e.label}
                    className="flex justify-between gap-4 py-2"
                  >
                    <dt className="text-muted">{e.label}</dt>
                    <dd className="num text-right font-medium">{e.value}</dd>
                  </div>
                ))}
              </dl>
            </div>
          </Card>

          <details className="group rounded-xl border border-line bg-surface shadow-card">
            <summary className="flex cursor-pointer list-none items-center justify-between px-5 py-3.5 text-[14px] font-medium [&::-webkit-details-marker]:hidden">
              How it got here
              <ChevronRight
                size={15}
                className="text-subtle transition-transform duration-200 group-open:rotate-90"
                aria-hidden
              />
            </summary>
            <div className="border-t border-line px-5 pt-5 pb-1">
              <StepList
                when={playbook.when}
                steps={playbook.steps}
                found={found}
                waiting={state === "waiting"}
              />
              <Link
                to={`/playbooks/${playbook.id}`}
                className="mb-4 inline-block text-[13px] text-muted underline decoration-line-strong underline-offset-4 hover:text-fg"
              >
                About this playbook
              </Link>
            </div>
          </details>
        </div>
      </div>
    </Page>
  );
}

function Preview({ a }: { a: Approval }) {
  if (a.kind === "page" || a.kind === "article") return <Draft a={a} />;
  if (a.kind === "categories") return <Categories a={a} />;
  if (a.kind === "text") return <Rewrite a={a} />;
  if (a.kind === "reply") return <Reply a={a} />;
  return null;
}

function Draft({ a }: { a: Extract<Approval, { kind: "page" | "article" }> }) {
  const [editing, setEditing] = useState(false);
  const [edited, setEdited] = useState(false);
  {
    return (
      <Card className="overflow-hidden">
        <div className="flex items-center gap-2 border-b border-line bg-bg px-4 py-2.5 text-[13px] text-muted">
          <Globe size={14} className="shrink-0" aria-hidden />
          <span className="min-w-0 truncate">{a.url}</span>
          <span className="ml-auto hidden shrink-0 sm:block" role="status">
            {editing
              ? "Click any text to change it"
              : edited
                ? "Your changes are saved"
                : `Draft · ${a.minutes} min read`}
          </span>
          <Button
            size="sm"
            tone={editing ? "ink" : "line"}
            className="ml-auto sm:ml-0"
            onClick={() => {
              if (editing) setEdited(true);
              setEditing(!editing);
            }}
          >
            {editing ? "Done" : "Edit"}
          </Button>
        </div>
        <article
          contentEditable={editing}
          suppressContentEditableWarning
          className={cn(
            "px-5 py-7 outline-none sm:px-10 sm:py-10",
            editing && "bg-bg",
          )}
        >
          <div className="mx-auto max-w-[62ch]">
            {a.body.map((b, i) => (
              <section key={b.h} className={cn(i > 0 && "mt-8")}>
                {i === 0 ? (
                  <h2 className="text-[26px] leading-[1.15] font-semibold tracking-[-0.02em] text-balance sm:text-[30px]">
                    {b.h}
                  </h2>
                ) : (
                  <h3 className="text-[18px] font-semibold tracking-[-0.01em]">
                    {b.h}
                  </h3>
                )}
                <p
                  className={cn(
                    "text-[15.5px] leading-[1.65]",
                    i === 0 ? "mt-4" : "mt-2",
                  )}
                >
                  {b.p}
                </p>
                {i === 0 && a.kind === "page" && (
                  <p className="mt-5 inline-flex h-11 items-center gap-2 rounded-lg bg-ink px-4 text-[14px] font-medium text-on-ink">
                    <Phone size={15} aria-hidden /> Call {business.phone}
                  </p>
                )}
              </section>
            ))}
            {a.faq && (
              <section className="mt-8">
                <h3 className="text-[18px] font-semibold tracking-[-0.01em]">
                  Common questions
                </h3>
                <ul className="mt-3 divide-y divide-line border-y border-line">
                  {a.faq.map((q) => (
                    <li
                      key={q}
                      className="flex items-center justify-between gap-3 py-3 text-[15px]"
                    >
                      {q}
                      <ChevronRight
                        size={15}
                        className="shrink-0 rotate-90 text-subtle"
                        aria-hidden
                      />
                    </li>
                  ))}
                </ul>
              </section>
            )}
          </div>
        </article>
      </Card>
    );
  }
}

function Reply({ a }: { a: Extract<Approval, { kind: "reply" }> }) {
  {
    return (
      <Card>
        <div className="p-5">
          <p className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <span className="font-medium">{a.review.name}</span>
            <span className="flex" aria-label={`${a.review.stars} of 5 stars`}>
              {[1, 2, 3, 4, 5].map((n) => (
                <Star
                  key={n}
                  size={14}
                  className={
                    n <= a.review.stars
                      ? "fill-warn text-warn"
                      : "text-line-strong"
                  }
                  aria-hidden
                />
              ))}
            </span>
            <span className="text-[13px] text-muted">{a.review.when}</span>
          </p>
          <p className="mt-2 max-w-[65ch] text-[15px] leading-[1.6]">
            {a.review.text}
          </p>
        </div>
        <div className="border-t border-line p-5">
          <label
            htmlFor="reply"
            className="mb-1.5 block text-[12.5px] font-medium text-muted"
          >
            Your reply, written for you. Change anything.
          </label>
          <textarea
            id="reply"
            defaultValue={a.reply}
            rows={6}
            className="w-full resize-y rounded-lg border border-line bg-surface p-3 text-[15px] leading-[1.6] outline-none focus:border-line-strong"
          />
        </div>
      </Card>
    );
  }
}

function Rewrite({ a }: { a: Extract<Approval, { kind: "text" }> }) {
  const [text, setText] = useState(a.after);
  return (
    <Card>
      <div className="p-5">
        <p className="text-[12.5px] font-medium text-muted">
          On your profile now
        </p>
        <p className="mt-1.5 max-w-[65ch] text-[15px] leading-[1.6] text-muted">
          {a.before}
        </p>
      </div>
      <div className="border-t border-line p-5">
        <label
          htmlFor="after"
          className="mb-1.5 block text-[12.5px] font-medium text-muted"
        >
          New. Change anything.
        </label>
        <textarea
          id="after"
          value={text}
          onChange={(e) => setText(e.target.value)}
          rows={6}
          maxLength={750}
          className="w-full resize-y rounded-lg border border-line bg-surface p-3 text-[15px] leading-[1.6] outline-none focus:border-line-strong"
        />
        <p className="num mt-2 text-[12.5px] text-muted">
          {text.length} of 750 characters
        </p>
      </div>
    </Card>
  );
}

function Categories({ a }: { a: Extract<Approval, { kind: "categories" }> }) {
  const [items, setItems] = useState(a.items);
  const [on, setOn] = useState(() => a.items.map(() => true));
  const [text, setText] = useState("");
  return (
    <Card>
      <CardTitle>Tick the ones that are true for your business</CardTitle>
      <ul className="divide-y divide-line">
        {items.map((it, i) => (
          <li key={it.name}>
            <label className="flex cursor-pointer items-start gap-3 px-5 py-4 hover:bg-hover">
              <input
                type="checkbox"
                checked={on[i]}
                onChange={() => setOn(on.map((v, j) => (j === i ? !v : v)))}
                className="mt-1 size-4 accent-[var(--ink)]"
              />
              <span>
                <span className="block text-[15px] font-medium">{it.name}</span>
                <span className="text-[13px] text-muted">{it.usedBy}</span>
              </span>
            </label>
          </li>
        ))}
      </ul>
      <form
        className="flex gap-2 border-t border-line p-4"
        onSubmit={(e) => {
          e.preventDefault();
          const v = text.trim();
          if (!v) return;
          setItems([...items, { name: v, usedBy: "Added by you" }]);
          setOn([...on, true]);
          setText("");
        }}
      >
        <label htmlFor="cat" className="sr-only">
          Add another category
        </label>
        <input
          id="cat"
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="Add another: Heating contractor"
          className="h-9 min-w-0 flex-1 rounded-lg border border-line bg-surface px-3 text-[13.5px] outline-none placeholder:text-subtle focus:border-line-strong"
        />
        <Button size="sm" className="h-9" disabled={!text.trim()}>
          Add
        </Button>
      </form>
      <p className="border-t border-line px-5 py-3 text-[13px] text-muted">
        On your profile today: HVAC contractor (main), Air conditioning
        contractor. Google allows a main category and 9 more.
      </p>
    </Card>
  );
}
