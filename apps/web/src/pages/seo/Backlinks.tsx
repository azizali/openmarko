// Backlinks (/seo/backlinks): who links to the Location's website, beside the competitors a member picks. One table
// of you and each competitor (how many websites link to each, its authority, and whether its links were read); pick a
// row and its websites are listed under it, every one opening to its exact pages that link. A competitor's links are
// read only when someone asks (Read links): credits go on the competitors someone chose. Then the backlinks actions
// from the Action plan. The selected business is in the address (?of=domain), so a list can be linked to and Back
// returns to it. The header's line is your count; Check now reads yours.
import { Link, useSearchParams } from "react-router";
import { Fragment, useEffect, useMemo, useState, type FormEvent } from "react";
import { Loader2, Plus, X } from "lucide-react";
import { Badge, Button, Card, Checkbox, cn, fmt, Input, SearchInput, Segmented } from "../../components/ui";
import { Feedback, LoadError, useFeedback, useToast } from "../../components/Feedback";
import { fmtDate, messageOf } from "../../lib/api";
import { useLoad } from "../../lib/useLoad";
import { locationApi, type BacklinkSites, type BacklinksView } from "./api";
import { ActionList, DoneList, pageName } from "./actions";
import { kindsOf, useAfterCheck, useChecks } from "./checks";
import { stack } from "./parts";
import { SeoHeader, useSeo, useSeoHref } from "./Seo";

const th = stack.pad;
const plural = (n: number, one: string, many: string) => `${fmt(n)} ${n === 1 ? one : many}`;
const list = (names: string[]) => (names.length < 2 ? (names[0] ?? "") : `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`);
const pathOf = (url: string) => url.replace(/^https?:\/\/[^/]+/, "") || "/";
/** Websites shown at once; "Show more" adds as many again. */
const PAGE = 25;

type Row = BacklinksView["compare"][number];
type Pages = BacklinkSites["sites"][number]["pages"];

export default function Backlinks() {
  const { orgId, location, can } = useSeo();
  const page = useLoad(() => locationApi(orgId, location.id).results.backlinks.get(), [orgId, location.id]);
  useAfterCheck(kindsOf.backlinks, page.reload);
  const href = useSeoHref();
  const [params, setParams] = useSearchParams();
  const data = page.data;
  const r = data?.read;
  const reload = async () => void (await page.reload());
  // The business listed: the one in the address, else the first competitor whose links were read, else you.
  const selected =
    data?.compare.find((c) => c.domain === params.get("of")) ??
    data?.compare.find((c) => !c.you && c.listedAt) ??
    data?.compare.find((c) => c.you) ??
    null;
  const select = (domain: string) =>
    setParams((p) => {
      const next = new URLSearchParams(p);
      next.set("of", domain);
      return next;
    });

  return (
    <>
      <SeoHeader
        tab="backlinks"
        sub={
          r ? (
            <>
              <span className="text-fg">{plural(r.referringDomains, "website links", "websites link")} to you</span>
              {r.rank !== null && <> · authority {r.rank} of 100</>} · read {fmtDate(r.checkedAt)}
            </>
          ) : (
            "Other websites that link to yours, beside the competitors you pick."
          )
        }
      />
      <LoadError what="backlinks">{page.error}</LoadError>
      {data && !data.website && (
        <Card>
          <p className="text-[14px] font-medium">No website yet</p>
          <p className="mt-1 text-[13px] text-muted">Add {location.name}'s website in Search settings to see who links to it.</p>
          {can("manage") && (
            <Link to={href("/seo/settings")} className="mt-2 inline-block text-[13px] underline underline-offset-2">
              Search settings
            </Link>
          )}
        </Card>
      )}
      {data?.website && !r && (
        <Card>
          <p className="text-[14px] font-medium">Who links to {data.website} hasn't been read yet</p>
          <p className="mt-1 max-w-[62ch] text-[13px] text-muted">
            Links from other websites (directories, local press, suppliers) are one of the main ways Google decides who to show.{" "}
            {can("manage")
              ? "Check now reads yours in under a minute. Then pick the competitors to compare with, and read their links when you want them."
              : "Someone who manages Search reads them with Check now."}
          </p>
        </Card>
      )}
      {data?.website && r && (
        <div className="space-y-6">
          <Compare data={data} selected={selected?.domain ?? null} onSelect={select} onChange={reload} />
          {selected && <Websites key={`${selected.domain}|${String(selected.listedAt)}`} row={selected} />}
          <section>
            <h2 className="mb-2 text-[14px] font-medium">To do</h2>
            <ActionList
              open={data.toDo.open}
              onChange={reload}
              empty={
                <p className="text-[13.5px] text-muted">
                  {data.compare.some((c) => !c.you && c.listedAt)
                    ? "Nothing to do right now. The next read looks again."
                    : "Read a competitor's links to find the websites worth asking for one."}
                </p>
              }
            />
            {data.toDo.done.length > 0 && (
              <div className="mt-4">
                <DoneList done={data.toDo.done} onChange={reload} />
              </div>
            )}
          </section>
        </div>
      )}
    </>
  );
}

