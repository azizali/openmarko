import {
  useId,
  useState,
  type ButtonHTMLAttributes,
  type ReactNode,
} from "react";
import { Link, NavLink } from "react-router";
import {
  ArrowDown,
  ArrowUp,
  ChartLine,
  Check,
  ChevronLeft,
  Hand,
  FileText,
  ListChecks,
  PenLine,
  Scale,
  Search,
  Send,
  Star,
  type LucideIcon,
} from "lucide-react";
import { cn } from "../components/ui";
import {
  metrics,
  type MetricId,
  type Mode,
  type Outcome,
  type Playbook,
  type Step,
  type Verb,
} from "./data";

export function Button({
  tone = "line",
  size = "md",
  className,
  ...p
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  tone?: "ink" | "ghost" | "line";
  size?: "sm" | "md";
}) {
  return (
    <button
      {...p}
      className={cn(
        "inline-flex shrink-0 items-center justify-center gap-1.5 rounded-lg font-medium whitespace-nowrap transition-colors duration-150 disabled:opacity-50",
        size === "sm" ? "h-8 px-3 text-[13px]" : "h-10 px-4 text-[14px]",
        tone === "ink" &&
          "bg-ink text-on-ink shadow-card hover:opacity-85 active:opacity-75",
        tone === "line" &&
          "border border-line bg-surface shadow-card hover:border-line-strong hover:bg-hover",
        tone === "ghost" && "text-muted hover:bg-hover hover:text-fg",
        className,
      )}
    />
  );
}

export function Card({
  className,
  children,
}: {
  className?: string;
  children: ReactNode;
}) {
  return (
    <section
      className={cn(
        "overflow-hidden rounded-xl border border-line bg-surface shadow-card",
        className,
      )}
    >
      {children}
    </section>
  );
}

/** A card's heading row: its name, and what belongs at its right. */
export function CardTitle({
  children,
  right,
}: {
  children: ReactNode;
  right?: ReactNode;
}) {
  return (
    <div className="flex min-h-12 items-center justify-between gap-3 border-b border-line px-5 py-2.5">
      <h2 className="text-[14px] font-medium">{children}</h2>
      {right}
    </div>
  );
}

export function Page({
  title,
  sub,
  back,
  aside,
  children,
}: {
  title: ReactNode;
  sub?: ReactNode;
  back?: { to: string; label: string };
  aside?: ReactNode;
  /** Kept for callers; every page is the same width now. */
  wide?: boolean;
  children: ReactNode;
}) {
  return (
    <div
      className={cn(
        "mx-auto w-full px-4 pt-6 pb-10 sm:px-8 lg:px-12 lg:pt-10",
        "max-w-[1180px]",
      )}
    >
      {back && (
        <Link
          to={back.to}
          className="mb-3 inline-flex items-center gap-1 text-[13px] text-muted hover:text-fg"
        >
          <ChevronLeft size={15} aria-hidden />
          {back.label}
        </Link>
      )}
      <div className="mb-6 flex flex-wrap items-end justify-between gap-x-6 gap-y-3 lg:mb-8">
        <div className="min-w-0">
          <h1 className="font-serif text-[28px] leading-[1.1] tracking-[-0.02em] text-balance lg:text-[34px]">
            {title}
          </h1>
          {sub && <p className="mt-1.5 max-w-[42rem] text-muted">{sub}</p>}
        </div>
        {aside}
      </div>
      {children}
    </div>
  );
}

// ---------- Steps: a playbook's recipe, drawn ----------

export const verbs: Record<Verb, { icon: LucideIcon; label: string }> = {
  look: { icon: Search, label: "Looks" },
  check: { icon: ListChecks, label: "Checks" },
  compare: { icon: Scale, label: "Compares" },
  write: { icon: PenLine, label: "Writes" },
  ask: { icon: Hand, label: "Asks you" },
  publish: { icon: Send, label: "Publishes" },
  measure: { icon: ChartLine, label: "Measures" },
};

type TrailState = "running" | "waiting" | "done";

/**
 * A run as a row of connected steps: `at` steps are finished, and the one after is running, waiting for the owner,
 * or (when done) nothing is. The sentence under it says what the current step is.
 */
