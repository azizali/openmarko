// Competitors (/seo/competitors): who beats the business. It opens on the few that matter: the businesses ahead of you
// most across every channel (and any added by hand), each with how often it's ahead per channel and how many gaps it
// has on you. Everyone else is on the full list (/seo/competitors?channel=maps): one table per channel, a row per
// competitor with how often they're ahead. A competitor opens its own page (/seo/competitors/<id>): what their Google
// Business Profile has that yours doesn't, each gap with what to do, where you're ahead, then every channel at once,
// their result beside yours for every keyword or question. Found for you; one can be added by hand or hidden.
import { useState, type ReactNode } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router";
import { ArrowUp, BadgeCheck, Check, ChevronRight, Globe, MessageSquare, Star, Tags, TrendingUp, type LucideIcon } from "lucide-react";
import { Badge, Button, Card, NewButton, Segmented, StatusMark, cn } from "../../components/ui";
import { LoadError, useToast } from "../../components/Feedback";
import { messageOf } from "../../lib/api";
import { useLoad } from "../../lib/useLoad";
import { locationApi, type Channel, type CompetitorGaps, type CompetitorsPage, type Todo } from "./api";
import { AddCompetitor } from "./AddDrawers";
import { CheckIcon, Source, Units, stack, type CheckId } from "./parts";
import { kindsOf, useAfterCheck } from "./checks";
import { FromCompetitor } from "./FromCompetitor";
import { SeoHeader, useSeo, useSeoHref } from "./Seo";

type Row = CompetitorsPage["rows"][number];
type Cell = Row["cells"][number];

const channels = ["maps", "google", "ai"] as const;
const channelNames: Record<Channel, string> = { maps: "Google Maps", google: "Google search", ai: "AI answers" };
const isChannel = (v: string | null): v is Channel => v === "maps" || v === "google" || v === "ai";
const nounOf = (channel: Channel) => (channel === "ai" ? "questions" : "keywords");

/** What a channel's numbers count, as its table says under the name. */
const unitOf = (channel: Channel, spots: number, engines: number) =>
  ({
    maps: `top-3 spots, out of ${spots}`,
    google: "position on the first page",
    ai: `assistants that name them, out of ${engines}`,
  })[channel];

/** Is their result better? Lower is better on Google; higher everywhere else. */
const ahead = (channel: Channel, c: Cell) =>
  c.theirs !== null && (channel === "google" ? c.yours === null || c.theirs < c.yours : c.theirs > (c.yours ?? 0));

const shown = (channel: Channel, v: number | null) => (v === null ? (channel === "google" ? "Not on page one" : "—") : String(v));

/** A competitor found in results has a place id; ones known only by a domain or a name can't be hidden. */
const hideable = (row: Row) => row.kind === "business" && !row.id.startsWith("domain:") && !row.id.startsWith("name:");

const source = (
  <Source>
    No requests of its own: everyone who shows up in the Maps, Google search and AI answers already collected for your keywords and
    questions.
  </Source>
);

export default function Competitors() {
  const id = useParams()["*"];
  const [params] = useSearchParams();
  // The router hands the rest of the path back already decoded. A channel asked for means the full list.
  if (id) return <CompetitorPage key={id} id={id} />;
  return params.has("channel") ? <CompetitorList /> : <TopList />;
}

/** Each channel's mark, as the checks draw it. */
const checkOf: Record<Channel, CheckId> = { maps: "maps", google: "keywords", ai: "ai" };

type Fact = CompetitorGaps["facts"][number];

/** What to do about a gap, in a line under it. */
const howTo = (f: Fact): string =>
  ({
    reviews: "Ask every customer for a review when the job's done: a short link to your profile makes it one tap.",
    new_reviews: "Ask a few customers every week rather than many at once: Google weighs recent reviews over old ones.",
    rating: "Reply to every review, and fix what the low ones mention.",
    categories: f.missing.length === 1 ? "Add it if it fits what you do." : "Add the ones that fit what you do.",
    website: "Add your website to your Google Business Profile: without one, Google search has nothing of yours to rank.",
    claimed: "Claim your profile on Google, so you can keep it up to date and reply to reviews.",
  })[f.key];

