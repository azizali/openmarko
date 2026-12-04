// What Setup suggests tracking, worked out from what the person picked: the searches to ask the keyword provider about
// (seeds), which of what comes back are about this business, and the questions to put to the AI assistants. Pure
// functions, so the shape of the suggestions can be read and tested without a provider.

import { wordsOf } from "../catalog/categories";

/** What the person picked or the business offers: each one feeds a different kind of search. */
export type Focus = { categories: string[]; cities: string[]; services: string[] };

/** Words that only qualify a search ("best", "near me"): a term made of these and generic words names nothing. */
const filler = new Set([
  "near",
  "me",
  "best",
  "top",
  "local",
  "cheap",
  "affordable",
  "in",
  "for",
  "of",
  "my",
  "a",
  "to",
  "cost",
  "price",
  "prices",
]);

/**
 * A term that names no kind of business or service: "services", "service near me", "best company". Never suggested,
 * as a keyword or a service.
 */
export const meaningless = (term: string) => wordsOf(term).every((w) => filler.has(w));

const plural = (s: string) => (/(s|x|ch|sh)$/.test(s) ? `${s}es` : /[^aeiou]y$/.test(s) ? `${s.slice(0, -1)}ies` : `${s}s`);

/**
 * The searches to ask about, most useful first, so a cap cuts the least useful. Beyond "category city":
 *   - each service in the first city ("mice removal austin"), the long tail customers actually type
 *   - the category and each service on their own ("bee exterminator"): not every search names a place
 *   - "near me" for the main ones
 * With `emergency`, the main category's emergency search comes first. A cap of 16 keeps a request's cost in check; every category still gets its first city before any gets a second.
 */
export function keywordSeeds({ categories, cities, services }: Focus, cap = 16, emergency = false): string[] {
  const topServices = services.slice(0, 6);
  const [first, ...others] = cities;
  const seeds = [
    // A business that takes emergency work is found by those searches; one that doesn't isn't offered them.
    ...(emergency && categories[0] ? [`emergency ${categories[0]}${first ? ` ${first}` : ""}`] : []),
    ...categories.map((c) => (first ? `${c} ${first}` : c)),
    ...topServices.map((s) => (first ? `${s} ${first}` : s)),
    ...others.flatMap((city) => categories.map((c) => `${c} ${city}`)),
    ...(first ? categories.map((c) => c) : []),
    ...topServices.slice(0, 3).map((s) => `${s} near me`),
    ...categories.slice(0, 2).map((c) => `${c} near me`),
    ...others.flatMap((city) => topServices.slice(0, 2).map((s) => `${s} ${city}`)),
  ];
  return [...new Set(seeds.map((s) => s.trim()).filter(Boolean))].slice(0, cap);
}

/**
 * Whether a term the provider suggested is about this business: it names a chosen city, says "near me", or shares a
 * meaningful word with a category or service ("mice" with "mice removal"), so searches without a place are kept.
 */
export function isRelevant(term: string, { categories, cities, services }: Focus): boolean {
  if (term.includes("near me") || cities.some((c) => term.includes(c))) return true;
  const about = new Set([...categories, ...services].flatMap(wordsOf));
  return term.split(/[^a-z0-9]+/).some((w) => about.has(w));
}

/** Questions people put to an AI assistant about this kind of business, in the main city (and, for the first, the others). */
export function questionsFor({ categories, cities, services }: Focus, where: string): string[] {
  const [category, ...moreCategories] = categories;
  if (!category) return [];
  const places = cities.length > 1 ? cities.slice(0, 3) : [where];
  return [
    ...new Set([
      `Who is the best ${category} in ${where}?`,
      `Which ${plural(category)} in ${where} have the best reviews?`,
      ...services.slice(0, 5).map((s) => `Where can I get ${s} in ${where}?`),
      ...services.slice(0, 3).map((s) => `How much does ${s} cost in ${where}?`),
      `Who is the most affordable ${category} in ${where}?`,
      ...moreCategories.slice(0, 2).map((c) => `Who is the best ${c} in ${where}?`),
      ...places.slice(1).map((p) => `Who is the best ${category} in ${p}?`),
      `Who offers ${services[0] ?? category} near me?`,
    ]),
  ];
}

