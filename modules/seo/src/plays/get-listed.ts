// Get listed where AI assistants look: the directories AI answers keep citing.

import type { AppContext } from "@app/kernel";
import { citationsOf, latestAnswers, mentionsOf } from "../results/latest";
import { list } from "../profile/drafts";
import type { Context, Draft, Play } from "./types";

async function listingRule(ctx: AppContext, c: Context): Promise<Draft<"listing">[]> {
  const answers = await latestAnswers(ctx.db, c.l.id);
  if (answers.length < 3) return [];
  const cites = await citationsOf(
    ctx.db,
    answers.map((a) => a.id),
  );
  const known = new Set([...c.rivals.map((r) => r.domain), c.yourDomain].filter(Boolean));
  const byDomain = new Map<string, Set<string>>();
  for (const x of cites) if (!known.has(x.domain)) byDomain.set(x.domain, new Set([...(byDomain.get(x.domain) ?? []), x.answerId]));
  const mentions = await mentionsOf(
    ctx.db,
    answers.map((a) => a.id),
  );
  return [...byDomain]
    .filter(([, ids]) => ids.size >= 2)
    .sort((a, b) => b[1].size - a[1].size)
    .slice(0, 2)
    .map(([domain, ids]) => {
      const named = [...new Set(mentions.filter((m) => ids.has(m.answerId) && m.placeId !== c.l.placeId).map((m) => m.name))].slice(0, 3);
      return {
        kind: "listing" as const,
        title: `Get listed on ${domain}`,
        why: "AI assistants lean on this site when they recommend businesses like yours. Being listed there is how a business gets named.",
        evidence: [
          `Cited in ${ids.size} of ${answers.length} AI answers.`,
          ...(named.length ? [`Those answers named ${list(named)}.`] : []),
        ],
        payload: { domain, citedIn: ids.size, answers: answers.length },
        fingerprint: `listing:${domain}`,
        score: 70 + ids.size,
      };
    });
}

export const play: Play = {
  meta: {
    id: "get-listed",
    title: "Get listed where AI assistants look",
    summary: "Get listed on the directories AI assistants keep citing when they recommend businesses like yours.",
    helps: "ai",
    kind: "listing",
    status: "built",
    remaining: null,
    needs: null,
    applies: "none",
    watches: "The sites AI answers cite when they name businesses like yours",
    auto: null,
    idle: "No directory keeps coming up in AI answers that you're missing from.",
  },
  owns: (kind) => kind === "listing",
  detect: listingRule,
};
