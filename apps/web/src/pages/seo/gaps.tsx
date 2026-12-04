// What a competitor has that you don't, as the Competitors page and the Dashboard both show it: each thing compared
// by its icon, theirs and yours as a pair of bars, what to do about it, and the to-do that does it when a play made one.
import { BadgeCheck, Globe, MessageSquare, Star, Tags, TrendingUp, type LucideIcon } from "lucide-react";
import { cn } from "../../components/ui";
import type { CompetitorGaps, Todo } from "./api";

/** One thing compared, theirs beside yours (modules/seo/src/results/gaps.ts). */
export type Fact = CompetitorGaps["facts"][number];

/** What to do about a gap, in a line under it. */
export const howTo = (f: Fact): string =>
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
export function FactIcon({ fact, whose }: { fact: Fact; whose: "them" | "you" }) {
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
export function Pair({ fact }: { fact: Fact }) {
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

/**
 * The To-do list's fix for a gap, when a play made one: the categories to add, or for a rating, the reviews waiting for
 * a reply. More reviews have no to-do: asking customers isn't something the app can do for you yet (plays.md).
 */
export const fixFor = (f: Pick<Fact, "key">, list: Todo[]) =>
  f.key === "categories"
    ? list.find((s) => s.kind === "profile_change" && (s.payload as { field?: string }).field === "categories")
    : f.key === "rating"
      ? list.find((s) => s.kind === "review_replies")
      : undefined;
