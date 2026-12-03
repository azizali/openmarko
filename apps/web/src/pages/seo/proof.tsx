// The proof beside a done to-do: whether the change landed, and what the numbers did since. It never says a change
// caused a result: a number the to-do names itself is shown plainly; the ranking it should move is shown "since
// then", with how many other changes share it. The server works it out (modules/seo/src/todos/proof.ts).
import { ArrowDown, ArrowUp } from "lucide-react";
import { cn } from "../../components/ui";
import { fmtDate } from "../../lib/api";
import type { Todo } from "./api";

type ProofData = NonNullable<Todo["proof"]>;
type Measure = ProofData["measures"][number];

const confirmedTone: Record<ProofData["confirmed"]["state"], string> = {
  yes: "text-good",
  partly: "text-warn",
  no: "text-warn",
  live: "text-muted",
  waiting: "text-muted",
  unchecked: "text-muted",
};

function value(m: Measure, v: number | null): string {
  if (m.unit === "percent") return `${v ?? 0}%`;
  if (m.unit === "position") return v === null ? "not found" : `#${v}`;
  return m.total === null ? String(v ?? 0) : `${v ?? 0} of ${m.total}`;
}

/** How sure the number is, in a few words: who shares it, and whether it's too soon to read much into. */
function note(m: Measure): string {
  if (m.state === "waiting") return "before. The next check shows what changed.";
  if (m.state === "first") return `first reading${m.readAt ? `, ${fmtDate(m.readAt)}` : ""}`;
  const shared =
    m.scope === "shared" && m.sharedWith > 0 ? `, with ${m.sharedWith} other ${m.sharedWith === 1 ? "change" : "changes"}` : "";
  const early = m.state === "early" ? " (early: Google takes a few weeks)" : "";
  return `since then${shared}${early}`;
}

function MeasureLine({ m }: { m: Measure }) {
  const compared = m.state === "early" || m.state === "read";
  // An early reading is shown without good or bad: a few days say little, and a small dip shouldn't alarm.
  const direction = m.state === "read" ? m.direction : null;
  const Icon = direction === "better" ? ArrowUp : direction === "worse" ? ArrowDown : null;
  return (
    <p className="text-[12.5px] text-muted">
      {m.label}:{" "}
      <span
        className={cn(
          "inline-flex items-center gap-0.5 font-medium tabular-nums",
          direction === "better" ? "text-good" : direction === "worse" ? "text-bad" : "text-fg",
        )}
      >
        {Icon && <Icon size={12} aria-label={direction === "better" ? "Better" : "Worse"} />}
        {compared ? `${value(m, m.before)} → ${value(m, m.now)}` : value(m, m.state === "first" ? m.now : m.before)}
      </span>{" "}
      {note(m)}
    </p>
  );
}

/** A done to-do's proof: what was confirmed, then each number. `brief` keeps to one line, for the dashboard. */
export function Proof({ proof, brief = false }: { proof: Todo["proof"]; brief?: boolean }) {
  if (!proof) return null;
  const [first] = proof.measures;
  if (brief)
    return first && first.state !== "waiting" ? (
      <MeasureLine m={first} />
    ) : (
      <p className={cn("text-[12.5px]", confirmedTone[proof.confirmed.state])}>{proof.confirmed.text}</p>
    );
  return (
    <div className="mt-1 space-y-0.5">
      <p className={cn("text-[12.5px]", confirmedTone[proof.confirmed.state])}>{proof.confirmed.text}</p>
      {proof.measures.map((m) => (
        <MeasureLine key={`${m.scope}:${m.label}`} m={m} />
      ))}
    </div>
  );
}