/** Each thing compared, by its own icon, so a gap reads before its words do. */
const factIcons: Record<Fact["key"], LucideIcon> = {
  reviews: MessageSquare,
  new_reviews: TrendingUp,
  rating: Star,
  categories: Tags,
  website: Globe,
  claimed: BadgeCheck,
};

/** A fact's icon on a tile tinted for whose it is: theirs (a gap, the competitors' colour) or yours (a lead, the brand's). */
function FactIcon({ fact, whose }: { fact: Fact; whose: "them" | "you" }) {
  const Icon = factIcons[fact.key];
  return (
    <span
      className={cn(
        "grid size-8 shrink-0 place-items-center rounded-lg",
        whose === "them" ? "bg-check-rivals/15 text-check-rivals" : "bg-accent-soft text-accent",
      )}
      aria-hidden
    >
      <Icon size={16} />
    </span>
  );
}

/** You and them as a pair of bars on one scale: you in the brand's colour, them in the competitors' own. */
function Pair({ fact }: { fact: Fact }) {
  if (!fact.scale) return null;
  const max = Math.max(fact.scale.them, fact.scale.you) || 1;
  const bar = (who: string, value: string, n: number, fill: string, strong: boolean) => (
    <span className="grid grid-cols-[2.75rem_1fr_3.5rem] items-center gap-2 text-[12.5px]">
      <span className="text-muted">{who}</span>
      <span className="h-2 overflow-hidden rounded-full bg-hover">
        <span className={cn("block h-full rounded-full", fill)} style={{ width: `${Math.max(2, (n / max) * 100)}%` }} />
      </span>
      <span className={cn("num text-right", strong ? "font-medium text-fg" : "text-muted")}>{value}</span>
    </span>
  );
  return (
    <span className="mt-2 flex max-w-md flex-col gap-1" role="img" aria-label={`Them ${fact.them}, you ${fact.you}`}>
      {bar("Them", fact.them, fact.scale.them, "bg-check-rivals", fact.behind)}
      {bar("You", fact.you, fact.scale.you, "bg-accent", !fact.behind)}
    </span>
  );
}

/** A section's heading with how many rows it has, in the section's tone. */
function Heading({ children, count, tone, className }: { children: ReactNode; count: number; tone: "bad" | "good"; className?: string }) {
  return (
    <h2 className={cn("mb-2 flex items-center gap-2 text-[15px] font-medium", className)}>
      {children}
      {count > 0 && <Badge tone={tone}>{count}</Badge>}
    </h2>
  );
}

/** What a channel's tile says when the competitor never turns up in its results, naming them so it can't read as you. */
const absent = (name: string): Record<Channel, string> => ({
  maps: `${name} doesn't show up on the map for any of your keywords.`,
  google: `${name} isn't on page one for any of your keywords.`,
  ai: `No assistant names ${name} for any of your questions.`,
});

/** How often they're ahead on each channel, a tile per channel in its own colour. */
function ChannelTiles({
  name,
  found,
  checked,
}: {
  name: string;
  found: { channel: Channel; row: Row }[];
  checked: Record<Channel, number>;
}) {
  return (
    <div className="mb-6 grid gap-2 sm:grid-cols-3">
      {channels.map((ch) => {
        const f = found.find((x) => x.channel === ch);
        // How many keywords or questions the channel has results for: none means it hasn't been checked yet.
        const of = checked[ch];
        return (
          <Card key={ch} className="flex flex-col gap-2">
            <span className="flex items-center gap-2 text-[12.5px] text-muted">
              <CheckIcon check={checkOf[ch]} look="solid" size={13} />
              {channelNames[ch]}
            </span>
            {f && of > 0 ? (
              <>
                <span className="flex items-baseline gap-1.5">
                  <span className={cn("num font-serif text-[30px] leading-none tracking-tight", f.row.ahead ? "text-fg" : "text-muted")}>
                    {f.row.ahead}
                  </span>
                  <span className="text-[12.5px] text-muted">
                    of your {of} {nounOf(ch)} they beat you on
                  </span>
                </span>
                <Units check={checkOf[ch]} count={f.row.ahead} total={of} label={`Ahead of you on ${f.row.ahead} of ${of} ${nounOf(ch)}`} />
              </>
            ) : (
              <span className="text-[13px] text-muted">{of > 0 ? absent(name)[ch] : "Not checked yet."}</span>
            )}
          </Card>
        );
      })}
    </div>
  );
}

