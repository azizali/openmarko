import { useState } from "react";
import { Link, Navigate, useParams } from "react-router";
import { ArrowRight, ChevronRight, Plus, X } from "lucide-react";
import { Select, cn } from "../components/ui";
import { business } from "./data";
import {
  keyName,
  keyPages,
  keySuggestions,
  pieceTypes,
  pieces,
  type KeyPage,
  type Piece,
  type PieceState,
  type PieceType,
} from "./pieces";
import { set, stateOf, useStore } from "./store";
import { Button, Card, CardTitle, Page, PageTabs } from "./ui";
import Calendar from "./Calendar";

// Content: everything written for the business in one list (service pages, area pages, blog posts, social posts),
// and the key pages each piece links to.
export default function Content() {
  const { tab } = useParams();
  if (tab !== "calendar" && tab !== "all" && tab !== "key-pages")
    return <Navigate replace to="/content/calendar" />;
  return (
    <Page title="Content">
      <PageTabs
        tabs={[
          { to: "/content/calendar", label: "Calendar" },
          { to: "/content/all", label: "Everything written" },
          { to: "/content/key-pages", label: "Key pages" },
        ]}
      />
      {tab === "calendar" ? (
        <Calendar />
      ) : tab === "all" ? (
        <All />
      ) : (
        <KeyPages />
      )}
    </Page>
  );
}

const states: Record<PieceState, { label: string; cls: string }> = {
  waiting: { label: "Waits for your yes", cls: "bg-accent-soft text-accent" },
  writing: { label: "Being written", cls: "bg-info-soft text-info" },
  planned: { label: "Planned", cls: "bg-hover text-muted" },
  published: { label: "Published", cls: "bg-good-soft text-good" },
};
const order: PieceState[] = ["waiting", "writing", "planned", "published"];

