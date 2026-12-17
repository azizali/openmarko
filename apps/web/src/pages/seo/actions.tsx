// Actions: the to-dos every play writes, as cards to act on. The To-do list (/seo/plan) lists them all
// grouped by play. Each card says what to do, why, which checks it should move and
// where it came from, and is applied with its button right on the card. One done by hand (a listing, a site fix, links, a redirect) is
// marked done instead. An applied one stays in place saying so, with Undo, and is listed under Done from the next visit.
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Link } from "react-router";
import { Check, ChevronRight, Copy } from "lucide-react";
import { Badge, Button, Card, Checkbox, StatusMark, Textarea, cn, fmt } from "../../components/ui";
import { Feedback, useFeedback, useToast } from "../../components/Feedback";
import { fmtDate, messageOf } from "../../lib/api";
import { seoApi, type Todo } from "./api";
import { CheckIcon } from "./parts";
import { announceCountsChanged } from "./navCounts";
import { ConfirmedLine } from "./confirmed";
import { useSeo, useSeoHref, useSeoNavigate } from "./Seo";

export type Helps = "maps" | "keywords" | "ai";
export type Source = Todo["source"];

/** Where an action should move you, as its card says it: "for Google Maps and AI answers". */
export const helpsNames: Record<Helps, string> = { maps: "Google Maps", keywords: "Google search", ai: "AI answers" };
/** Where actions come from, as the To-do list's filter names them. */
export const sourceNames: Record<Source, string> = {
  audit: "Site audit",
  profile: "Google Business Profile",
  tracking: "Tracking",
  listings: "Listings",
  key_pages: "Key pages",
  backlinks: "Backlinks",
};

/** What each kind of action is called, its button, and what it says once done. */
/** `how` is who makes the change and where, as a list row says it under the title. */
const kinds: Record<string, { label: string; action: string; done: string; how: string; needs: "track" | "publish" }> = {
  track_keyword: {
    label: "Track a keyword",
    action: "Track it",
    done: "Tracking. First result in a few minutes.",
    how: "One click",
    needs: "track",
  },
  track_question: {
    label: "Track an AI question",
    action: "Track it",
    done: "Tracking. First answers in a few minutes.",
    how: "One click",
    needs: "track",
  },
  profile_change: {
    label: "Change your Google Business Profile",
    action: "Apply to Google",
    done: "Sent to Google. Changes can take a day to show.",
    how: "One click, we send it to Google",
    needs: "publish",
  },
  post: {
    label: "Post on your Google Business Profile",
    action: "Publish",
    done: "Published on your Google Business Profile.",
    how: "One click, published on your profile",
    needs: "publish",
  },
  listing: {
    label: "Get listed",
    action: "Mark as done",
    done: "Marked as done.",
    how: "On another site, you sign up",
    needs: "track",
  },
  site_fix: {
    label: "Fix your website",
    action: "Mark as done",
    done: "Marked as done. The next site audit checks it.",
    how: "On your website, you make the change",
    needs: "track",
  },
  add_link: {
    label: "Add links on your website",
    action: "Mark as done",
    done: "Marked as done. The next site audit finds the links.",
    how: "On your website, you add the links",
    needs: "track",
  },
  get_link: {
    label: "Get a link to your website",
    action: "Mark as done",
    done: "Marked as done. The next backlinks read finds the link.",
    how: "On another site, you ask for the link",
    needs: "track",
  },
  redirect: {
    label: "Redirect a page that's gone",
    action: "Mark as done",
    done: "Marked as done. The next backlinks read checks it.",
    how: "On your website, you add the redirect",
    needs: "track",
  },
  // Replies are written on the Reviews page, so its button goes there; the to-do leaves by itself once none is left.
  review_replies: {
    label: "Reply to your Google reviews",
    action: "Reply to reviews",
    done: "Marked as done.",
    how: "You read the drafts and post them",
    needs: "publish",
  },
};
export const kindOf = (s: Todo) => kinds[s.kind] ?? kinds.listing!;

