// Redirect the gone pages other websites link to (ADR 0053).

import type { AppContext } from "@app/kernel";
import { backlinkFacts, expireBacklinkActions, redirectFingerprint } from "../backlinks/service";
import type { LocationRow } from "../locations/service";
import { list } from "../profile/drafts";
import type { Draft, Play } from "./types";

/** A redirect for each page other websites link to that's gone. Once a read finds it answering, an open one expires. */
async function redirectDrafts(ctx: AppContext, l: LocationRow): Promise<Draft<"redirect">[]> {
  const f = await backlinkFacts(ctx.db, l);
  if (!f) return [];
  await expireBacklinkActions(
    ctx.db,
    l.id,
    "redirect",
    f.broken.map((b) => redirectFingerprint(b.path)),
  );
  const when = f.read.checkedAt.toLocaleDateString("en-US", { month: "short", day: "numeric" });
  return f.broken.map((b): Draft<"redirect"> => {
    const n = b.sites;
    return {
      kind: "redirect",
      title: `Redirect ${b.path}: ${n} ${n === 1 ? "website links" : "websites link"} to a page that's gone`,
      why: "Other websites link to this page and it answers with an error, so their visitors and the weight their links carry are lost. A permanent redirect to the page that replaced it keeps both.",
      evidence: [
        `${b.path} answers ${b.statusCode ?? "with an error"}.`,
        `Linked from ${list(b.from.slice(0, 3).map((x) => x.domain))}.`,
        `From the backlinks read of ${when}.`,
      ],
      payload: { url: b.url, path: b.path, statusCode: b.statusCode, sites: n, from: b.from, to: b.redirectTo },
      fingerprint: redirectFingerprint(b.path),
      score: 50 + Math.min(20, n * 3),
      checkId: f.read.checkId,
    };
  });
}

export const play: Play = {
  meta: {
    id: "broken-backlinks",
    title: "Keep the links to pages that are gone",
    summary: "Redirect pages of your site that other websites link to but that no longer load, so you keep their visitors and weight.",
    helps: "keywords",
    kind: "redirect",
    status: "built",
    remaining: null,
    needs: "backlinks",
    applies: "website",
    watches: "Links from other websites to your pages that are gone",
    auto: null,
    idle: "Every page other websites link to still loads.",
  },
  owns: (kind) => kind === "redirect",
  detect: (ctx, c) => redirectDrafts(ctx, c.l),
};
