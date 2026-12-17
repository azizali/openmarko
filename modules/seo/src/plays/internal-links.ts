// Link from pages that get visitors to the pages that earn (ADR 0038, 0047).

import type { AppContext } from "@app/kernel";
import type { LocationRow } from "../locations/service";
import { pathOf } from "../key-pages/logic";
import { expireAdded, keyPageFacts, linkFingerprint } from "../key-pages/service";
import { list } from "../profile/drafts";
import { fmt } from "./context";
import type { Draft, Play } from "./types";

/**
 * Links worth adding, from the latest crawl: one to-do per key page, naming up to three pages about its keywords
 * that don't link to it, and the words to link with. With Search Console linked, those are the pages that get the most
 * clicks from Google (key-pages/logic.ts). While it's open it takes the latest pages; once the crawl finds
 * the links (or the page stops being a key page, or its keywords change) it expires.
 */
export async function linkDrafts(ctx: AppContext, l: LocationRow): Promise<Draft<"add_link">[]> {
  const facts = await keyPageFacts(ctx.db, l);
  if (!facts) return [];
  const when = facts.audit.checkedAt.toLocaleDateString("en-US", { month: "short", day: "numeric" });
  const drafts = facts.keyPages.flatMap((k): Draft<"add_link">[] => {
    if (!k.url || !k.keyword || !k.from.length) return [];
    const n = k.from.length;
    const payload = { keyword: k.keyword, monthlySearches: k.monthlySearches, to: k.url, from: k.from };
    const clicked = k.from.filter((f) => (f.clicks ?? 0) > 0);
    return [
      {
        kind: "add_link",
        title: `Link to ${k.path} from ${n} ${n === 1 ? "page" : "pages"} about "${k.keyword}"`,
        why: `${k.path} is a key page, and pages about "${k.keyword}" don't link to it. Links whose words name the keyword tell Google which page to show for it, and pass on some of the linking page's weight.`,
        evidence: [
          `${k.path} is a key page for "${k.keyword}", with ${k.linksIn} ${k.linksIn === 1 ? "page" : "pages"} of ${facts.audit.domain} linking to it.`,
          ...(k.monthlySearches ? [`About ${fmt(k.monthlySearches)} searches a month.`] : []),
          `Found in the crawl of ${facts.audit.domain} on ${when}: ${list(k.from.map((f) => pathOf(f.url)))} ${n === 1 ? "doesn't" : "don't"} link there.`,
          ...(clicked.length
            ? [
                `From Search Console, the last 28 days: ${list(clicked.map((f) => `${pathOf(f.url)} got ${fmt(f.clicks!)} ${f.clicks === 1 ? "click" : "clicks"}`))} from Google. A link from a page people reach passes on more.`,
              ]
            : []),
        ],
        payload,
        fingerprint: linkFingerprint({ path: k.path, keyword: k.keyword }),
        score: 45 + Math.min(15, Math.round((k.monthlySearches ?? 0) / 200)),
        checkId: facts.audit.checkId,
      },
    ];
  });
  await expireAdded(
    ctx.db,
    l.id,
    drafts.map((d) => d.fingerprint),
  );
  return drafts;
}

export const play: Play = {
  meta: {
    id: "internal-links",
    title: "Link from pages that get visitors to the pages that earn",
    summary:
      "Add links on your site to a key page from the pages about its keywords, the ones that get the most clicks from Google first, so it gets their authority.",
    helps: "keywords",
    kind: "add_link",
    status: "built",
    remaining: null,
    needs: "site_audit",
    applies: "website",
    watches: "Links to your key pages",
    auto: null,
    idle: "Every key page already has links from the pages about its keywords.",
  },
  owns: (kind) => kind === "add_link",
  detect: (ctx, c) => linkDrafts(ctx, c.l),
};