export function StepTrail({
  steps,
  at,
  state,
  caption = true,
}: {
  steps: Step[];
  at: number;
  state: TrailState;
  caption?: boolean;
}) {
  const current = state === "done" ? null : steps[at];
  return (
    <div>
      <ol
        className="flex items-center"
        aria-label={`Step ${Math.min(at + 1, steps.length)} of ${steps.length}`}
      >
        {steps.map((st, i) => {
          const Icon = verbs[st.verb].icon;
          const done = i < at || state === "done";
          const now = i === at && state !== "done";
          return (
            <li
              key={i}
              className={cn("flex items-center", i > 0 && "min-w-3 flex-1")}
              title={st.text}
            >
              {i > 0 && (
                <span
                  className={cn(
                    "h-px flex-1",
                    done || now ? "bg-ink" : "bg-line-strong",
                  )}
                  aria-hidden
                />
              )}
              <span
                className={cn(
                  "grid size-7 shrink-0 place-items-center rounded-full border",
                  done && "border-ink bg-ink text-on-ink",
                  now &&
                    state === "waiting" &&
                    "border-accent bg-accent-soft text-accent",
                  now &&
                    state === "running" &&
                    "step-live border-ink bg-surface text-fg",
                  !done && !now && "border-line-strong bg-surface text-subtle",
                )}
              >
                {done ? (
                  <Check size={13} strokeWidth={2.5} aria-hidden />
                ) : (
                  <Icon size={13} aria-hidden />
                )}
              </span>
            </li>
          );
        })}
      </ol>
      {caption && current && (
        <p className="mt-2.5 text-[13px]" aria-live="polite">
          {state === "waiting" ? (
            <>
              <span className="font-medium text-accent">Waiting for you.</span>{" "}
              <span className="text-muted">
                Say yes and the rest runs on its own.
              </span>
            </>
          ) : (
            current.text
          )}
        </p>
      )}
    </div>
  );
}

/** The recipe top to bottom, with what each step found when this is a run. Steps that run only when something was found are set in. */
export function StepList({
  steps,
  found,
  waiting,
  when = "If something needs doing:",
}: {
  steps: Step[];
  found?: string[];
  waiting?: boolean;
  when?: string;
}) {
  const firstBranch = steps.findIndex((s) => s.branch);
  return (
    <ol>
      {steps.map((st, i) => {
        const v = verbs[st.verb];
        const done = found ? i < found.length : false;
        const now = found ? waiting && i === found.length : false;
        const idle = found ? !done && !now : false;
        return (
          <li key={i}>
            {i === firstBranch && (
              <p className="pt-1 pb-2 pl-10 text-[12.5px] text-muted">{when}</p>
            )}
            <div
              className={cn(
                "relative flex gap-3 pb-4",
                st.branch && "pl-5",
                idle && "opacity-55",
              )}
            >
              {i < steps.length - 1 && (
                <span
                  className={cn(
                    "absolute top-7 bottom-0 w-px bg-line",
                    st.branch ? "left-[33.5px]" : "left-[13.5px]",
                  )}
                  aria-hidden
                />
              )}
              <span
                className={cn(
                  "grid size-7 shrink-0 place-items-center rounded-full border",
                  done
                    ? "border-ink bg-ink text-on-ink"
                    : now
                      ? "border-accent bg-accent-soft text-accent"
                      : "border-line-strong bg-surface text-muted",
                )}
              >
                {done ? (
                  <Check size={13} strokeWidth={2.5} aria-hidden />
                ) : (
                  <v.icon size={13} aria-hidden />
                )}
              </span>
              <div className="min-w-0 pt-0.5">
                <p className={cn(found && !done && !now && "text-muted")}>
                  {st.text}
                </p>
                {done && found?.[i] && (
                  <p className="mt-0.5 text-[13px] text-muted">{found[i]}</p>
                )}
                {now && (
                  <p className="mt-0.5 text-[13px] text-accent">
                    Waiting for you
                  </p>
                )}
              </div>
            </div>
          </li>
        );
      })}
    </ol>
  );
}

