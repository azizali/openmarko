// Backlinks, from one read: which websites linking to competitors are worth asking for a link, and where a page other
// websites link to but that's gone should send its visitors. Pure: the read in, the asks and redirects out.
//
// A website that links to several competitors and not to you is the likeliest to link to you too: it links to
// businesses like yours (a directory, the local paper, a supplier's "find a provider"). One linking to a single
// competitor may be that business's own friend, so with two competitors or more it takes two. Sites everyone links to
// without asking (search engines, link shorteners) are left out.

import { pathOf, wordsOf } from "../key-pages/logic";

export type GapSite = { domain: string; rank: number | null; linksTo: string[] };

/** Websites asked at once: past five, a list of asks is a chore nobody starts. */
export const ASKS_AT_ONCE = 5;

/** Websites nobody asks for a link: they link to everyone, or to no one on purpose. */
const NOT_ASKED = new Set([
  "google.com",
  "goo.gl",
  "g.page",
  "bit.ly",
  "t.co",
  "youtube.com",
  "wikipedia.org",
  "archive.org",
  "web.archive.org",
  "pinterest.com",
]);

/** Directories and review sites: you add your own listing, rather than ask. */
const DIRECTORIES = new Set([
  "yelp.com",
  "bbb.org",
  "yellowpages.com",
  "facebook.com",
  "nextdoor.com",
  "mapquest.com",
  "foursquare.com",
  "manta.com",
  "angi.com",
  "thumbtack.com",
  "houzz.com",
  "healthgrades.com",
  "zocdoc.com",
  "opencare.com",
  "tripadvisor.com",
  "superpages.com",
  "citysearch.com",
  "chamberofcommerce.com",
  "bing.com",
  "apple.com",
  "linkedin.com",
  "instagram.com",
]);

const root = (domain: string) =>
  domain
    .replace(/^www\./, "")
    .split(".")
    .slice(-2)
    .join(".");

/** A spam score (the provider's, 0 to 100) at or past this, and a website's links are spam: never listed as worth asking. */
export const SPAMMY = 50;
export const isSpam = (score: number | null) => (score ?? 0) >= SPAMMY;

/** Whether a website is a directory (you list yourself there), else a site to ask. */
export const isDirectory = (domain: string) => DIRECTORIES.has(root(domain)) || /director|listing|yellow|citation/.test(domain);

/**
 * The websites worth asking for a link, best first: linking to the most competitors, then the strongest. `skip` is
 * websites already suggested another way (a listing AI answers cite).
 */
export function asksFrom<G extends GapSite>(gap: G[], rivals: number, skip: Set<string> = new Set()): G[] {
  const need = rivals >= 2 ? 2 : 1;
  return gap
    .filter((g) => g.linksTo.length >= need && !NOT_ASKED.has(root(g.domain)) && !skip.has(g.domain))
    .toSorted((a, b) => b.linksTo.length - a.linksTo.length || (b.rank ?? 0) - (a.rank ?? 0) || a.domain.localeCompare(b.domain));
}

/**
 * Where a page that's gone should send its visitors: a live page whose address or title shares a word of its address
 * ("/teeth-whitening-offer" → "/services/whitening"). A key page first, then the shallowest (a service's page before a
 * post that mentions it), then the one sharing most; else the home page.
 */
export function redirectTo(
  url: string,
  live: { url: string; title: string | null; depth: number | null }[],
  keyPaths: Set<string> = new Set(),
): string {
  const words = [...new Set(wordsOf(pathOf(url)))];
  if (!words.length) return "/";
  const gone = pathOf(url);
  const scored = live.flatMap((p) => {
    const path = pathOf(p.url);
    if (path === "/" || path === gone) return [];
    const about = new Set(wordsOf(`${path} ${p.title ?? ""}`));
    const score = words.filter((w) => about.has(w)).length;
    return score ? [{ path, score, depth: p.depth ?? 9, key: keyPaths.has(path) }] : [];
  });
  const best = scored.toSorted(
    (a, b) => Number(b.key) - Number(a.key) || a.depth - b.depth || b.score - a.score || a.path.localeCompare(b.path),
  )[0];
  return best?.path ?? "/";
}