/** "a, b and c". */
export const list = (names: string[]) => (names.length < 2 ? (names[0] ?? "") : `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`);
/** "Google Maps and AI answers": every check an action should move. */
export const helpsLine = (s: Todo) => list(s.helpsAll.map((h) => helpsNames[h as Helps] ?? h));

/**
 * To-dos, keeping the ones applied on this visit where they were (saying what happened, with Undo) instead of jumping
 * to Done. As `cards` (a play's own), each is a card; as a `list` (the To-do list), they're numbered rows in one card,
 * best first. `openId` starts that one with its details open, scrolled to. `empty` is what to say when none are shown.
 */
export function ActionList({
  open,
  onChange,
  empty,
  variant = "cards",
  openId,
}: {
  open: Todo[];
  onChange: () => Promise<void>;
  empty: ReactNode;
  variant?: "cards" | "list";
  openId?: string | null;
}) {
  const [settled, setSettled] = useState<Record<string, { s: Todo; at: number }>>({});
  const shown: { s: Todo; applied: boolean }[] = open.filter((s) => !settled[s.id]).map((s) => ({ s, applied: false }));
  for (const { s, at } of Object.values(settled).toSorted((a, b) => a.at - b.at))
    shown.splice(Math.min(at, shown.length), 0, { s, applied: true });

  const applied = async (s: Todo) => {
    setSettled((m) => ({ ...m, [s.id]: { s, at: shown.findIndex((x) => x.s.id === s.id) } }));
    await onChange();
  };
  const undone = async (s: Todo) => {
    setSettled((m) => Object.fromEntries(Object.entries(m).filter(([id]) => id !== s.id)));
    await onChange();
  };
  if (shown.length === 0) return <Card className="text-center">{empty}</Card>;
  const card = (x: (typeof shown)[number], n?: number) => (
    <TodoCard
      key={x.s.id}
      s={x.s}
      n={n}
      start={x.s.id === openId}
      applied={x.applied}
      onApplied={applied}
      onUndone={undone}
      onChange={onChange}
    />
  );
  if (variant === "list")
    return (
      <Card pad={false} className="overflow-hidden">
        <ol className="divide-y divide-line">{shown.map((x, i) => card(x, i + 1))}</ol>
      </Card>
    );
  return <div className="space-y-3">{shown.map((x) => card(x))}</div>;
}

/**
 * One to-do, ready to apply: what to do, why, which ranking it helps, and its button. What it was based on (a post's
 * text, to edit before it goes out; a profile change's before and after; a site fix's steps and what to paste) opens
 * in place under its details link. Once applied it says so in place, with Undo. With `n` it's a numbered row of the
 * To-do list, saying how it gets done; without, a card of its own. `start` opens its details and scrolls to it.
 */
