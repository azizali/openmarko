// Get the links your competitors have (ADR 0053).

import { and, eq } from "drizzle-orm";
import type { AppContext } from "@app/kernel";
import { ASKS_AT_ONCE } from "../backlinks/logic";
import { askFingerprint, backlinkFacts, expireBacklinkActions } from "../backlinks/service";
import type { LocationRow } from "../locations/service";
import { list } from "../profile/drafts";
import { todos } from "../schema";
import type { Draft, Play } from "./types";

/**
 * From the latest backlinks reads: the websites best worth asking for a link, among those linking to the competitors
 * whose links were read and not to you (linking to the most of them, then the strongest; five at once). A website
 * already suggested as a listing (AI answers cite it) isn't suggested again here. Once a read finds the website linking
 * to you, an open one expires.
 */
async function askDrafts(ctx: AppContext, l: LocationRow): Promise<Draft<"get_link">[]> {
  const listed = await ctx.db
    .select({ fingerprint: todos.fingerprint })
    .from(todos)
    .where(and(eq(todos.locationId, l.id), eq(todos.kind, "listing")));
  const f = await backlinkFacts(ctx.db, l, new Set(listed.map((x) => x.fingerprint.replace(/^listing:/, ""))));
  if (!f) return [];
  await expireBacklinkActions(
    ctx.db,
    l.id,
    "get_link",
    f.asks.map((g) => askFingerprint(g.domain)),
  );
  const when = f.read.checkedAt.toLocaleDateString("en-US", { month: "short", day: "numeric" });
  return f.asks.slice(0, ASKS_AT_ONCE).map((g): Draft<"get_link"> => {
    const names = g.linksTo.map(f.nameOf);
    return {
      kind: "get_link",
      title: g.directory ? `Get listed on ${g.domain}` : `Ask ${g.domain} for a link`,
      why: `${list(names)} ${names.length === 1 ? "has" : "have"} a link from this website and you don't. Links from other websites tell Google people vouch for a business, which lifts it on Google search and the map.`,
      evidence: [
        `Links to ${list(names)}, not to ${f.read.target}.`,
        ...(g.rank !== null ? [`Its authority is ${g.rank} of 100.`] : []),
        ...g.pages
          .filter((p) => p.to.length > 1)
          .slice(0, 1)
          .map((p) => `One of its pages links to ${list(p.to.map((x) => x.name))}: ${p.title ?? p.url}.`),
        `From the backlinks read of ${when}.`,
      ],
      payload: {
        domain: g.domain,
        rank: g.rank,
        directory: g.directory,
        linksTo: g.linksTo.map((d) => ({ domain: d, name: f.nameOf(d) })),
        pages: g.pages.slice(0, 3).map((p) => ({ url: p.url, title: p.title, linksTo: [...new Set(p.to.map((x) => x.name))] })),
        helps: ["keywords", "maps"],
      },
      fingerprint: askFingerprint(g.domain),
      score: 35 + 5 * g.linksTo.length + Math.round((g.rank ?? 0) / 20),
      checkId: f.read.checkId,
    };
  });
}

export const play: Play = {
  meta: {
    id: "backlink-gap",
    title: "Get the links your competitors have",
    summary: "Ask for links from the websites that link to your competitors and not to you, starting with the ones that link to the most.",
    helps: "keywords",
    kind: "get_link",
    status: "built",
    remaining: null,
    needs: "backlinks",
    applies: "none",
    watches: "The websites linking to the competitors you picked",
    auto: null,
    idle: "No website links to the competitors whose links you read without linking to you too.",
  },
  owns: (kind) => kind === "get_link",
  detect: (ctx, c) => askDrafts(ctx, c.l),
};