// ---------- Small parts ----------

const outcomes: Record<Outcome, { label: string; cls: string }> = {
  changed: { label: "Done", cls: "bg-good-soft text-good" },
  waiting: { label: "Waiting for you", cls: "bg-accent-soft text-accent" },
  checked: { label: "Checked", cls: "bg-hover text-muted" },
};

export function OutcomeTag({ outcome }: { outcome: Outcome }) {
  const o = outcomes[outcome];
  return (
    <span
      className={cn(
        "inline-flex shrink-0 rounded-full px-2 py-0.5 text-[12px] font-medium whitespace-nowrap",
        o.cls,
      )}
    >
      {o.label}
    </span>
  );
}

export const modeLabel: Record<Mode, string> = {
  auto: "On its own",
  ask: "Ask me first",
  off: "Off",
};

/** How a playbook acts: on its own, after a yes, or not at all. Work that is the owner's can't be done on its own. */
export function ModeSwitch({
  playbook,
  value,
  onChange,
}: {
  playbook: Playbook;
  value: Mode;
  onChange: (m: Mode) => void;
}) {
  const modes: Mode[] = playbook.byHand ? ["ask", "off"] : ["auto", "ask", "off"];
  return (
    <div
      role="radiogroup"
      aria-label={`${playbook.title}: how it acts`}
      className="inline-flex w-fit shrink-0 rounded-lg bg-hover p-0.5"
    >
      {modes.map((m) => (
        <button
          key={m}
          role="radio"
          aria-checked={value === m}
          onClick={() => onChange(m)}
          className={cn(
            "h-8 rounded-md px-2.5 text-[13px] whitespace-nowrap transition-colors duration-150",
            value === m
              ? "bg-surface font-medium text-fg shadow-card ring-1 ring-line"
              : "text-muted hover:text-fg",
          )}
        >
          {m === "ask" && playbook.byHand ? "Tell me" : modeLabel[m]}
        </button>
      ))}
    </div>
  );
}

// ---------- The chart: a number by week, with the weeks work went out marked ----------

export type Mark = { n: number; week: number; what: string };