function TodoCard({
  s,
  n,
  start = false,
  applied,
  onApplied,
  onUndone,
  onChange,
}: {
  s: Todo;
  n?: number;
  start?: boolean;
  applied: boolean;
  onApplied: (s: Todo) => Promise<void>;
  onUndone: (s: Todo) => Promise<void>;
  onChange: () => Promise<void>;
}) {
  const { orgId, location, can } = useSeo();
  const go = useSeoNavigate();
  const toast = useToast();
  const fb = useFeedback();
  const k = kindOf(s);
  const draft = s.kind === "post" ? String((s.payload as { text?: string }).text ?? "") : null;
  const [text, setText] = useState(draft ?? "");
  const choices = choicesOf(s);
  const [keep, setKeep] = useState<string[]>([]);
  const [details, setDetails] = useState(start);
  const [busy, setBusy] = useState(false);
  const self = useRef<HTMLElement | null>(null);
  const place = (el: HTMLElement | null) => {
    self.current = el;
  };
  // Opened from elsewhere (the dashboard's "See steps"): bring it into view once.
  useEffect(() => {
    if (start) self.current?.scrollIntoView({ block: "start", behavior: "smooth" });
  }, [start]);
  const allowed = can(k.needs);
  const blocked = s.needsProfile && !location.profileLinked;
  const one = seoApi(orgId).todos({ todoId: s.id });

  const act = async (what: "apply" | "dismiss") => {
    setBusy(true);
    fb.clear();
    const body = choices ? { keep } : draft !== null && text !== draft ? { text } : {};
    const r = what === "apply" ? await one.apply.post(body) : await one.dismiss.post();
    setBusy(false);
    if (r.error) {
      const needsProfile = (r.error.value as { details?: { needs?: string } } | undefined)?.details?.needs === "profile.manage";
      return fb.fail(
        needsProfile ? "Link this location's Google Business Profile in Search settings first." : messageOf(r.error),
        what === "apply" ? "Could not apply" : "Could not dismiss",
      );
    }
    setDetails(false);
    announceCountsChanged();
    if (what === "apply") await onApplied(s);
    else await onChange();
  };
  const undo = async () => {
    setBusy(true);
    const r = await one.undo.post();
    setBusy(false);
    if (r.error) return toast.error(messageOf(r.error), "Could not undo");
    announceCountsChanged();
    await onUndone(s);
  };

  // A post goes out under the business's name, so its text is read before Publish; what a competitor offers is
  // ticked by the owner, who alone knows what they offer.
  const mustReview = (draft !== null || !!choices) && !details;
  const detailsLabel =
    s.kind === "site_fix"
      ? "How to fix it"
      : s.kind === "add_link"
        ? "How to add them"
        : s.kind === "get_link"
          ? "How to get it"
          : s.kind === "redirect"
            ? "How to redirect it"
            : s.kind === "profile_change"
              ? "See the change"
              : "Details";
  const toggle = (
    <button
      type="button"
      onClick={() => setDetails(!details)}
      aria-expanded={details}
      className={cn("inline-flex min-h-8 items-center gap-1 text-[13px] hover:text-fg", details ? "text-fg" : "text-muted")}
    >
      {details ? "Hide details" : detailsLabel}
      <ChevronRight size={14} aria-hidden className={cn("transition-transform", details && "rotate-90")} />
    </button>
  );
  // Why it helps reads in its details, so the list is titles and buttons; a to-do with no details (replies, which open
  // Reviews) says it in place.
  const inline = s.kind === "review_replies";
  const why = <p className="mt-0.5 max-w-[68ch] text-[13px] text-muted">{s.why}</p>;
  const panel = details && !applied && (
    <div className="anim-fade mt-3 border-t border-line pt-3">
      {!inline && <p className="mb-3 max-w-[68ch] text-[13.5px]">{s.why}</p>}
      <p className="text-[12.5px] font-medium">Based on</p>
      <ul className="mt-1.5 space-y-1 text-[13.5px] break-words text-muted">
        {s.evidence.map((e) => (
          <li key={e} className="flex gap-2">
            <span className="mt-[9px] size-1 shrink-0 rounded-full bg-subtle" />
            <span className="min-w-0">{e}</span>
          </li>
        ))}
      </ul>
      {choices ? (
        <ChooseList choices={choices} keep={keep} onChange={setKeep} disabled={!allowed || blocked} />
      ) : (
        s.kind === "profile_change" && <BeforeAfter payload={s.payload as ProfileChange} />
      )}
      {s.kind === "site_fix" && <SiteFixSteps fix={s.payload as SiteFix} />}
      {s.kind === "add_link" && <LinkSteps link={s.payload as LinkToAdd} />}
      {s.kind === "get_link" && <GetLinkSteps link={s.payload as LinkToGet} />}
      {s.kind === "redirect" && <RedirectSteps redirect={s.payload as Redirect} />}
      {draft !== null && (
        <label className="mt-4 block">
          <span className="text-[12.5px] font-medium">The post (edit it if you like)</span>
          <Textarea
            className="mt-1.5 w-full"
            rows={4}
            value={text}
            onChange={(e) => setText(e.target.value)}
            disabled={!allowed || blocked}
          />
        </label>
      )}
    </div>
  );
  const buttons = applied ? (
    <>
      <Badge tone="good" className="min-h-7 px-2.5 text-[13px]">
        <Check size={14} aria-hidden /> {k.done}
      </Badge>
      {can(k.needs) && (
        <Button variant="ghost" size="sm" onClick={() => void undo()} disabled={busy}>
          Undo
        </Button>
      )}
    </>
  ) : (
    <>
      {allowed && blocked && (
        <>
          <span className="text-[13px] text-muted">Needs your Google Business Profile linked.</span>
          {can("manage") && (
            <Button size="sm" onClick={() => go("/seo/settings")}>
              Link it
            </Button>
          )}
        </>
      )}
      {can("track") && s.kind !== "review_replies" && (
        <Button variant="ghost" size={n ? "sm" : "md"} onClick={() => void act("dismiss")} disabled={busy}>
          Not now
        </Button>
      )}
      {allowed && !blocked && (
        <Button
          variant={s.byHand ? "secondary" : "primary"}
          size={n ? "sm" : "md"}
          onClick={() => (s.kind === "review_replies" ? go("/seo/reviews") : mustReview ? setDetails(true) : void act("apply"))}
          disabled={busy || (draft !== null && details && text.trim().length < 20) || (!!choices && details && !keep.length)}
        >
          {mustReview
            ? choices
              ? `Choose ${choices.what}`
              : "Review the post"
            : choices
              ? keep.length
                ? `Add ${keep.length} to Google`
                : `Tick the ${choices.what} you offer`
              : k.action}
        </Button>
      )}
    </>
  );

  if (n !== undefined)
    return (
      <li ref={place} className={cn("flex scroll-mt-6 gap-3 px-4 py-4 sm:gap-4 sm:px-5", details && "bg-bg/60")}>
        {applied ? <StatusMark tone="good" kind="check" size={24} label="Done" className="mt-px" /> : <Numbered n={n} className="mt-px" />}
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
            <div className="min-w-0 flex-1 basis-72">
              <h3 className="text-[14px] leading-snug font-medium text-balance">{s.title}</h3>
              {inline && why}
              {/* Which ranking it helps, with its details link beside it: one line under the title, not a row of its own. */}
              <div className="mt-0.5 flex flex-wrap items-center gap-x-4 text-[12.5px] text-muted">
                <span className="inline-flex items-center gap-1">
                  <span className="inline-flex items-center gap-1">
                    {s.helpsAll.map((h) => (
                      <HelpsIcon key={h} helps={h} />
                    ))}
                  </span>
                  Helps {helpsLine(s)}
                </span>
                {/* Replies open Reviews, so they have no details link, unless opened from elsewhere: then it closes them. */}
                {!applied && (!inline || details) && toggle}
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">{buttons}</div>
          </div>
          {panel}
          <Feedback {...fb.props} />
        </div>
      </li>
    );

  return (
    <Card pad={false} className="p-4 sm:p-5">
      <section ref={place} className="scroll-mt-6">
        <h3 className="text-[15px] leading-snug font-medium text-balance">{s.title}</h3>
        {inline && why}
        {panel}
        <div className="mt-3 flex flex-wrap items-center gap-2">
          {buttons}
          {!applied && <span className="ml-auto">{toggle}</span>}
          {!applied && <Feedback {...fb.props} />}
        </div>
      </section>
    </Card>
  );
}

