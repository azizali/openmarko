import type { ButtonHTMLAttributes, ReactNode } from "react";
import { Bot, MapPin, Search, Store } from "lucide-react";
import { cn } from "../components/ui";
import type { Channel, Mode } from "./data";

export function Button({
  tone = "ghost",
  size = "md",
  className,
  ...p
}: ButtonHTMLAttributes<HTMLButtonElement> & { tone?: "ink" | "ghost" | "line"; size?: "sm" | "md" }) {
  return (
    <button
      {...p}
      className={cn(
        "inline-flex shrink-0 items-center justify-center gap-1.5 rounded-lg font-medium transition-colors disabled:opacity-50",
        size === "sm" ? "h-8 px-3 text-[13px]" : "h-10 px-4 text-[14px]",
        tone === "ink" && "bg-ink text-on-ink hover:opacity-90",
        tone === "line" && "border border-line bg-surface hover:bg-hover",
        tone === "ghost" && "text-muted hover:bg-hover hover:text-fg",
        className,
      )}
    />
  );
}

export function Card({ className, children }: { className?: string; children: ReactNode }) {
  return <section className={cn("rounded-xl border border-line bg-surface", className)}>{children}</section>;
}

export const channelMeta: Record<Channel, { label: string; icon: typeof MapPin; color: string }> = {
  maps: { label: "Maps", icon: MapPin, color: "var(--check-maps)" },
  search: { label: "Search", icon: Search, color: "var(--check-search)" },
  ai: { label: "AI", icon: Bot, color: "var(--check-ai)" },
  profile: { label: "Profile", icon: Store, color: "var(--check-rivals)" },
};

/** Which rankings a fix moves: the check's icon and name, in its colour. */
export function Moves({ channels }: { channels: Channel[] }) {
  return (
    <span className="inline-flex flex-wrap gap-1">
      {channels.map((c) => {
        const m = channelMeta[c];
        return (
          <span key={c} className="inline-flex items-center gap-1 rounded-md bg-hover px-1.5 py-0.5 text-[11.5px] text-muted">
            <m.icon size={11} style={{ color: m.color }} aria-hidden />
            {m.label}
          </span>
        );
      })}
    </span>
  );
}

/** You against the leader on one fact: two bars on one scale, each labelled with its number. */
export function VersusBar({ you, them, leader }: { you: number; them: number; leader: string }) {
  const max = Math.max(you, them, 1);
  return (
    <div className="space-y-1 text-[12px]">
      <div className="flex items-center gap-2">
        <span className="w-12 shrink-0 text-muted">You</span>
        <div className="h-2 flex-1 rounded-full bg-hover">
          <div className="h-2 rounded-full bg-accent" style={{ width: `${Math.max((you / max) * 100, 2)}%` }} />
        </div>
        <span className="num w-10 shrink-0 text-right font-medium">{you}</span>
      </div>
      <div className="flex items-center gap-2">
        <span className="w-12 shrink-0 truncate text-muted" title={leader}>
          Them
        </span>
        <div className="h-2 flex-1 rounded-full bg-hover">
          <div className="h-2 rounded-full bg-line-strong" style={{ width: `${(them / max) * 100}%` }} />
        </div>
        <span className="num w-10 shrink-0 text-right text-muted">{them}</span>
      </div>
    </div>
  );
}

export const modeLabel: Record<Mode, string> = { auto: "Autopilot", draft: "Draft for me", off: "Off" };

export function ModeSwitch({ value, onChange, manual }: { value: Mode; onChange: (m: Mode) => void; manual?: boolean }) {
  const modes: Mode[] = manual ? ["draft", "off"] : ["auto", "draft", "off"];
  return (
    <div role="radiogroup" className="inline-flex rounded-lg border border-line bg-bg p-0.5">
      {modes.map((m) => (
        <button
          key={m}
          role="radio"
          aria-checked={value === m}
          onClick={() => onChange(m)}
          className={cn(
            "h-7 rounded-md px-2.5 text-[12.5px] transition-colors",
            value === m ? "bg-surface font-medium text-fg shadow-card ring-1 ring-line" : "text-muted hover:text-fg",
          )}
        >
          {m === "draft" && manual ? "Remind me" : modeLabel[m]}
        </button>
      ))}
    </div>
  );
}

/** A small line chart: you and the leader over 12 weeks, each line named at its end. */
export function Trend({ you, them, height = 120 }: { you: number[]; them: number[]; height?: number }) {
  const w = 300;
  const h = height;
  const max = 70;
  const pad = 4;
  const x = (i: number) => pad + (i / (you.length - 1)) * (w - 90);
  const y = (v: number) => h - pad - (v / max) * (h - 2 * pad);
  const path = (d: number[]) => d.map((v, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(" ");
  const last = you.length - 1;
  return (
    <svg viewBox={`0 0 ${w} ${h}`} className="w-full" role="img" aria-label="Top-3 share on Maps over 12 weeks">
      <line x1={pad} x2={w - 90} y1={h - pad} y2={h - pad} stroke="var(--border)" />
      <path d={path(them)} fill="none" stroke="var(--border-strong)" strokeWidth={2} />
      <path d={path(you)} fill="none" stroke="var(--accent)" strokeWidth={2.5} />
      <circle cx={x(last)} cy={y(you[last])} r={3.5} fill="var(--accent)" />
      <text x={x(last) + 8} y={y(you[last]) + 4} fontSize={11} fill="var(--text)" fontWeight={600}>
        You {you[last]}%
      </text>
      <text x={x(last) + 8} y={y(them[last]) + 4} fontSize={11} fill="var(--muted)">
        Leader {them[last]}%
      </text>
    </svg>
  );
}
