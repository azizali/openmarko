import { useMemo, useState } from "react";
import { useNavigate } from "react-router";
import { Search } from "lucide-react";
import { cn } from "../components/ui";
import { approvals, playbooks } from "./data";
import { rivals } from "./rivals";
import { settingsSections } from "./Settings";
import { mapsKeywords } from "./tracked";

type Hit = { to: string; label: string; kind: string };

// Everything search can open: the pages, the sections of Settings, each playbook, competitor, keyword and waiting draft.
const everything: Hit[] = [
  ...[
    ["/", "Dashboard"],
    ["/activity", "Activity"],
    ["/tracking", "Tracking"],
    ["/content", "Content"],
    ["/tracking/competitors", "Competitors"],
    ["/reviews", "Reviews"],
  ].map(([to, label]) => ({ to, label, kind: "Page" })),
  ...settingsSections.map((s) => ({
    to: `/settings/${s.id}`,
    label: s.label,
    kind: "Settings",
  })),
  ...playbooks.map((p) => ({ to: `/playbooks/${p.id}`, label: p.title, kind: "Playbook" })),
  ...rivals
    .filter((r) => !r.you)
    .map((r) => ({
      to: `/tracking/competitors/${r.id}`,
      label: r.name,
      kind: "Competitor",
    })),
  ...mapsKeywords.map((k) => ({
    to: `/tracking/maps/${k.id}`,
    label: k.q,
    kind: "Keyword",
  })),
  ...approvals.map((a) => ({
    to: `/approve/${a.id}`,
    label: a.title,
    kind: "To approve",
  })),
];

/** Search, opened from the top of the sidebar or with ⌘K. Type, move with the arrows, Enter opens. */
export default function Find({ onClose }: { onClose: () => void }) {
  const go = useNavigate();
  const [text, setText] = useState("");
  const [at, setAt] = useState(0);
  const hits = useMemo(() => {
    const words = text.toLowerCase().split(/\s+/).filter(Boolean);
    return everything
      .filter((h) =>
        words.every((w) => `${h.label} ${h.kind}`.toLowerCase().includes(w)),
      )
      .slice(0, text ? 9 : 6);
  }, [text]);
  const open = (h?: Hit) => {
    if (!h) return;
    go(h.to);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center px-4 pt-[12vh]">
      <button
        aria-label="Close search"
        className="absolute inset-0 bg-black/25"
        onClick={onClose}
      />
      <div
        role="dialog"
        aria-label="Search"
        className="anim-fade relative w-full max-w-[520px] overflow-hidden rounded-xl border border-line bg-surface shadow-float"
      >
        <label className="flex h-13 items-center gap-3 border-b border-line px-4">
          <Search size={17} className="shrink-0 text-muted" aria-hidden />
          <span className="sr-only">Search</span>
          <input
            autoFocus
            value={text}
            onChange={(e) => {
              setText(e.target.value);
              setAt(0);
            }}
            onKeyDown={(e) => {
              if (e.key === "Escape") onClose();
              if (e.key === "Enter") open(hits[at]);
              if (e.key === "ArrowDown" || e.key === "ArrowUp") {
                e.preventDefault();
                const step = e.key === "ArrowDown" ? 1 : -1;
                setAt((at + step + hits.length) % Math.max(hits.length, 1));
              }
            }}
            placeholder="A page, a keyword, a playbook, a competitor"
            className="h-full min-w-0 flex-1 bg-transparent text-[15px] outline-none placeholder:text-subtle focus-visible:outline-none"
          />
        </label>
        {hits.length ? (
          <ul className="max-h-[50vh] overflow-y-auto p-1.5">
            {hits.map((h, i) => (
              <li key={h.to + h.kind}>
                <button
                  onClick={() => open(h)}
                  onPointerMove={() => setAt(i)}
                  className={cn(
                    "flex h-10 w-full items-center gap-3 rounded-md px-2.5 text-left",
                    i === at && "bg-hover",
                  )}
                >
                  <span className="min-w-0 flex-1 truncate">{h.label}</span>
                  <span className="shrink-0 text-[12.5px] text-muted">
                    {h.kind}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="px-4 py-5 text-[13px] text-muted">
            Nothing by that name. Try a service, a town or a competitor.
          </p>
        )}
      </div>
    </div>
  );
}