/** A to-do's place in a list, best first: the To-do list's rows and the dashboard's first few. */
export function Numbered({ n, className }: { n: number; className?: string }) {
  return (
    <span
      className={cn("num grid size-6 shrink-0 place-items-center rounded-full bg-hover text-[12px] font-semibold text-muted", className)}
    >
      {n}
    </span>
  );
}

function HelpsIcon({ helps }: { helps: string }) {
  return <CheckIcon check={helps in helpsNames ? (helps as Helps) : "maps"} size={13} />;
}

type Service = { label: string; description: string };

/** What a to-do taken from a competitor offers to add, for the owner to tick: only they know what they offer. */
type Choices = {
  what: "services" | "categories";
  items: { name: string; description: string | null }[];
  /** How many more the profile can take (categories only): Google allows a main one and 9 more. */
  room: number | null;
};

/** Google allows a main category and 9 more. */
export const CATEGORIES_MAX = 10;

/** What Google lets you tick: the categories that fit, or a line saying none do. */
export function categoryRoom(room: number, offered: number) {
  if (room <= 0)
    return `Your profile already has the ${CATEGORIES_MAX} categories Google allows. Remove one on your Google profile page to add another.`;
  if (room < offered) return `Google allows ${CATEGORIES_MAX} categories in all, so you can add ${room} more.`;
  return null;
}

