import { useState } from "react";
import { Link, Navigate, useNavigate, useParams, useSearchParams } from "react-router";
import { ArrowRight, ChevronRight, Plus, X } from "lucide-react";
import { Segmented, cn } from "../components/ui";
import { business } from "./data";
import { keyName, keyPages, keySuggestions, pieceTypes, pieces, type KeyPage, type PieceState, type PieceType } from "./pieces";
import { set, useStore } from "./store";
import { Button, Card, CardTitle, Page, PageTabs } from "./ui";
import Calendar from "./Calendar";
import { dayLabel, useItems, type Item } from "./content";

// Content: everything written for the business, by the playbooks or by the owner, seen as a list by day or as a
// calendar; and, apart from it, the key pages that content links to.
export default function Content() {
  const { tab } = useParams();
  if (tab !== "all" && tab !== "key-pages") return <Navigate replace to="/content/all" />;
  return (
    <Page title="Content">
      <PageTabs
        tabs={[
          { to: "/content/all", label: "Everything written" },
          { to: "/content/key-pages", label: "Key pages" },
        ]}
      />
      {tab === "all" ? <Written /> : <KeyPages />}
    </Page>
  );
}

const states: Record<PieceState, { label: string; cls: string }> = {
  waiting: { label: "Waits for your yes", cls: "bg-accent-soft text-accent" },
  writing: { label: "Being written", cls: "bg-info-soft text-info" },
  planned: { label: "Planned", cls: "bg-hover text-muted" },
  published: { label: "Published", cls: "bg-good-soft text-good" },
};

function StateTag({ state }: { state: PieceState }) {
  return (
    <span className={cn("inline-flex shrink-0 rounded-full px-2 py-0.5 text-[12px] font-medium whitespace-nowrap", states[state].cls)}>
      {states[state].label}
    </span>
  );
}

type View = "list" | "calendar";

function Written() {
  const nav = useNavigate();
  const all = useItems();
  const [params, setParams] = useSearchParams();
  const view: View = params.get("view") === "calendar" ? "calendar" : "list";
  const [type, setType] = useState<PieceType | "all">("all");
  const shown = all.filter((x) => type === "all" || x.type === type);
  const days = [...new Set(shown.map((x) => x.date))];
  const open = (x: Item) => nav(`/write/${x.id}`);

  return (
    <>
      <div className="mb-5 flex flex-wrap items-center gap-x-4 gap-y-3">
        <div
          role="radiogroup"
          aria-label="Show"
          className="-mx-4 flex min-w-0 flex-1 basis-full gap-2 overflow-x-auto px-4 [scrollbar-width:none] sm:mx-0 sm:basis-auto sm:px-0"
        >
          {[{ id: "all" as const, label: "Everything" }, ...pieceTypes].map((f) => (
            <button
              key={f.id}
              role="radio"
              aria-checked={type === f.id}
              onClick={() => setType(f.id)}
              className={cn(
                "h-8 shrink-0 rounded-full border px-3 text-[13px] transition-colors duration-150",
                type === f.id
                  ? "border-ink bg-ink font-medium text-on-ink"
                  : "border-line bg-surface text-muted hover:border-line-strong hover:text-fg",
              )}
            >
              {f.label}
            </button>
          ))}
        </div>
        <Segmented
          label="View"
          value={view}
          onChange={(v) =>
            setParams(v === "calendar" ? { view: "calendar" } : {}, {
              replace: true,
            })
          }
          options={[
            { id: "list", label: "List" },
            { id: "calendar", label: "Calendar" },
          ]}
        />
        <Button tone="ink" size="sm" onClick={() => nav("/write")}>
          <Plus size={14} aria-hidden />
          Write something
        </Button>
      </div>

      {view === "calendar" ? (
        <>
          <Calendar items={shown} onWrite={(date) => nav(`/write?date=${date}`)} onOpen={open} />
          <p className="mt-3 flex flex-wrap gap-2 px-1">
            {(Object.keys(states) as PieceState[]).map((st) => (
              <StateTag key={st} state={st} />
            ))}
          </p>
        </>
      ) : (
        <>
          {shown.length === 0 && <Card className="p-8 text-center text-muted">Nothing here yet.</Card>}
          {days.map((day) => (
            <section key={day} className="mb-8">
              <h2 className="mb-3 text-[15px] font-medium">{dayLabel(day)}</h2>
              <Card>
                <ul className="divide-y divide-line">
                  {shown
                    .filter((x) => x.date === day)
                    .map((x) => (
                      <Row key={x.id} item={x} onOpen={open} />
                    ))}
                </ul>
              </Card>
            </section>
          ))}
        </>
      )}
    </>
  );
}