/**
 * You and each picked competitor, one row each: how many websites link to it, its authority, and its links (read on
 * a date, or a button to read them). A row whose links were read lists its websites when picked. Under the table,
 * competitors from the rankings to add, or a website to type.
 */
function Compare({
  data,
  selected,
  onSelect,
  onChange,
}: {
  data: BacklinksView;
  selected: string | null;
  onSelect: (domain: string) => void;
  onChange: () => Promise<void>;
}) {
  const { orgId, location, can } = useSeo();
  const { running, started, reload: reloadChecks } = useChecks();
  const toast = useToast();
  const fb = useFeedback();
  const [reading, setReading] = useState<string | null>(null);
  const busy = running("backlinks");
  const manage = can("manage");
  const you = data.compare.find((c) => c.you)!;
  const top = Math.max(1, ...data.compare.map((c) => c.referringDomains ?? 0));
  const leader = data.compare
    .filter((c) => !c.you && (c.referringDomains ?? 0) > (you.referringDomains ?? 0))
    .toSorted((a, b) => (b.referringDomains ?? 0) - (a.referringDomains ?? 0))[0];
  const rivals = locationApi(orgId, location.id).backlinks.rivals;

  const read = async (c: Row) => {
    setReading(c.domain);
    const res = await rivals({ domain: c.domain }).read.post();
    if (res.error) {
      setReading(null);
      return fb.fail(messageOf(res.error), `Could not read ${c.name}'s links`);
    }
    started(["backlinks"]);
    await reloadChecks();
    onSelect(c.domain);
    toast.success(`Reading ${c.name}'s links`, "Usually under a minute. You can keep working.");
  };
  const remove = async (c: Row) => {
    const res = await rivals({ domain: c.domain }).delete();
    if (res.error) return fb.fail(messageOf(res.error), `Could not remove ${c.name}`);
    await onChange();
  };

  return (
    <Card pad={false}>
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 px-4 pt-4">
        <p className="text-[14px] font-medium">You and your competitors</p>
        <p className="text-[12.5px] text-muted">Totals come with each read of yours. A competitor's links are read only when you ask.</p>
      </div>
      <div className="mt-2 overflow-x-auto">
        <table role="table" className={stack.table}>
          <thead role="rowgroup" className={stack.head}>
            <tr className="border-b border-line text-left text-[12.5px] text-muted">
              <th className={cn(th, "pl-4")}>Business</th>
              <th className={cn(th, "w-[36%]")}>Websites linking</th>
              <th className={cn(th, "text-right")}>Authority</th>
              <th className={cn(th, "pr-4")}>Their links</th>
            </tr>
          </thead>
          <tbody role="rowgroup" className={stack.body}>
            {data.compare.map((c) => {
              const on = c.domain === selected;
              const listable = !!c.listedAt;
              const readingThis = busy && reading === c.domain;
              return (
                <tr
                  key={c.domain}
                  role="row"
                  onClick={listable ? () => onSelect(c.domain) : undefined}
                  className={cn(
                    "border-b border-line last:border-0",
                    stack.row,
                    listable && "cursor-pointer hover:bg-hover/50",
                    on && "bg-hover/70 shadow-[inset_3px_0_0_var(--color-accent)]",
                  )}
                >
                  <td role="cell" className={cn(th, "pl-4", stack.first)}>
                    {listable ? (
                      <button
                        type="button"
                        aria-pressed={on}
                        onClick={(e) => {
                          e.stopPropagation();
                          onSelect(c.domain);
                        }}
                        className={cn("text-left underline-offset-2 hover:underline", on && "font-medium")}
                      >
                        {c.name}
                        {c.you && <span className="text-muted"> (you)</span>}
                      </button>
                    ) : (
                      <span>{c.name}</span>
                    )}
                    <span className="block text-[12px] text-subtle">{c.domain}</span>
                  </td>
                  <td role="cell" data-label="Websites linking" className={cn(th, stack.cell)}>
                    {c.referringDomains === null ? (
                      <span className="text-[13px] text-subtle">Counted with your next read</span>
                    ) : (
                      <span className="flex items-center gap-3">
                        <span className="h-2 min-w-16 flex-1 overflow-hidden rounded-full bg-hover max-sm:hidden" aria-hidden>
                          <span
                            className={cn("block h-full rounded-full", c.you ? "bg-accent" : "bg-subtle")}
                            style={{ width: `${Math.max(2, (c.referringDomains / top) * 100)}%` }}
                          />
                        </span>
                        <span className="num w-14 text-right">{fmt(c.referringDomains)}</span>
                      </span>
                    )}
                  </td>
                  <td role="cell" data-label="Authority" className={cn(th, "num text-right", stack.cell)}>
                    {c.rank ?? "—"}
                  </td>
                  <td role="cell" data-label="Their links" className={cn(th, "pr-4", stack.cell)} onClick={(e) => e.stopPropagation()}>
                    <span className="flex items-center justify-end gap-2 sm:justify-start">
                      {readingThis ? (
                        <span className="inline-flex items-center gap-1.5 text-[13px] text-muted">
                          <Loader2 size={13} className="animate-spin" /> Reading…
                        </span>
                      ) : c.listedAt ? (
                        <span className="text-[13px] text-muted">
                          {c.notYours !== null ? (
                            <>
                              <span className="text-fg">{fmt(c.notYours)}</span> not linking to you
                            </>
                          ) : (
                            plural(c.listed, "website", "websites")
                          )}
                          <span className="block text-[12px] text-subtle">read {fmtDate(c.listedAt)}</span>
                        </span>
                      ) : null}
                      {!c.you && manage && !readingThis && (
                        <Button size="sm" variant={c.listedAt ? "ghost" : "secondary"} disabled={busy} onClick={() => void read(c)}>
                          {c.listedAt ? "Read again" : "Read links"}
                        </Button>
                      )}
                      {!c.you && manage && (
                        <button
                          type="button"
                          aria-label={`Remove ${c.name}`}
                          title="Remove"
                          onClick={() => void remove(c)}
                          className="inline-flex size-8 items-center justify-center rounded-md text-subtle hover:bg-hover hover:text-fg"
                        >
                          <X size={14} />
                        </button>
                      )}
                    </span>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <div className="space-y-3 border-t border-line px-4 py-3">
        <p className="text-[13px] text-muted">
          {data.compare.length === 1
            ? "Pick the competitors to compare with: their totals come with your next read, and their links when you read them."
            : leader
              ? `${leader.name} has ${plural((leader.referringDomains ?? 0) - (you.referringDomains ?? 0), "more website", "more websites")} linking to it than you. Read its links to see which.`
              : "More websites link to you than to the competitors picked."}
        </p>
        {manage && <Pick data={data} onChange={onChange} />}
        <Feedback {...fb.props} />
      </div>
    </Card>
  );
}

/** Adds a competitor to compare with: one the rankings found (a click), or any website typed. */
function Pick({ data, onChange }: { data: BacklinksView; onChange: () => Promise<void> }) {
  const { orgId, location } = useSeo();
  const fb = useFeedback();
  const [domain, setDomain] = useState("");
  const [saving, setSaving] = useState(false);
  if (data.canPick === 0)
    return <p className="text-[12.5px] text-subtle">That's the most competitors at once: remove one to add another.</p>;
  const add = async (body: { domain: string; name?: string }) => {
    setSaving(true);
    const res = await locationApi(orgId, location.id).backlinks.rivals.post(body);
    setSaving(false);
    if (res.error) return fb.fail(messageOf(res.error), "Could not add the competitor");
    setDomain("");
    await onChange();
  };
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (domain.trim()) void add({ domain });
  };
  return (
    <div className="space-y-2">
      {data.candidates.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="mr-1 text-[12.5px] text-muted">From your rankings:</span>
          {data.candidates.map((c) => (
            <button
              key={c.domain}
              type="button"
              disabled={saving}
              onClick={() => void add(c)}
              title={c.domain}
              className="inline-flex min-h-8 items-center gap-1 rounded-full border border-line px-2.5 text-[13px] hover:border-line-strong hover:bg-hover disabled:opacity-50"
            >
              <Plus size={13} className="text-subtle" />
              {c.name}
            </button>
          ))}
        </div>
      )}
      <form onSubmit={submit} className="flex max-w-md items-center gap-2">
        <Input
          size="sm"
          value={domain}
          onChange={(e) => setDomain(e.target.value)}
          placeholder="competitor.com"
          aria-label="A competitor's website"
          className="flex-1"
        />
        <Button size="sm" type="submit" disabled={saving || !domain.trim()}>
          Add
        </Button>
      </form>
      <Feedback {...fb.props} />
    </div>
  );
}

/**
 * Every website linking to the business picked, strongest first. A competitor's opens on the ones not linking to you
 * (the ones worth asking), with a way to see all; spam is hidden until asked for. Each website opens to its pages.
 */
function Websites({ row }: { row: Row }) {
  const { orgId, location, can } = useSeo();
  const sites = useLoad(
    () =>
      row.listedAt
        ? locationApi(orgId, location.id).results.backlinks.sites.get({ query: { of: row.domain } })
        : Promise.resolve({ data: null, error: null }),
    [orgId, location.id, row.domain],
  );
  const [show, setShow] = useState<"gap" | "all">(row.you ? "all" : "gap");
  const [q, setQ] = useState("");
  const [spam, setSpam] = useState(false);
  const [count, setCount] = useState(PAGE);
  const [open, setOpen] = useState<Set<string>>(new Set());
  useEffect(() => setCount(PAGE), [show, q, spam]);
  const all = useMemo(() => sites.data?.sites ?? [], [sites.data]);
  const spammy = all.filter((s) => s.spam).length;
  const gap = all.filter((s) => !s.linksToYou && !s.spam).length;
  const shown = useMemo(() => {
    const find = q.trim().toLowerCase();
    return all.filter((s) => (spam || !s.spam) && (row.you || show === "all" || !s.linksToYou) && (!find || s.domain.includes(find)));
  }, [all, spam, show, q, row.you]);
  const toggle = (d: string) =>
    setOpen((s) => {
      const next = new Set(s);
      if (!next.delete(d)) next.add(d);
      return next;
    });

  if (!row.listedAt)
    return (
      <Card>
        <p className="text-[14px] font-medium">{row.name}'s links haven't been read</p>
        <p className="mt-1 text-[13px] text-muted">
          {can("manage")
            ? "Read links, in its row above, lists every website linking to it, with the exact pages."
            : "Someone who manages Search can read them."}
        </p>
      </Card>
    );

  return (
    <section aria-labelledby="websites-of">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <h2 id="websites-of" className="text-[14px] font-medium">
          Websites linking to {row.you ? "you" : row.name}
        </h2>
        <div className="flex flex-wrap items-center gap-2">
          {!row.you && (
            <Segmented
              label="Which websites"
              value={show}
              onChange={setShow}
              options={[
                { id: "gap", label: `Not linking to you · ${fmt(gap)}` },
                { id: "all", label: `All · ${fmt(spam ? all.length : all.length - spammy)}` },
              ]}
            />
          )}
          <SearchInput
            size="sm"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Find a website"
            aria-label="Find a website"
            className="w-44"
          />
        </div>
      </div>
      <LoadError what="the websites">{sites.error}</LoadError>
      {sites.data && (
        <>
          <Card pad={false} className="overflow-x-auto">
            <table role="table" className={stack.table}>
              <thead role="rowgroup" className={stack.head}>
                <tr className="border-b border-line text-left text-[12.5px] text-muted">
                  <th className={cn(th, "pl-4")}>Website</th>
                  <th className={cn(th, "text-right")}>Authority</th>
                  <th className={th}>{row.you ? "Links" : "Also links to"}</th>
                  <th className={cn(th, "pr-4")}>{row.you ? "Since" : "Action plan"}</th>
                </tr>
              </thead>
              <tbody role="rowgroup" className={stack.body}>
                {shown.slice(0, count).map((s) => (
                  <Fragment key={s.domain}>
                    <tr role="row" className={cn("border-b border-line last:border-0", stack.row)}>
                      <td role="cell" className={cn(th, "pl-4", stack.first)}>
                        <a
                          href={`https://${s.domain}`}
                          target="_blank"
                          rel="noreferrer"
                          className="font-medium underline-offset-2 hover:underline"
                        >
                          {s.domain}
                        </a>
                        {s.directory && <span className="ml-2 text-[12px] text-muted">Directory</span>}
                        {s.spam && <span className="ml-2 text-[12px] text-subtle">Spam</span>}
                        {!row.you && s.linksToYou && <span className="ml-2 text-[12px] text-muted">Links to you too</span>}
                        <PagesToggle pages={s.pages} open={open.has(s.domain)} onToggle={() => toggle(s.domain)} />
                      </td>
                      <td role="cell" data-label="Authority" className={cn(th, "num text-right", stack.cell)}>
                        {s.rank ?? "—"}
                      </td>
                      <td role="cell" data-label={row.you ? "Links" : "Also links to"} className={cn(th, "text-[13px]", stack.cell)}>
                        {row.you ? (s.backlinks === null ? "—" : fmt(s.backlinks)) : list(s.alsoLinksTo) || "—"}
                      </td>
                      <td role="cell" data-label={row.you ? "Since" : "Action plan"} className={cn(th, "pr-4", stack.cell)}>
                        {row.you ? (
                          <span className="text-muted">{s.firstSeen ? fmtDate(s.firstSeen) : "—"}</span>
                        ) : (
                          <PlanState state={s.state} />
                        )}
                      </td>
                    </tr>
                    {open.has(s.domain) && <PagesRow pages={s.pages} yours={row.you} />}
                  </Fragment>
                ))}
                {!shown.length && (
                  <tr>
                    <td colSpan={4} className="px-4 py-6 text-center text-[13.5px] text-muted">
                      {q ? `No website matching “${q}”.` : "None."}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </Card>
          <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-2 text-[12.5px] text-muted">
            {shown.length > count && (
              <Button variant="ghost" size="sm" onClick={() => setCount(count + PAGE)}>
                Show {fmt(Math.min(PAGE, shown.length - count))} more of {fmt(shown.length)}
              </Button>
            )}
            {spammy > 0 && <Checkbox checked={spam} onChange={setSpam} label={`Show ${plural(spammy, "spam website", "spam websites")}`} />}
            {sites.data.referringDomains !== null && sites.data.listedAt && all.length < sites.data.referringDomains && (
              <span>
                The strongest {fmt(all.length)} of {fmt(sites.data.referringDomains)} websites, read {fmtDate(sites.data.listedAt)}.
              </span>
            )}
          </div>
        </>
      )}
    </section>
  );
}

/** Opens a website's row to its pages that link: "2 pages". */
function PagesToggle({ pages, open, onToggle }: { pages: Pages; open: boolean; onToggle: () => void }) {
  if (!pages.length) return null;
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-expanded={open}
      className="ml-2 inline-flex min-h-6 items-center gap-1 text-[12.5px] text-muted hover:text-fg"
    >
      {plural(pages.length, "page", "pages")}
      <span aria-hidden className={cn("inline-block transition-transform duration-150", open && "rotate-90")}>
        ›
      </span>
    </button>
  );
}

/**
 * A website's pages that link, under its row: each page (opening the page itself), and whose pages it links to with
 * the words it uses. `yours`: your list, so your own pages are named by their address on your site.
 */
function PagesRow({ pages, yours = false }: { pages: Pages; yours?: boolean }) {
  return (
    <tr className="border-b border-line bg-hover/40 max-sm:block">
      <td colSpan={4} className="px-4 py-2.5 max-sm:block">
        <ul className="space-y-2">
          {pages.map((p) => (
            <li key={p.url} className="min-w-0 text-[13px]">
              <a href={p.url} target="_blank" rel="noreferrer" className="break-words underline underline-offset-2">
                {pageName(p)}
              </a>
              {p.rank !== null && <span className="ml-2 text-[12px] text-subtle">page authority {p.rank}</span>}
              {!p.dofollow && (
                <span className="ml-2 text-[12px] text-subtle" title="It asks search engines not to count the link.">
                  nofollow
                </span>
              )}
              <p className="mt-0.5 text-[12.5px] text-muted">
                Links to{" "}
                {p.to.map((t, i) => (
                  <span key={`${t.url} ${i}`}>
                    {i > 0 && ", "}
                    <a href={t.url} target="_blank" rel="noreferrer" className={cn("hover:text-fg hover:underline", t.you && "text-fg")}>
                      {t.you ? (yours ? pathOf(t.url) : "you") : t.name}
                    </a>
                    {t.anchor && <> as “{t.anchor}”</>}
                  </span>
                ))}
              </p>
            </li>
          ))}
        </ul>
      </td>
    </tr>
  );
}

/** Where asking a website stands: in the plan, done, or not suggested (only the best few are, at once). */
function PlanState({ state }: { state: string | null }) {
  if (state === "open") return <Badge tone="info">To do</Badge>;
  if (state === "done") return <Badge tone="good">Done</Badge>;
  if (state === "dismissed") return <span className="text-[13px] text-subtle">Dismissed</span>;
  return <span className="text-[13px] text-subtle">—</span>;
}