function choicesOf(s: Todo): Choices | null {
  const p = s.payload as {
    field?: string;
    before?: unknown[];
    after?: unknown[];
    from?: { name: string };
    choose?: boolean;
    notes?: Record<string, string>;
  };
  if (s.kind !== "profile_change" || !(p.from || p.choose) || !p.before || !p.after) return null;
  const name = (x: unknown) => (typeof x === "string" ? x : (x as Service).label);
  const had = new Set(p.before.map((x) => name(x).toLowerCase()));
  return {
    what: p.field === "categories" ? "categories" : "services",
    room: p.field === "categories" ? Math.max(0, CATEGORIES_MAX - p.before.length) : null,
    items: p.after
      .filter((x) => !had.has(name(x).toLowerCase()))
      .map((x) => ({ name: name(x), description: typeof x === "string" ? (p.notes?.[x] ?? null) : (x as Service).description })),
  };
}

/** The additions as a list to tick, each with the description it will have on the profile. */
function ChooseList({
  choices,
  keep,
  onChange,
  disabled,
}: {
  choices: Choices;
  keep: string[];
  onChange: (keep: string[]) => void;
  disabled: boolean;
}) {
  const on = (name: string) => keep.includes(name);
  const flip = (name: string, v: boolean) => onChange(v ? [...keep, name] : keep.filter((k) => k !== name));
  // Never more than the profile can take: once that many are ticked, the rest can't be.
  const max = choices.room ?? choices.items.length;
  const full = keep.length >= max;
  const limit = choices.room === null ? null : categoryRoom(choices.room, choices.items.length);
  const all = choices.items.slice(0, max).map((i) => i.name);
  return (
    <fieldset className="mt-4 border-t border-line pt-3" disabled={disabled}>
      <legend className="sr-only">Choose the {choices.what} to add</legend>
      <div className="flex items-baseline justify-between gap-3">
        <p className="text-[12.5px] font-medium">
          {choices.what === "categories" ? "Tick the categories that describe your business" : "Tick the services you offer"}
        </p>
        {max > 0 && (
          <button type="button" className="text-[12.5px] text-muted hover:text-fg" onClick={() => onChange(full ? [] : all)}>
            {full ? "Untick all" : max < choices.items.length ? `Tick the first ${max}` : "Tick all"}
          </button>
        )}
      </div>
      <ul className="mt-2 space-y-2">
        {choices.items.map((i) => (
          <li key={i.name}>
            <label className="flex cursor-pointer gap-2.5 rounded-lg px-2 py-1.5 hover:bg-hover">
              <span className="mt-0.5">
                <Checkbox checked={on(i.name)} onChange={(v) => flip(i.name, v)} label={i.name} disabled={!on(i.name) && full} />
              </span>
              <span className="min-w-0">
                <span className="block text-[13.5px]">{i.name}</span>
                {i.description && <span className="block text-[12.5px] text-muted">{i.description}</span>}
              </span>
            </label>
          </li>
        ))}
      </ul>
      {limit && <p className="mt-2 text-[12.5px] text-warn">{limit}</p>}
      <p className="mt-2 text-[12.5px] text-muted">Only what you tick goes on your profile. Anything already on it stays as it is.</p>
    </fieldset>
  );
}
type ProfileChange =
  | { field: "categories"; before: string[]; after: string[] }
  | { field: "description"; before: string; after: string }
  | { field: "services"; before: Service[]; after: Service[] };

const shown = (v: string | string[] | Service[]) =>
  (Array.isArray(v) ? v.map((x) => (typeof x === "string" ? x : x.label)).join(", ") : v) || "Nothing yet";