/** The To-do list's fix for a gap, when it made one: only categories have a kind of their own (a profile change). */
const fixFor = (f: Fact, list: Todo[]) =>
  f.key === "categories"
    ? list.find((s) => s.kind === "profile_change" && (s.payload as { field?: string }).field === "categories")
    : undefined;

// ---------- The few that matter ----------

function TopList() {
  const { orgId, location, can } = useSeo();
  const page = useLoad(() => locationApi(orgId, location.id).results.competitors.top.get(), [orgId, location.id]);
  useAfterCheck(kindsOf.competitors, page.reload);
  const [adding, setAdding] = useState(false);
  const href = useSeoHref();
  const data = page.data;
  const list = data?.competitors ?? [];
  const checked = !!data && (data.of.maps > 0 || data.of.google > 0 || data.of.ai > 0);
  const all = list.length + (data?.others ?? 0);

  return (
    <>
      <SeoHeader
        tab="competitors"
        sub={
          !checked
            ? "Who beats you, and what they have that you don't."
            : list.length
              ? "The businesses ahead of you most, and what they have that you don't."
              : "No business is ahead of you anywhere."
        }
        actions={can("track") && <NewButton onClick={() => setAdding(true)}>Add competitor</NewButton>}
      />
      <LoadError what="competitors">{page.error}</LoadError>
      {data && !checked && (
        <Card className="text-center">
          <p className="text-[14px] font-medium">Competitors appear after the first check.</p>
          <p className="mt-1 text-[13px] text-muted">Everyone who shows up for your keywords and questions is compared with you.</p>
        </Card>
      )}
      {data && checked && (
        <>
          {list.length > 0 && (
            <Card pad={false} className="divide-y divide-line">
              {list.map((c) => {
                const gaps = c.facts.filter((f) => f.behind).length;
                return (
                  <Link
                    key={c.id}
                    to={href(`/seo/competitors/${encodeURIComponent(c.id)}`)}
                    className="flex items-center gap-3 px-4 py-3.5 first:rounded-t-xl last:rounded-b-xl hover:bg-hover"
                  >
                    <span
                      className="grid size-9 shrink-0 place-items-center rounded-lg bg-check-rivals/15 text-[14px] font-semibold text-check-rivals"
                      aria-hidden
                    >
                      {c.name.trim().charAt(0).toUpperCase()}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="flex flex-wrap items-center gap-1.5">
                        <span className="truncate font-medium">{c.name}</span>
                        {c.rating != null && (
                          <span className="num inline-flex items-center gap-0.5 text-[12.5px] text-muted">
                            <Star size={12} className="fill-current text-warn" aria-hidden />
                            {c.rating.toFixed(1)}
                            {c.reviewCount != null && <span>({c.reviewCount.toLocaleString("en-US")})</span>}
                          </span>
                        )}
                        {c.addedByYou && <Badge>Added by you</Badge>}
                      </span>
                      <span className="mt-1 flex flex-wrap gap-x-3 gap-y-1 text-[12.5px] text-muted">
                        {channels.map((ch) => (
                          <span key={ch} className="num inline-flex items-center gap-1">
                            <CheckIcon check={checkOf[ch]} size={12} />
                            <span className="sr-only">{channelNames[ch]}:</span>
                            {c.ahead[ch] ? (
                              <>
                                Ahead on <span className="font-medium text-fg">{c.ahead[ch]}</span> of {data.of[ch]}
                              </>
                            ) : (
                              "Not ahead"
                            )}
                          </span>
                        ))}
                      </span>
                    </span>
                    {data.compared && (
                      <Badge tone={gaps ? "bad" : "good"} className="num shrink-0">
                        {gaps ? `${gaps} ${gaps === 1 ? "gap" : "gaps"}` : "No gaps"}
                      </Badge>
                    )}
                    <ChevronRight size={16} className="shrink-0 text-subtle" aria-hidden />
                  </Link>
                );
              })}
            </Card>
          )}
          {!data.compared && list.length > 0 && (
            <p className="mt-3 text-[13px] text-muted">
              Pick your business on Google in{" "}
              <Link to={href("/seo/settings")} className="underline underline-offset-2">
                Search settings
              </Link>{" "}
              to see what they have that you don't.
            </p>
          )}
          {all > list.length && (
            <Link
              to={href("/seo/competitors?channel=maps")}
              className="mt-3 inline-flex items-center gap-0.5 text-[13px] text-muted underline-offset-2 hover:text-fg hover:underline"
            >
              All {all} competitors, keyword by keyword
              <ChevronRight size={13} aria-hidden />
            </Link>
          )}
        </>
      )}
      {source}
      <AddCompetitor open={adding} onClose={() => setAdding(false)} known={list.map((c) => c.name)} onAdded={() => void page.reload()} />
    </>
  );
}