export function WorkChart({
  data,
  labels,
  marks,
  noun,
  height = 200,
}: {
  data: number[];
  labels: string[];
  marks: Mark[];
  noun: string;
  height?: number;
}) {
  const [hover, setHover] = useState<number | null>(null);
  const top = niceMax(Math.max(...data));
  const last = data.length - 1;
  const x = (i: number) => (i / last) * 100;
  const y = (v: number) => 100 - (v / top) * 100;
  const line = data
    .map((v, i) => `${i ? "L" : "M"}${x(i).toFixed(2)},${y(v).toFixed(2)}`)
    .join(" ");
  const ticks = [0, top / 2, top];
  const shown = hover ?? last;
  const mark = marks.find((m) => m.week === hover);

  return (
    <figure>
      <div className="flex gap-2">
        <div
          className="relative w-7 shrink-0 text-[11.5px] text-muted"
          style={{ height }}
          aria-hidden
        >
          {ticks.map((t) => (
            <span
              key={t}
              className="num absolute right-0 -translate-y-1/2"
              style={{ top: `${y(t)}%` }}
            >
              {t}
            </span>
          ))}
        </div>
        <div
          className="relative min-w-0 flex-1 touch-pan-y"
          style={{ height }}
          onPointerMove={(e) => {
            const r = e.currentTarget.getBoundingClientRect();
            setHover(
              Math.max(
                0,
                Math.min(
                  last,
                  Math.round(((e.clientX - r.left) / r.width) * last),
                ),
              ),
            );
          }}
          onPointerLeave={() => setHover(null)}
        >
          <svg
            viewBox="0 0 100 100"
            preserveAspectRatio="none"
            className="absolute inset-0 size-full overflow-visible"
            role="img"
            aria-label={`${noun} by week`}
          >
            {ticks.map((t) => (
              <line
                key={t}
                x1="0"
                x2="100"
                y1={y(t)}
                y2={y(t)}
                stroke="var(--border)"
                vectorEffect="non-scaling-stroke"
              />
            ))}
            {marks.map((m) => (
              <line
                key={m.n}
                x1={x(m.week)}
                x2={x(m.week)}
                y1="0"
                y2="100"
                stroke="var(--border-strong)"
                strokeDasharray="3 3"
                vectorEffect="non-scaling-stroke"
              />
            ))}
            <path
              d={line}
              fill="none"
              stroke="var(--ink)"
              strokeWidth="2"
              strokeLinejoin="round"
              strokeLinecap="round"
              vectorEffect="non-scaling-stroke"
            />
          </svg>
          {marks.map((m) => (
            <span
              key={m.n}
              className={cn(
                "num absolute -top-2.5 grid size-5 -translate-x-1/2 place-items-center rounded-full text-[11px] font-medium",
                m.week === hover
                  ? "bg-ink text-on-ink"
                  : "border border-line-strong bg-surface text-muted",
              )}
              style={{ left: `${x(m.week)}%` }}
            >
              {m.n}
            </span>
          ))}
          <span
            className="absolute size-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-surface bg-ink"
            style={{ left: `${x(shown)}%`, top: `${y(data[shown])}%` }}
            aria-hidden
          />
          {hover !== null && (
            <div
              className="pointer-events-none absolute z-10 w-max max-w-[220px] rounded-lg border border-line bg-surface px-2.5 py-1.5 text-[12.5px] shadow-float"
              style={{
                top: `calc(${y(data[shown])}% - 12px)`,
                ...(x(shown) > 55
                  ? { right: `calc(${100 - x(shown)}% + 12px)` }
                  : { left: `calc(${x(shown)}% + 12px)` }),
                transform: "translateY(-100%)",
              }}
            >
              <p className="text-muted">Week of {labels[shown]}</p>
              <p className="num font-medium">
                {data[shown]} {noun}
              </p>
              {mark && <p className="mt-0.5 text-muted">{mark.what}</p>}
            </div>
          )}
        </div>
      </div>
      <div
        className="mt-2 ml-9 flex justify-between text-[11.5px] text-muted"
        aria-hidden
      >
        <span>{labels[0]}</span>
        <span>{labels[Math.floor(last / 2)]}</span>
        <span>{labels[last]}</span>
      </div>
    </figure>
  );
}

function niceMax(v: number) {
  const steps = [10, 20, 30, 40, 60, 80, 100, 120, 160, 200, 300, 400];
  return steps.find((s) => s >= v * 1.1) ?? Math.ceil(v / 100) * 100;
}

/** The numbered marks of a chart, spelled out. */
export function MarkList({ marks }: { marks: Mark[] }) {
  return (
    <ol className="space-y-2 text-[13px]">
      {marks.map((m) => (
        <li key={m.n} className="flex gap-2.5">
          <span className="num mt-px grid size-5 shrink-0 place-items-center rounded-full border border-line-strong text-[11px] font-medium text-muted">
            {m.n}
          </span>
          <span>{m.what}</span>
        </li>
      ))}
    </ol>
  );
}

export function change(now: number, before: number) {
  const d = now - before;
  return { d, pct: before ? Math.round((d / before) * 100) : 0 };
}

const sum = (a: number[]) => a.reduce((x, y) => x + y, 0);