/** Edit distance up to 1: "jnj" and "jjs" are both one step from "jj". */
const nearly = (a: string, b: string) => {
  if (Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  while (i < a.length && i < b.length && a[i] === b[i]) i++;
  if (a.length === b.length) return a.slice(i + 1) === b.slice(i + 1);
  const [long, short] = a.length > b.length ? [a, b] : [b, a];
  return long.slice(i + 1) === short.slice(i);
};

/**
 * The words that are the business's own name ("jj"; "fish" is not, it says what it sells), from its name and domain, less
 * any word that is also about what it does. A search with one of them, or a typo of one, is a search for the business.
 */
export function brandWords(names: string[], { categories, services }: Focus): Set<string> {
  const about = new Set([...categories, ...services].flatMap(wordsOf));
  const words = names.flatMap((n) =>
    n
      .toLowerCase()
      .replace(/\.(com|net|org|co|us|biz)\b.*/, "")
      .split(/[^a-z0-9]+/),
  );
  return new Set(
    words.filter((w) => w.length >= 2 && !filler.has(w) && !about.has(w) && !(w.length > 3 && about.has(w.replace(/s$/, "")))),
  );
}

/** Whether a term is a search for the business itself ("jj fish", "jnj", "jjs chicken"): never worth tracking as a keyword. */
export const isBranded = (term: string, brand: Set<string>) =>
  term.split(/[^a-z0-9]+/).some((w) => w.length >= 2 && [...brand].some((b) => w === b || (b.length <= 4 && nearly(w, b))));

/** A term with the places in it taken out: "exterminator austin tx" is "exterminator". */
export function withoutPlace(term: string, geo: Set<string>): string {
  return term
    .split(" ")
    .filter((w) => w && !geo.has(w))
    .join(" ")
    .trim();
}

/**
 * What to search on Google Maps. Maps already knows where the searcher stands (each spot of the grid), so people type
 * what they want, not where: "exterminator", "mice removal", "pest control near me". From the categories, the services,
 * and the provider's ideas with the places taken out; short (up to four words), as people type on a map.
 */
export function mapsTerms({ categories, services }: Focus, ideas: string[], geo: Set<string>): string[] {
  const own = [...categories, ...services];
  const fromIdeas = ideas.map((t) => withoutPlace(t, geo)).filter((t) => t && t.split(" ").length <= 4);
  return [...new Set([...own, ...own.slice(0, 4).map((x) => `${x} near me`), ...fromIdeas])].filter((t) => !meaningless(t));
}

/**
 * What to search on Google: here people name the place ("pest control round rock") or ask in full ("how to get rid of
 * mice in walls"). Every category and service in every city, "best … in …", and the provider's ideas about the business.
 */
export function organicTerms({ categories, cities, services }: Focus, ideas: string[]): string[] {
  // A provider idea is kept when it names a place, or is long enough to be a question; "chicken wings" ranks nowhere local.
  const local = (t: string) => t.includes("near me") || cities.some((c) => t.includes(c)) || t.split(" ").length >= 4;
  const own = [...categories, ...services.slice(0, 6)];
  return [
    ...new Set([
      ...cities.flatMap((city) => own.map((x) => `${x} ${city}`)),
      ...cities.slice(0, 2).flatMap((city) => categories.slice(0, 2).map((c) => `best ${c} in ${city}`)),
      ...ideas.filter(local),
    ]),
  ].filter((t) => !meaningless(withoutCities(t, cities)));
}

/** A term with the chosen cities taken out: "services austin" is "services". */
const withoutCities = (term: string, cities: string[]) => cities.reduce((t, c) => t.replace(c, " "), term).trim();