/** What their profile has that yours doesn't, each with what to do; then where you're ahead. */
function Gaps({ facts }: { facts: Fact[] }) {
  const { orgId, location } = useSeo();
  const href = useSeoHref();
  const plan = useLoad(() => locationApi(orgId, location.id).todos.get(), [orgId, location.id]);
  const behind = facts.filter((f) => f.behind);
  // Only where you're actually ahead: an equal number isn't worth a line.
  const leads = facts.filter((f) => !f.behind && f.them !== f.you);
  return (
    <>
      <Heading count={behind.length} tone="bad">
        They have, you don't
      </Heading>
      {behind.length === 0 ? (
        <Card className="flex items-center gap-3">
          <StatusMark tone="good" kind="check" size={28} />
          <p className="text-[13.5px]">Nothing on their Google Business Profile beats yours.</p>
        </Card>
      ) : (
        <Card pad={false} className="divide-y divide-line">
          {behind.map((f) => {
            const open = fixFor(f, plan.data?.open ?? []);
            const done = fixFor(f, plan.data?.done ?? []);
            return (
              <div key={f.key} className="flex items-start gap-3 px-4 py-4">
                <FactIcon fact={f} whose="them" />
                <span className="min-w-0 flex-1">
                  <span className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
                    <span className="text-[14px] font-medium">{f.label}</span>
                    {open ? (
                      <Link
                        to={href("/seo/plan?from=profile")}
                        className="inline-flex h-8 shrink-0 items-center rounded-lg bg-accent px-3 text-[13px] font-medium text-white hover:opacity-90"
                      >
                        See the fix
                      </Link>
                    ) : done ? (
                      <Badge tone="good">
                        <Check size={12} aria-hidden /> Fixed
                      </Badge>
                    ) : null}
                  </span>
                  {f.scale ? (
                    <Pair fact={f} />
                  ) : (
                    <span className="num mt-1 block text-[13px] text-muted">
                      Them <span className="font-medium text-fg">{f.them}</span>, you {f.you}
                    </span>
                  )}
                  {f.missing.length > 0 && (
                    <span className="mt-2.5 flex flex-wrap gap-1.5">
                      {f.missing.map((c) => (
                        <Badge key={c} tone="accent">
                          {c}
                        </Badge>
                      ))}
                    </span>
                  )}
                  <span className="mt-2 block text-[13px] text-muted">{howTo(f)}</span>
                </span>
              </div>
            );
          })}
        </Card>
      )}
      {leads.length > 0 && (
        <>
          <Heading count={leads.length} tone="good" className="mt-8">
            Where you're ahead
          </Heading>
          <Card pad={false} className="divide-y divide-line">
            {leads.map((f) => (
              <div key={f.key} className="flex items-center gap-3 px-4 py-3 text-[14px]">
                <FactIcon fact={f} whose="you" />
                <span className="flex-1">{f.label}</span>
                <span className="num text-[13px] text-muted">
                  You <span className="font-medium text-accent">{f.you}</span>, them {f.them}
                </span>
              </div>
            ))}
          </Card>
        </>
      )}
    </>
  );
}