/** Calls, directions and website visits over the last `weeks`, each against the weeks before; picks the chart's line. */
export function MetricTabs({
  value,
  onChange,
  weeks,
}: {
  value: MetricId;
  onChange: (m: MetricId) => void;
  weeks: number;
}) {
  return (
    <div
      role="tablist"
      aria-label={`From Google, last ${weeks} weeks`}
      className="grid grid-cols-3 border-b border-line"
    >
      {metrics.map((x) => {
        const now = sum(x.data.slice(-weeks));
        const c =
          weeks * 2 <= x.data.length && weeks < x.data.length
            ? change(now, sum(x.data.slice(-2 * weeks, -weeks)))
            : null;
        const on = x.id === value;
        return (
          <button
            key={x.id}
            role="tab"
            aria-selected={on}
            onClick={() => onChange(x.id)}
            className={cn(
              "relative border-l border-line px-4 py-4 text-left transition-colors duration-150 first:border-l-0 sm:px-5",
              on ? "bg-surface" : "bg-bg hover:bg-hover",
            )}
          >
            <span
              className={cn(
                "block text-[12.5px]",
                on ? "font-medium text-fg" : "text-muted",
              )}
            >
              {x.label}
            </span>
            <span className="mt-1 flex flex-wrap items-baseline gap-x-2">
              <span className="num font-serif text-[30px] leading-none tracking-[-0.015em]">
                {now}
              </span>
              {c && (
                <span
                  className={cn(
                    "num inline-flex items-center text-[12.5px] font-medium",
                    c.d >= 0 ? "text-good" : "text-bad",
                  )}
                >
                  {c.d >= 0 ? (
                    <ArrowUp size={12} strokeWidth={2.5} aria-hidden />
                  ) : (
                    <ArrowDown size={12} strokeWidth={2.5} aria-hidden />
                  )}
                  {Math.abs(c.pct)}%
                </span>
              )}
            </span>
            {on && (
              <span
                className="absolute inset-x-0 -bottom-px h-px bg-surface"
                aria-hidden
              />
            )}
          </button>
        );
      })}
    </div>
  );
}

// ---------- Tabs under a page title, each its own address ----------

export function PageTabs({
  tabs,
}: {
  tabs: { to: string; label: string; count?: number }[];
}) {
  return (
    <nav className="-mx-4 -mt-2 mb-6 flex gap-6 overflow-x-auto border-b border-line px-4 [scrollbar-width:none] sm:mx-0 sm:px-0">
      {tabs.map((t) => (
        <NavLink
          key={t.to}
          to={t.to}
          className={({ isActive }) =>
            cn(
              "-mb-px flex shrink-0 items-center gap-2 border-b-2 pb-2.5 text-[14px] transition-colors",
              isActive
                ? "border-ink font-medium text-fg"
                : "border-transparent text-muted hover:text-fg",
            )
          }
        >
          {t.label}
          {!!t.count && (
            <span className="num grid h-5 min-w-5 place-items-center rounded-full bg-accent-soft px-1.5 text-[12px] font-medium text-accent">
              {t.count}
            </span>
          )}
        </NavLink>
      ))}
    </nav>
  );
}

export function Stars({ n, size = 14 }: { n: number; size?: number }) {
  return (
    <span className="flex shrink-0" role="img" aria-label={`${n} of 5 stars`}>
      {[1, 2, 3, 4, 5].map((i) => (
        <Star
          key={i}
          size={size}
          className={i <= n ? "fill-warn text-warn" : "text-line-strong"}
          aria-hidden
        />
      ))}
    </span>
  );
}

// ---------- Words that need a plain meaning ----------

/**
 * A word an owner may not know, with what it means in one sentence. Tap or hover to read it; it works on a phone
 * because it is a button, not a hover tooltip.
 */
export function Term({
  children,
  means,
}: {
  children: ReactNode;
  means: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const id = useId();
  return (
    <span
      className="relative inline-block"
      onMouseEnter={() => setOpen(true)}
      onMouseLeave={() => setOpen(false)}
    >
      <button
        type="button"
        aria-expanded={open}
        aria-describedby={open ? id : undefined}
        onClick={() => setOpen(!open)}
        onBlur={() => setOpen(false)}
        className="cursor-help underline decoration-line-strong decoration-dotted underline-offset-4"
      >
        {children}
      </button>
      {open && (
        <span
          id={id}
          role="tooltip"
          className="absolute top-full left-0 z-30 mt-2 w-64 rounded-lg border border-line bg-surface px-3 py-2 text-left text-[13px] font-normal text-fg shadow-float"
        >
          {means}
        </span>
      )}
    </span>
  );
}

/** What kind of thing a draft is: a website page, a blog article, a Google profile change, a review reply. */
export function KindTag({ kind }: { kind: string }) {
  return (
    <span className="inline-flex h-5 items-center rounded-full bg-hover px-2 text-[12px] font-medium whitespace-nowrap text-muted">
      {kind}
    </span>
  );
}