function Row({ item: x, onOpen }: { item: Item; onOpen: (x: Item) => void }) {
  const body = (
    <>
      {x.image && <img src={x.image} alt="" className="size-11 shrink-0 rounded-lg border border-line object-cover" />}
      <span className="min-w-0 flex-1">
        <span className="line-clamp-2">{x.title}</span>
        <span className="mt-0.5 flex flex-wrap items-center gap-x-1.5 text-[13px] text-muted">
          {pieceTypes.find((t) => t.id === x.type)!.one}
          {x.on && ` · ${x.on.join(", ")}`}
          {x.mine && " · Written by you"}
          {keyName(x.key) && (
            <>
              <ArrowRight size={12} aria-hidden />
              <span>links to {keyName(x.key)}</span>
            </>
          )}
        </span>
      </span>
      {x.state === "published" && x.seen && (
        <span className="num hidden pt-px text-[13px] text-muted sm:block">
          {x.seen} {x.type === "social" ? "views" : "visits"}
        </span>
      )}
      <StateTag state={x.state} />
    </>
  );
  const row = "flex w-full items-start gap-3 px-5 py-3.5 text-left";
  return (
    <li>
      {x.approve ? (
        <Link to={x.approve} className={cn(row, "hover:bg-hover")}>
          {body}
        </Link>
      ) : x.mine ? (
        <button onClick={() => onOpen(x)} className={cn(row, "hover:bg-hover")}>
          {body}
        </button>
      ) : (
        <div className={row}>{body}</div>
      )}
    </li>
  );
}

// ---------- Key pages ----------

function KeyPages() {
  const s = useStore();
  const made = keySuggestions.filter((k) => s.keyPages.includes(k.path));
  const suggested = keySuggestions.filter((k) => !s.keyPages.includes(k.path) && !s.dismissed.includes(`key:${k.path}`));
  const auto = s.modes["internal-links"] === "auto";
  const linking = (k: KeyPage) => pieces.filter((p) => p.key === k.path && p.state === "published").length;

  return (
    <div className="space-y-4">
      <p className="max-w-[65ch] text-muted">
        A key page is one of the few pages on your website that matters most for bringing in calls, like “Furnace repair”. Each blog article
        and town page links to one, which tells Google those pages matter most.
      </p>

      <Card>
        <ul className="divide-y divide-line">
          {[...keyPages, ...made].map((k) => (
            <li key={k.path} className="grid gap-x-6 gap-y-3 px-5 py-4 lg:grid-cols-[minmax(0,1.2fr)_110px_minmax(0,1fr)]">
              <div className="min-w-0">
                <p className="font-medium">{k.name}</p>
                <p className="num truncate text-[13px] text-muted">
                  {business.website}
                  {k.path}
                </p>
                <p className="mt-2 flex flex-wrap gap-1.5">
                  {k.keywords.length ? (
                    k.keywords.map((q) => (
                      <span key={q} className="rounded-full border border-line px-2 py-0.5 text-[12.5px]">
                        {q}
                      </span>
                    ))
                  ) : (
                    <span className="text-[13px] text-muted">Where customers book. Every piece ends with a link here.</span>
                  )}
                </p>
              </div>
              <div>
                {k.now ? (
                  <>
                    <p className="num font-serif text-[24px] leading-none">{k.now}</p>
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
                      <span className="num font-medium">{linking(k)}</span> {linking(k) === 1 ? "piece links" : "pieces link"} to it
                    </>
                  ) : (
                    "Every piece links to it"
                  )}
                </p>
                {k.toAdd.length > 0 ? (
                  <>
                    <p className="mt-1 text-muted">
                      {k.toAdd.length === 1 ? "1 link" : `${k.toAdd.length} links`} to add, from {k.toAdd.join(" and ")}
                    </p>
                    <p className={cn("mt-1 text-[13px]", auto ? "text-good" : "font-medium text-accent")}>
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
              <li key={k.path} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-5 py-3.5">
                <span className="min-w-0 flex-1 basis-64">
                  <span className="block font-medium">{k.name}</span>
                  <span className="text-[13px] text-muted">
                    Google already shows it for “{k.keywords[0]}”, at position <span className="num">{k.now}</span>. No key page is for that
                    keyword.
                  </span>
                </span>
                <Button size="sm" onClick={() => set({ keyPages: [...s.keyPages, k.path] })}>
                  <Plus size={14} aria-hidden />
                  Make it a key page
                </Button>
                <button
                  onClick={() => set({ dismissed: [...s.dismissed, `key:${k.path}`] })}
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
