// Track what people ask AI assistants: Google's "People also ask" for the tracked keywords.

import type { AppContext } from "@app/kernel";
import { latestSerps } from "../results/latest";
import { normalizeQuestion } from "../lib/text";
import type { Context, Draft, Play } from "./types";

async function questionRule(ctx: AppContext, c: Context): Promise<Draft<"track_question">[]> {
  const serps = await latestSerps(ctx.db, c.l.id);
  const seen = new Map<string, number>();
  for (const s of serps) for (const q of s.peopleAlsoAsk) seen.set(normalizeQuestion(q), (seen.get(normalizeQuestion(q)) ?? 0) + 1);
  return [...seen]
    .filter(([q]) => !c.trackedQuestions.has(q.toLowerCase()))
    .sort((a, b) => b[1] - a[1])
    .slice(0, 2)
    .map(([text, n]) => ({
      kind: "track_question" as const,
      title: `Track “${text}”`,
      why: "People ask this on Google, so they ask AI assistants too. Tracking it shows whether they recommend you.",
      evidence: [`Google shows it under “People also ask” for ${n} of your keywords.`],
      payload: { text },
      fingerprint: `track_question:${text.toLowerCase()}`,
      score: 35 + n,
    }));
}

export const play: Play = {
  meta: {
    id: "track-questions",
    title: "Track what people ask AI assistants",
    summary: "Ask the AI assistants the questions Google shows people asking about your keywords, to see whether they name you.",
    helps: "ai",
    kind: "track_question",
    status: "built",
    remaining: null,
    needs: null,
    applies: "app",
    watches: "The questions Google shows people asking about your keywords",
    auto: "seo.track",
    idle: "Every question Google shows for your keywords is already asked.",
  },
  owns: (kind) => kind === "track_question",
  detect: questionRule,
};