function All() {
  const s = useStore();
  const [type, setType] = useState<PieceType | null>(null);
  const [newType, setNewType] = useState<PieceType>("blog");
  const [topic, setTopic] = useState("");

  // A piece that got its yes is out; one the owner asked for is being written.
  const list: Piece[] = [
    ...s.posts.map((p): Piece => ({
      id: p.id,
      type: "social",
      title: p.text,
      state: "planned",
      when: new Date(`${p.date}T12:00:00Z`).toLocaleDateString("en-US", {
        month: "short",
        day: "numeric",
        timeZone: "UTC",
      }),
      on: p.on.join(", "),
    })),
    ...s.asked.map((a, i): Piece => ({
      id: `asked-${i}`,
      type: a.type as PieceType,
      title: a.title,
      state: "writing",
      when: "Ready tomorrow",
    })),
    ...pieces.map((p) =>
      p.approval && stateOf(s, p.approval) === "done"
        ? { ...p, state: "published" as const, when: "Today" }
        : p,
    ),
  ].filter((p) => !p.approval || stateOf(s, p.approval) !== "skipped");
  const shown = list
    .filter((p) => !type || p.type === type)
    .sort((a, b) => order.indexOf(a.state) - order.indexOf(b.state));
  const social = !type || type === "social";

  return (
    <div className="space-y-4">
      <Card>
        <div className="grid grid-cols-2 lg:grid-cols-4">
          {pieceTypes.map((t) => {
            const mine = list.filter((p) => p.type === t.id);
            const out = mine.filter((p) => p.state === "published").length;
            const on = type === t.id;
            return (
              <button
                key={t.id}
                aria-pressed={on}
                onClick={() => setType(on ? null : t.id)}
                className={cn(
                  "border-r border-b border-line px-5 py-4 text-left transition-colors duration-150 hover:bg-hover lg:border-b-0 lg:last:border-r-0",
                  on && "bg-active",
                )}
              >
                <span className="block text-[13px] text-muted">{t.label}</span>
                <span className="num mt-1.5 block font-serif text-[26px] leading-none">
                  {out}
                </span>
                <span className="mt-1.5 block text-[12.5px] text-muted">
                  published
                  {mine.length > out && `, ${mine.length - out} on the way`}
                </span>
              </button>
            );
          })}
        </div>
      </Card>

      {social && !s.connected.fb && (
        <p className="flex flex-wrap items-center gap-x-3 gap-y-1 px-1 text-[13px] text-muted">
          Social posts go to your Google profile.
          <button
            onClick={() => set({ connected: { ...s.connected, fb: true } })}
            className="font-medium text-fg underline decoration-line-strong underline-offset-4 hover:decoration-fg"
          >
            Connect Facebook and Instagram
          </button>
        </p>
      )}

      <Card>
        <ul className="divide-y divide-line">
          {shown.map((p) => {
            const st = states[p.state];
            const to = p.state === "waiting" ? `/approve/${p.approval}` : null;
            const body = (
              <>
                <span className="min-w-0 flex-1 basis-full sm:basis-64">
                  <span className="block font-medium">{p.title}</span>
                  <span className="mt-0.5 flex flex-wrap items-center gap-x-1.5 text-[13px] text-muted">
                    {pieceTypes.find((t) => t.id === p.type)!.one}
                    {p.on &&
                      ` · ${p.on}${s.connected.fb && !p.id.startsWith("post-") ? ", Facebook, Instagram" : ""}`}
                    {keyName(p.key) && (
                      <>
                        <ArrowRight size={12} aria-hidden />
                        <span>links to {keyName(p.key)}</span>
                      </>
                    )}
                  </span>
                </span>
                <span className="num text-[13px] text-muted">
                  {p.state === "published" && p.seen
                    ? `${p.seen} ${p.type === "social" ? "views" : "visits"} · ${p.when}`
                    : p.when}
                </span>
                <span
                  className={cn(
                    "inline-flex shrink-0 justify-center rounded-full sm:w-36 px-2 py-0.5 text-[12px] font-medium whitespace-nowrap",
                    st.cls,
                  )}
                >
                  {st.label}
                </span>
              </>
            );
            const row =
              "flex flex-wrap items-center gap-x-4 gap-y-1.5 px-5 py-3.5";
            return (
              <li key={p.id}>
                {to ? (
                  <Link to={to} className={cn(row, "hover:bg-hover")}>
                    {body}
                  </Link>
                ) : (
                  <div className={row}>{body}</div>
                )}
              </li>
            );
          })}
        </ul>
      </Card>

      <Card>
        <CardTitle>Ask for something to be written</CardTitle>
        <form
          className="flex flex-wrap gap-2 p-5"
          onSubmit={(e) => {
            e.preventDefault();
            if (!topic.trim()) return;
            set({
              asked: [{ type: newType, title: topic.trim() }, ...s.asked],
            });
            setTopic("");
          }}
        >
          <Select
            size="sm"
            aria-label="What kind"
            value={newType}
            onChange={(e) => setNewType(e.target.value as PieceType)}
            className="w-36"
          >
            {pieceTypes.map((t) => (
              <option key={t.id} value={t.id}>
                {t.one}
              </option>
            ))}
          </Select>
          <input
            value={topic}
            onChange={(e) => setTopic(e.target.value)}
            aria-label="What it is about"
            placeholder="What should it be about?"
            className="h-8 min-w-0 flex-1 basis-56 rounded-lg border border-line bg-surface px-3 text-[13.5px] outline-none placeholder:text-subtle focus:border-line-strong"
          />
          <Button tone="ink" size="sm" type="submit" disabled={!topic.trim()}>
            Write it
          </Button>
        </form>
      </Card>
    </div>
  );
}

// ---------- Key pages ----------