function BeforeAfter({ payload }: { payload: ProfileChange }) {
  const label = { categories: "Categories", services: "Services", description: "Description" }[payload.field];
  return (
    <div className="mt-4 grid gap-3 border-t border-line pt-3 sm:grid-cols-2">
      <div>
        <p className="text-[12.5px] text-muted">{label} now</p>
        <p className="mt-1 text-[13.5px]">{shown(payload.before)}</p>
      </div>
      <div>
        <p className="text-[12.5px] text-good">{label} after</p>
        <p className="mt-1 text-[13.5px]">{shown(payload.after)}</p>
      </div>
    </div>
  );
}

export type SiteFix = { code: string; steps: string[]; snippet: { label: string; text: string } | null };

/** A site fix's steps, what to paste (with Copy), and a link to every page it's on. */
export function SiteFixSteps({ fix, linkToIssue = true }: { fix: SiteFix; linkToIssue?: boolean }) {
  const href = useSeoHref();
  return (
    <div className="mt-4 border-t border-line pt-3">
      <p className="text-[12.5px] font-medium">How to fix it</p>
      <ol className="mt-1.5 list-decimal space-y-1 pl-5 text-[13.5px] text-muted">
        {fix.steps.map((step) => (
          <li key={step}>{step}</li>
        ))}
      </ol>
      {fix.snippet && <Snippet label={fix.snippet.label} text={fix.snippet.text} />}
      {linkToIssue && (
        <Link
          to={href(`/seo/site-audit/${fix.code}`)}
          className="mt-3 inline-flex items-center gap-0.5 text-[13px] text-fg underline-offset-2 hover:underline"
        >
          See every page it's on
          <ChevronRight size={13} aria-hidden />
        </Link>
      )}
    </div>
  );
}

/** `clicks` is what a page got from Google search in Search Console's last 28 days, when the website is linked. */
export type LinkToAdd = { keyword: string; to: string; from: { url: string; title: string | null; clicks?: number }[] };

const pathOf = (url: string) => {
  try {
    return new URL(url).pathname.replace(/\/$/, "") || "/";
  } catch {
    return url;
  }
};
const escapeHtml = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/"/g, "&quot;");

/** Links to add: the pages to edit (each opens), what to do on each, and the link to paste. */
export function LinkSteps({ link }: { link: LinkToAdd }) {
  const to = pathOf(link.to);
  return (
    <div className="mt-4 border-t border-line pt-3">
      <p className="text-[12.5px] font-medium">How to add them</p>
      <ol className="mt-1.5 list-decimal space-y-1 pl-5 text-[13.5px] text-muted">
        <li>
          On each page below, find words about “{link.keyword}” and make them a link to {to}.
        </li>
        <li>If none fit, add a sentence that names it, and link that. Keep the words natural, not the exact keyword every time.</li>
        <li>Mark this done. The next site audit finds the links and checks them off.</li>
      </ol>
      <p className="mt-3 text-[12.5px] text-muted">
        Pages to link from{link.from.some((f) => f.clicks !== undefined) && ", most clicked from Google first"}
      </p>
      <ul className="mt-1 space-y-1 text-[13.5px]">
        {link.from.map((f) => (
          <li key={f.url} className="flex min-w-0 items-baseline gap-2">
            <a href={f.url} target="_blank" rel="noreferrer" className="truncate underline-offset-2 hover:underline">
              {pathOf(f.url)}
            </a>
            {f.title && <span className="truncate text-[12.5px] text-muted">{f.title}</span>}
            {f.clicks !== undefined && (
              <span className="num ml-auto shrink-0 text-[12.5px] text-muted">
                {fmt(f.clicks)} {f.clicks === 1 ? "click" : "clicks"}
              </span>
            )}
          </li>
        ))}
      </ul>
      <Snippet label="The link, as HTML" text={`<a href="${escapeHtml(to)}">${escapeHtml(link.keyword)}</a>`} />
    </div>
  );
}

export type LinkToGet = {
  domain: string;
  directory: boolean;
  linksTo: { domain: string; name: string }[];
  /** Its pages that link to competitors (rows made before pages were read have none). */
  pages?: { url: string; title: string | null; linksTo: string[] }[];
};

/** A link's page as people say it: its title, else its address without the scheme. */
export const pageName = (p: { url: string; title: string | null }) => p.title ?? p.url.replace(/^https?:\/\/(www\.)?/, "");
const names = (n: string[]) => (n.length < 2 ? (n[0] ?? "") : `${n.slice(0, -1).join(", ")} and ${n.at(-1)}`);

