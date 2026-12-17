// Use the categories your competitors use (ADR 0044).

import { unlessEmergency } from "../lib/emergency";
import { list } from "../profile/drafts";
import { fieldOf, type Context, type Draft, type Play } from "./types";

/** Google allows a main category and up to 9 more. */
export const MORE_CATEGORIES = 9;

/**
 * The "steal their categories" play. The businesses ahead of you on the map, with every category their profile lists
 * (place-details.ts): a category at least two of the top three list, or the one first on the map lists, that your
 * profile doesn't. The owner ticks the ones that describe the business: each is a search Google can show it for, and a
 * wrong one shows it to people looking for something else.
 */
export function categoryDrafts(c: Context, max = 5): Draft<"profile_change">[] {
  const top = c.rivals.slice(0, 3);
  const first = top[0];
  if (!first || !c.yourCategories.length) return [];
  const mine = new Set(c.yourCategories.map((x) => x.toLowerCase()));
  const who = new Map<string, { name: string; by: string[] }>();
  for (const r of top)
    for (const cat of r.categories) {
      if (mine.has(cat.toLowerCase())) continue;
      const k = cat.toLowerCase();
      const held = who.get(k) ?? { name: cat, by: [] };
      if (!held.by.includes(r.name)) held.by.push(r.name);
      who.set(k, held);
    }
  const room = MORE_CATEGORIES + 1 - c.yourCategories.length;
  const missing = unlessEmergency(c.l, [...who.values()], (x) => x.name)
    .filter((x) => x.by.length >= 2 || x.by.includes(first.name))
    .sort((a, b) => b.by.length - a.by.length)
    .slice(0, Math.min(max, room));
  if (!missing.length) return [];
  const added = missing.map((m) => m.name);
  const yourMain = c.profile?.primaryCategory ?? c.yourCategories[0];
  const mainDiffers = first.primaryCategory && yourMain && first.primaryCategory.toLowerCase() !== yourMain.toLowerCase();
  return [
    {
      kind: "profile_change",
      title:
        added.length === 1
          ? `Add “${added[0]}”, a category the businesses ahead of you use`
          : `Add the categories the businesses ahead of you use`,
      why: `Google shows a business for searches that match its categories. The businesses ahead of you on the map list ${added.length === 1 ? "this one" : "these"} and you don't. Tick the ones that describe what you do.`,
      // Who lists each one is said beside it, in the list to tick.
      evidence: [
        `${first.name} is in the top 3 on more of your map than anyone else; the categories are from its profile and the next two's.`,
        ...(mainDiffers ? [`${first.name}'s main category is “${first.primaryCategory}”; yours is “${yourMain}”.`] : []),
      ],
      payload: {
        field: "categories",
        before: c.yourCategories,
        after: [...c.yourCategories, ...added],
        from: { name: first.name, placeId: first.placeId },
        notes: Object.fromEntries(missing.map((m) => [m.name, `Listed by ${list(m.by)}`])),
      },
      fingerprint: `profile_change:categories:${added
        .map((a) => a.toLowerCase())
        .sort()
        .join("|")}`,
      score: 90,
    },
  ];
}

export const play: Play = {
  meta: {
    id: "steal-categories",
    title: "Use the categories your competitors use",
    summary:
      "Add the Google Business Profile categories the businesses ahead of you list and you don't, read from their full profiles, so you show in more searches. You tick the ones that describe your business.",
    helps: "maps",
    kind: "profile_change",
    picks: true,
    status: "built",
    remaining: null,
    needs: "map_scan",
    applies: "google",
    watches: "The top 3 on your map",
    // You tick which categories describe the business, so Auto-apply never adds them on its own (ADR 0044).
    auto: null,
    idle: "Neither the business first on your map nor two of the top three list a category you are missing.",
  },
  owns: (kind, payload) => kind === "profile_change" && fieldOf(payload) === "categories",
  detect: (_ctx, c) => categoryDrafts(c),
};