function KeyPages() {
  const s = useStore();
  const made = keySuggestions.filter((k) => s.keyPages.includes(k.path));
  const suggested = keySuggestions.filter(
    (k) =>
      !s.keyPages.includes(k.path) && !s.dismissed.includes(`key:${k.path}`),
  );
  const auto = s.modes["internal-links"] === "auto";
  const linking = (k: KeyPage) =>
    pieces.filter((p) => p.key === k.path && p.state === "published").length;

  return (
    <div className="space-y-4">
      <p className="max-w-[65ch] text-muted">
        A key page is one of the few pages on your website that matters most for
        bringing in calls, like “Furnace repair”. Each blog article and town
        page links to one, which tells Google those pages matter most.
      </p>

      <Card>
        <ul className="divide-y divide-line">
          {[...keyPages, ...made].map((k) => (
            <li
              key={k.path}
              className="grid gap-x-6 gap-y-3 px-5 py-4 lg:grid-cols-[minmax(0,1.2fr)_110px_minmax(0,1fr)]"
            >
              <div className="min-w-0">
                <p className="font-medium">{k.name}</p>
                <p className="num truncate text-[13px] text-muted">
                  {business.website}
                  {k.path}
                </p>
                <p className="mt-2 flex flex-wrap gap-1.5">
                  {k.keywords.length ? (
                    k.keywords.map((q) => (
                      <span
                        key={q}
                        className="rounded-full border border-line px-2 py-0.5 text-[12.5px]"
                      >
                        {q}
                      </span>
                    ))
                  ) : (
                    <span className="text-[13px] text-muted">
                      Where customers book. Every piece ends with a link here.
                    </span>
                  )}
                </p>
              </div>
              <div>
                {k.now ? (
                  <>
                    <p className="num font-serif text-[24px] leading-none">
                      {k.now}
                    </p>
                    <p className="mt-1 text-[12.5px] text-muted">
                      on Google, was <span className="num">{k.was}</span>
                    </p>
                  </>
                ) : (
                  <p className="text-[13px] text-muted">Not tracked</p>
                )}
              </div>
              <div className="text-[13.5px]">
                <p>
                  {k.keywords.length ? (
                    <>
                      <span className="num font-medium">{linking(k)}</span>{" "}
                      {linking(k) === 1 ? "piece links" : "pieces link"} to it
                    </>
                  ) : (
                    "Every piece links to it"
                  )}
                </p>
                {k.toAdd.length > 0 ? (
                  <>
                    <p className="mt-1 text-muted">
                      {k.toAdd.length === 1
                        ? "1 link"
                        : `${k.toAdd.length} links`}{" "}
                      to add, from {k.toAdd.join(" and ")}
                    </p>
                    <p
                      className={cn(
                        "mt-1 text-[13px]",
                        auto ? "text-good" : "font-medium text-accent",
                      )}
                    >
                      {auto ? "Being added tonight" : "Waits for your yes"}
                    </p>
                  </>
                ) : (
                  <p className="mt-1 text-muted">No links missing</p>
                )}
              </div>
            </li>
          ))}
        </ul>
      </Card>

      {suggested.length > 0 && (
        <Card>
          <CardTitle>Suggested key page</CardTitle>
          <ul className="divide-y divide-line">
            {suggested.map((k) => (
              <li
                key={k.path}
                className="flex flex-wrap items-center gap-x-4 gap-y-2 px-5 py-3.5"
              >
                <span className="min-w-0 flex-1 basis-64">
                  <span className="block font-medium">{k.name}</span>
                  <span className="text-[13px] text-muted">
                    Google already shows it for “{k.keywords[0]}”, at position{" "}
                    <span className="num">{k.now}</span>. No key page is for
                    that keyword.
                  </span>
                </span>
                <Button
                  size="sm"
                  onClick={() => set({ keyPages: [...s.keyPages, k.path] })}
                >
                  <Plus size={14} aria-hidden />
                  Make it a key page
                </Button>
                <button
                  onClick={() =>
                    set({ dismissed: [...s.dismissed, `key:${k.path}`] })
                  }
                  aria-label={`Don't make ${k.name} a key page`}
                  title="No"
                  className="grid size-8 shrink-0 place-items-center rounded-lg text-subtle hover:bg-hover hover:text-fg"
                >
                  <X size={15} aria-hidden />
                </button>
              </li>
            ))}
          </ul>
        </Card>
      )}

      <Link
        to="/playbooks/internal-links"
        className="flex items-center justify-between rounded-xl border border-line bg-surface px-5 py-3.5 text-[13.5px] shadow-card hover:bg-hover"
      >
        The playbook that adds the links
        <ChevronRight size={15} className="text-subtle" aria-hidden />
      </Link>
    </div>
  );
}