/** The pages of a website that link to competitors, each opening in a new tab, with whom it links to. */
function LinkingPages({ pages }: { pages: { url: string; title: string | null; linksTo: string[] }[] }) {
  return (
    <ul className="mt-1 space-y-1">
      {pages.map((p) => (
        <li key={p.url} className="min-w-0">
          <a href={p.url} target="_blank" rel="noreferrer" className="text-fg underline underline-offset-2">
            {pageName(p)}
          </a>{" "}
          <span className="text-[12.5px]">links to {names(p.linksTo)}</span>
        </li>
      ))}
    </ul>
  );
}

/** How to get a link from another website: list yourself on a directory, or find how it links to a competitor and ask. */
export function GetLinkSteps({ link }: { link: LinkToGet }) {
  const { location } = useSeo();
  const search = (q: string) => `https://www.google.com/search?q=${encodeURIComponent(q)}`;
  return (
    <div className="mt-4 border-t border-line pt-3">
      <p className="text-[12.5px] font-medium">How to get it</p>
      {link.directory ? (
        <ol className="mt-1.5 list-decimal space-y-1 pl-5 text-[13.5px] text-muted">
          <li>
            Search{" "}
            <a
              href={search(`site:${link.domain} "${location.name}"`)}
              target="_blank"
              rel="noreferrer"
              className="text-fg underline underline-offset-2"
            >
              {link.domain} for {location.name}
            </a>
            . If you're listed, claim the listing; if not, add your business.
            {!!link.pages?.length && (
              <>
                {" "}
                See how they're listed:
                <LinkingPages pages={link.pages} />
              </>
            )}
          </li>
          <li>Use the same name, address and phone as your Google profile, and add your website's address.</li>
          <li>Mark this done. The next backlinks read finds the link.</li>
        </ol>
      ) : (
        <ol className="mt-1.5 list-decimal space-y-1 pl-5 text-[13.5px] text-muted">
          {link.pages?.length ? (
            <li>
              Open the page that links to them:
              <LinkingPages pages={link.pages} />
            </li>
          ) : (
            <li>
              See how it links to them:{" "}
              {link.linksTo.map((r, i) => (
                <span key={r.domain}>
                  {i > 0 && ", "}
                  <a
                    href={search(`site:${link.domain} "${r.name}"`)}
                    target="_blank"
                    rel="noreferrer"
                    className="text-fg underline underline-offset-2"
                  >
                    {r.name}
                  </a>
                </span>
              ))}
              .
            </li>
          )}
          <li>
            It's usually a member list, a sponsor page, a supplier's “find a provider”, or an article. Do the same: join, sponsor, or write
            to whoever runs the page and ask to be added.
          </li>
          <li>Mark this done once you've asked. The next backlinks read finds the link.</li>
        </ol>
      )}
    </div>
  );
}

export type Redirect = { url: string; path: string; to: string; from: { url: string; domain: string; anchor: string | null }[] };

/** How to redirect a gone page other websites link to, with the lines to paste. */
export function RedirectSteps({ redirect: r }: { redirect: Redirect }) {
  return (
    <div className="mt-4 border-t border-line pt-3">
      <p className="text-[12.5px] font-medium">How to redirect it</p>
      <ol className="mt-1.5 list-decimal space-y-1 pl-5 text-[13.5px] text-muted">
        <li>
          In your website's settings (or ask whoever runs it), add a permanent redirect (301) from {r.path} to {r.to}.
        </li>
        <li>
          Open{" "}
          <a href={r.url} target="_blank" rel="noreferrer" className="text-fg underline underline-offset-2">
            {r.path}
          </a>
          : you should land on {r.to}.
        </li>
        <li>Mark this done. The next backlinks read checks it.</li>
      </ol>
      {r.from.length > 0 && (
        <>
          <p className="mt-3 text-[12.5px] text-muted">Linked from</p>
          <ul className="mt-1 space-y-1 text-[13.5px]">
            {r.from.map((f) => (
              <li key={f.url} className="flex min-w-0 items-baseline gap-2">
                <a href={f.url} target="_blank" rel="noreferrer" className="truncate underline-offset-2 hover:underline">
                  {f.domain}
                </a>
                {f.anchor && <span className="truncate text-[12.5px] text-muted">“{f.anchor}”</span>}
              </li>
            ))}
          </ul>
        </>
      )}
      <Snippet label="On an Apache host, in .htaccess" text={`Redirect 301 ${r.path} ${r.to}`} />
    </div>
  );
}