function useCompetitors(channel: Channel) {
  const { orgId, location } = useSeo();
  const page = useLoad(
    () => locationApi(orgId, location.id).results.competitors.get({ query: { channel } }),
    [orgId, location.id, channel],
  );
  useAfterCheck(kindsOf.competitors, page.reload);
  return page;
}

const th = stack.pad;

// ---------- Everyone ----------

function CompetitorList() {
  const { orgId, location, can } = useSeo();
  const [params, setParams] = useSearchParams();
  const asked = params.get("channel");
  const channel: Channel = isChannel(asked) ? asked : "maps";
  const page = useCompetitors(channel);
  const [adding, setAdding] = useState(false);
  const toast = useToast();
  const href = useSeoHref();
  const navigate = useNavigate();

  const pick = (c: Channel) =>
    setParams(
      (p) => {
        p.set("channel", c);
        return p;
      },
      { replace: true },
    );
  const unset = async (overrideId: string, done: string) => {
    const r = await locationApi(orgId, location.id).competitors.overrides({ overrideId }).delete();
    if (r.error) return toast.error(messageOf(r.error), "Could not change it");
    toast.success(done);
    void page.reload();
  };

  const data = page.data;
  const spots = location.gridSize * location.gridSize;
  const unit = unitOf(channel, spots, location.engines.length);
  const noun = nounOf(channel);
  const total = data?.columns.length ?? 0;
  const beating = data?.rows.filter((r) => r.ahead > 0).length ?? 0;
  // The ones ahead of you first, most ahead first; the rest keep the order they came in.
  const rows = data?.rows.toSorted((a, b) => b.ahead - a.ahead) ?? [];

  return (
    <>
      <SeoHeader
        tab="competitors"
        title="All competitors"
        trail={[{ label: "All competitors" }]}
        sub={
          !data || !total
            ? "Who beats you, keyword by keyword."
            : beating
              ? `${beating} ahead of you on at least one of ${total} ${noun}.`
              : `No one is ahead of you on your ${total} ${noun}.`
        }
        actions={can("track") && <NewButton onClick={() => setAdding(true)}>Add competitor</NewButton>}
      />
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <Segmented<Channel>
          label="Where people searched"
          value={channel}
          onChange={pick}
          options={channels.map((id) => ({ id, label: channelNames[id] }))}
        />
        <span className="text-[12.5px] text-muted">Compared by {unit}</span>
      </div>
      <LoadError what="competitors">{page.error}</LoadError>
      {data && (
        <>
          {data.columns.length === 0 ? (
            <Card className="text-center">
              <p className="text-[14px] font-medium">Competitors appear after the first check.</p>
              <p className="mt-1 text-[13px] text-muted">Everyone who shows up for your {noun} is compared with you.</p>
            </Card>
          ) : (
            <Card pad={false} className="overflow-x-auto">
              <table role="table" className={stack.table}>
                <thead role="rowgroup" className={stack.head}>
                  <tr className="border-b border-line text-left text-[12.5px] text-muted">
                    <th className={cn(th, "pl-4")}>Competitor</th>
                    <th className={th}>Ahead of you on</th>
                    <th className={th}>Where they beat you most</th>
                    <th className="w-8" />
                  </tr>
                </thead>
                <tbody role="rowgroup" className={stack.body}>
                  {data.rows.length === 0 && (
                    <tr>
                      <td colSpan={4} className="px-4 py-6 text-center text-muted">
                        Nobody else shows up here yet.
                      </td>
                    </tr>
                  )}
                  {rows.map((row) => {
                    const to = href(`/seo/competitors/${encodeURIComponent(row.id)}?channel=${channel}`);
                    const labels = new Map(data.columns.map((c) => [c.id, c.label]));
                    const wins = row.cells.filter((c) => ahead(channel, c)).map((c) => labels.get(c.id));
                    return (
                      <tr
                        key={row.id}
                        role="row"
                        className={cn("cursor-pointer border-b border-line last:border-0 hover:bg-hover", stack.row)}
                        onClick={() => navigate(to)}
                      >
                        <td role="cell" className={cn(th, "pl-4", stack.first)}>
                          <span className="flex flex-wrap items-center gap-1.5">
                            <Link to={to} onClick={(e) => e.stopPropagation()} className="font-medium underline-offset-2 hover:underline">
                              {row.name}
                            </Link>
                            {row.kind === "directory" && <Badge>Directory</Badge>}
                            {row.addedByYou && <Badge>Added by you</Badge>}
                          </span>
                          {/* A directory's name is its domain already. */}
                          {row.domain && row.domain !== row.name && <span className="block text-[12px] text-muted">{row.domain}</span>}
                        </td>
                        <td role="cell" data-label="Ahead of you on" className={cn(th, stack.cell)}>
                          {row.ahead ? (
                            <span className="flex items-center gap-2">
                              <span className="hidden h-1.5 w-20 overflow-hidden rounded-full bg-hover sm:block" aria-hidden>
                                <span className="block h-full rounded-full bg-fg/60" style={{ width: `${(row.ahead / total) * 100}%` }} />
                              </span>
                              <span className="num whitespace-nowrap">
                                {row.ahead} of {total}
                              </span>
                            </span>
                          ) : (
                            <span className="text-muted">Not ahead</span>
                          )}
                        </td>
                        {/* Empty for a competitor who isn't ahead, and left out of a phone's stacked row. */}
                        <td
                          role="cell"
                          data-label="Where they beat you"
                          className={cn(
                            th,
                            "max-w-64 truncate text-muted",
                            wins.length ? stack.cell : stack.hide,
                            "max-sm:max-w-none max-sm:whitespace-normal",
                          )}
                        >
                          {wins.slice(0, 2).join(", ") + (wins.length > 2 ? ` +${wins.length - 2}` : "")}
                        </td>
                        <td role="cell" className={cn("pr-3", stack.hide)}>
                          <ChevronRight size={15} className="text-subtle" aria-hidden />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
                {rows.length > 0 && (
                  <tfoot role="rowgroup" className={stack.body}>
                    <tr role="row" className={cn(stack.total, stack.row)}>
                      <td role="cell" className={cn(th, "pl-4", stack.first)}>
                        All {rows.length} competitors
                      </td>
                      <td role="cell" data-label="Ahead of you" className={cn(th, stack.cell)}>
                        <span className="font-normal">{beating ? `${beating} ahead of you` : "No one ahead"}</span>
                      </td>
                      <td role="cell" className={cn(th, stack.hide)} />
                      <td role="cell" className={stack.hide} />
                    </tr>
                  </tfoot>
                )}
              </table>
            </Card>
          )}
          <Exceptions
            title="Added by you"
            items={data.added}
            action="Remove"
            canChange={can("track")}
            onChange={(o) => void unset(o.overrideId, `Removed ${o.name}`)}
          />
          <Exceptions
            title="Hidden"
            items={data.hidden}
            action="Unhide"
            canChange={can("track")}
            onChange={(o) => void unset(o.overrideId, `${o.name} is back`)}
          />
        </>
      )}
      {source}
      <AddCompetitor
        open={adding}
        onClose={() => setAdding(false)}
        known={data?.rows.map((r) => r.name) ?? []}
        onAdded={() => void page.reload()}
      />
    </>
  );
}

type Exception = CompetitorsPage["added"][number];

function Exceptions({
  title,
  items,
  action,
  canChange,
  onChange,
}: {
  title: string;
  items: Exception[];
  action: string;
  canChange: boolean;
  onChange: (o: Exception) => void;
}) {
  if (!items.length) return null;
  return (
    <section className="mt-6">
      <h2 className="mb-2 text-[13px] font-medium text-muted">{title}</h2>
      <ul className="divide-y divide-line rounded-xl border border-line bg-surface">
        {items.map((o) => (
          <li key={o.overrideId} className="flex items-center justify-between gap-3 px-4 py-2.5 text-[13.5px]">
            <span className="truncate">{o.name}</span>
            {canChange && (
              <Button variant="ghost" size="sm" onClick={() => onChange(o)}>
                {action}
              </Button>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}

// ---------- One competitor ----------

/** What you can take from this business (FromCompetitor.tsx), from its full profile. */
function TakeFrom({ placeId }: { placeId: string }) {
  const { orgId, location } = useSeo();
  const page = useLoad(() => locationApi(orgId, location.id).places({ placeId }).get(), [orgId, location.id, placeId]);
  if (!page.data) return null;
  return (
    <div className="mt-8">
      <FromCompetitor p={page.data} onChanged={async () => void (await page.reload())} />
    </div>
  );
}

function CompetitorPage({ id }: { id: string }) {
  const { orgId, location, can } = useSeo();
  const toast = useToast();
  const href = useSeoHref();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const from = params.get("channel");
  const back = href(`/seo/competitors${isChannel(from) ? `?channel=${from}` : ""}`);
  const maps = useCompetitors("maps");
  const google = useCompetitors("google");
  const ai = useCompetitors("ai");
  const pages = { maps, google, ai };
  const isPlace = !id.startsWith("domain:") && !id.startsWith("name:");
  // Only a place has a profile to compare; a site or a name skips it.
  const gaps = useLoad(
    () =>
      isPlace
        ? locationApi(orgId, location.id).results.competitors({ placeId: id }).gaps.get()
        : Promise.resolve({ data: null, error: null }),
    [orgId, location.id, id],
  );

  const error = maps.error ?? google.error ?? ai.error;
  if (error) return <LoadError what="this competitor">{error}</LoadError>;
  if (!maps.data || !google.data || !ai.data) return null;

  const found = channels
    .map((c) => ({ channel: c, data: pages[c].data!, row: pages[c].data!.rows.find((r) => r.id === id) }))
    .filter((x): x is { channel: Channel; data: CompetitorsPage; row: Row } => !!x.row);
  const any = found[0]?.row;
  const added = maps.data.added.find((a) => a.placeId === id);

  if (!any)
    return (
      <>
        <SeoHeader tab="competitors" title="Competitor not found" trail={[{ label: "Not found" }]} sub="" switcher={false} />
        <Card>
          <p className="text-[13.5px]">They don't show up against {location.name} now, or they're hidden.</p>
          <Link to={back} className="mt-2 inline-block text-[13px] underline underline-offset-2">
            All competitors
          </Link>
        </Card>
      </>
    );

  const hide = async () => {
    const r = await locationApi(orgId, location.id).competitors.overrides.post({ action: "hidden", placeId: id });
    if (r.error) return toast.error(messageOf(r.error), "Could not hide");
    toast.success(`Hid ${any.name}`, "Unhide it from the list of competitors.");
    navigate(back);
  };
  const remove = async (overrideId: string) => {
    const r = await locationApi(orgId, location.id).competitors.overrides({ overrideId }).delete();
    if (r.error) return toast.error(messageOf(r.error), "Could not remove");
    toast.success(`Removed ${any.name}`);
    navigate(back);
  };

  const spots = location.gridSize * location.gridSize;
  // Only where they lead: "Ahead of you on 3 of 6 AI answers questions."
  const leads = found
    .filter((f) => f.row.ahead > 0)
    .map((f) => `${f.row.ahead} of ${f.data.columns.length} ${channelNames[f.channel]} ${nounOf(f.channel)}`);
  const sub = leads.length ? `Ahead of you on ${leads.join(" and ")}.` : "Not ahead of you anywhere.";
  return (
    <>
      <SeoHeader
        tab="competitors"
        title={any.name}
        trail={[...(isChannel(from) ? [{ label: "All competitors", to: back }] : []), { label: any.name }]}
        switcher={false}
        sub={sub}
        actions={
          <>
            {can("track") && added && (
              <Button variant="ghost" onClick={() => void remove(added.overrideId)}>
                Remove
              </Button>
            )}
            {can("track") && !added && hideable(any) && (
              <Button variant="ghost" onClick={() => void hide()}>
                Hide
              </Button>
            )}
          </>
        }
      />
      <div className="mb-5 flex flex-wrap items-center gap-2 text-[13px]">
        {gaps.data?.rating != null && (
          <span className="num inline-flex items-center gap-1 text-muted">
            <Star size={13} className="fill-current text-warn" aria-hidden />
            {gaps.data.rating.toFixed(1)} stars
            {gaps.data.reviewCount != null && `, ${gaps.data.reviewCount.toLocaleString("en-US")} reviews`}
          </span>
        )}
        {any.kind === "directory" && <Badge>Directory</Badge>}
        {any.addedByYou && <Badge>Added by you</Badge>}
        {any.domain && any.domain !== any.name && <span className="text-muted">{any.domain}</span>}
        {isPlace && any.kind === "business" && (
          <Link
            to={href(`/seo/maps/places/${id}`)}
            className="inline-flex items-center gap-0.5 text-muted underline-offset-2 hover:text-fg hover:underline"
          >
            Their Google Business Profile
            <ChevronRight size={13} aria-hidden />
          </Link>
        )}
      </div>
      <ChannelTiles
        name={any.name}
        found={found}
        checked={{ maps: maps.data.columns.length, google: google.data.columns.length, ai: ai.data.columns.length }}
      />
      {gaps.data?.compared && <Gaps facts={gaps.data.facts} />}
      {isPlace && any.kind === "business" && <TakeFrom placeId={id} />}
      {gaps.data?.compared && <h2 className="mt-8 mb-2 text-[15px] font-medium">Keyword by keyword</h2>}
      {/* One card, a section per channel they show up in, as the overview's breakdown reads. */}
      <Card pad={false} className="divide-y divide-line">
        {found.map((f) => (
          <section key={f.channel} aria-labelledby={`in-${f.channel}`} className="px-4 pt-4 pb-2">
            <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
              <h2 id={`in-${f.channel}`} className="text-[14px] font-medium">
                {channelNames[f.channel]}
              </h2>
              <span className="text-[12.5px] text-muted">
                {f.row.ahead ? `Ahead of you on ${f.row.ahead} of ${f.data.columns.length} ${nounOf(f.channel)}` : "Not ahead of you"}
              </span>
            </div>
            <p className="mt-0.5 text-[12.5px] text-muted">Compared by {unitOf(f.channel, spots, location.engines.length)}</p>
            <Columns channel={f.channel} row={f.row} data={f.data} placeId={isPlace ? id : null} />
          </section>
        ))}
      </Card>
      {source}
    </>
  );
}

/** Their result beside yours for every keyword or question, the ones they win first. Each opens that keyword's page. */
function Columns({ channel, row, data, placeId }: { channel: Channel; row: Row; data: CompetitorsPage; placeId: string | null }) {
  const href = useSeoHref();
  const labels = new Map(data.columns.map((c) => [c.id, c.label]));
  const cells = row.cells.toSorted((a, b) => Number(ahead(channel, b)) - Number(ahead(channel, a)));
  const link = (cellId: string): string =>
    channel === "maps"
      ? href(`/seo/maps/${cellId}${placeId ? `?who=${placeId}` : ""}`)
      : channel === "google"
        ? href(`/seo/keywords/${cellId}`)
        : href(`/seo/ai/${cellId}`);
  return (
    <div className="mt-2 overflow-x-auto">
      <table className="w-full text-[13.5px]">
        <thead>
          <tr className="text-left text-[12px] text-muted">
            <th className="py-2 font-normal">{channel === "ai" ? "Question" : "Keyword"}</th>
            <th className="py-2 text-right font-normal">Them</th>
            <th className="py-2 pl-3 text-right font-normal">You</th>
          </tr>
        </thead>
        <tbody>
          {cells.map((c) => {
            const wins = ahead(channel, c);
            return (
              <tr key={c.id} className="border-t border-line">
                <td className="py-2 pr-3">
                  <Link to={link(c.id)} className="underline-offset-2 hover:underline">
                    {wins && <ArrowUp size={12} className="mr-1 inline align-[-1px] text-bad" aria-hidden />}
                    {labels.get(c.id)}
                    {wins && <span className="sr-only"> (they're ahead)</span>}
                  </Link>
                </td>
                <Num strong={wins}>{shown(channel, c.theirs)}</Num>
                <td className="num py-2 pl-3 text-right whitespace-nowrap">{shown(channel, c.yours)}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function Num({ strong, children }: { strong: boolean; children: ReactNode }) {
  return <td className={cn("num py-2 text-right whitespace-nowrap", strong ? "font-medium" : "text-muted")}>{children}</td>;
}