/** Something to paste into the site, with a button to copy it. */
export function Snippet({ label, text }: { label: string; text: string }) {
  const toast = useToast();
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      toast.success("Copied", label);
    } catch {
      toast.error("Select the text and copy it instead.", "Could not copy");
    }
  };
  return (
    <div className="mt-3">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[12.5px] text-muted">{label}</span>
        <Button size="sm" variant="ghost" icon={<Copy size={13} />} onClick={() => void copy()}>
          Copy
        </Button>
      </div>
      <pre className="mt-1 max-h-72 overflow-auto rounded-lg border border-line bg-hover/60 p-3 font-mono text-[12px] leading-relaxed whitespace-pre text-fg">
        {text}
      </pre>
    </div>
  );
}

/** How many done to-dos a list shows before "Show all": the newest, the ones Undo is most likely wanted for. */
const DONE_SHOWN = 8;

/** What was done, newest first, each with what can be confirmed of it (confirmed.tsx) and Undo; past DONE_SHOWN, the rest behind "Show all". `title` names the list (the To-do list's "Done (3)"); `empty` stands in for an empty one. */
export function DoneList({
  done,
  onChange,
  title = `Done (${done.length})`,
  empty,
  className = "mt-6",
}: {
  done: Todo[];
  onChange: () => Promise<void>;
  title?: ReactNode;
  empty?: ReactNode;
  className?: string;
}) {
  const { orgId, can } = useSeo();
  const toast = useToast();
  const [busy, setBusy] = useState<string | null>(null);
  const [all, setAll] = useState(false);
  const shown = all ? done : done.slice(0, DONE_SHOWN);
  const undo = async (s: Todo) => {
    setBusy(s.id);
    const r = await seoApi(orgId).todos({ todoId: s.id }).undo.post();
    setBusy(null);
    if (r.error) return toast.error(messageOf(r.error), "Could not undo");
    toast.success("Undone", s.title);
    announceCountsChanged();
    await onChange();
  };
  return (
    <div className={className}>
      <h2 className="mb-2 text-[14px] font-medium">{title}</h2>
      {!done.length && empty ? (
        <div className="rounded-xl border border-line bg-surface px-4 py-3 text-[13px] text-muted shadow-card">{empty}</div>
      ) : (
        <ul className="divide-y divide-line rounded-xl border border-line bg-surface shadow-card">
          {shown.map((s) => (
            <li key={s.id} className="flex items-start gap-3 px-4 py-3">
              <StatusMark tone="good" kind="check" className="mt-0.5" />
              <div className="min-w-0 flex-1">
                <p className="text-[13.5px]">{s.title}</p>
                {/* What can be confirmed says what became of it; without it, the kind's own line does. */}
                <p className="text-[12.5px] text-muted">{s.confirmed ? s.decidedAt && `Done ${fmtDate(s.decidedAt)}` : kindOf(s).done}</p>
                <ConfirmedLine confirmed={s.confirmed} />
              </div>
              {can(kindOf(s).needs) && (
                <Button variant="ghost" size="sm" onClick={() => void undo(s)} disabled={busy === s.id}>
                  Undo
                </Button>
              )}
            </li>
          ))}
        </ul>
      )}
      {done.length > DONE_SHOWN && (
        <button
          type="button"
          onClick={() => setAll((x) => !x)}
          aria-expanded={all}
          className="mt-2 text-[13px] text-muted underline-offset-2 hover:text-fg hover:underline"
        >
          {all ? "Show fewer" : `Show all ${done.length}`}
        </button>
      )}
    </div>
  );
}
