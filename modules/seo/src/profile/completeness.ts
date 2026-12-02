// How complete the linked Google Business Profile is: each thing a profile should have, whether it has it, why it
// matters, and where it's fixed. The checks are plain rules over the profile as Google has it now (`profileChecks`),
// so they can be read, tested and shown the same way everywhere; `profileHealth` adds where each stands in the To-do
// list. Reads only: nothing here changes the profile.

import { and, eq, sql } from "drizzle-orm";
import { domainOf, type Profile } from "@app/integrations";
import type { AppContext } from "@app/kernel";
import type { LocationRow } from "../locations/service";
import { todos, websites } from "../schema";
import { readProfile } from "./service";

/** A description shorter than this leaves out what the business does and where. */
export const DESCRIPTION_MIN = 250;

/** Where a missing thing is put right: a to-do in the list, the opening hours editor, or on Google itself. */
export type Fix = "todo" | "hours" | "google";

export type ProfileCheck = {
  id: "category" | "more_categories" | "description" | "services" | "website" | "phone" | "hours";
  label: string;
  ok: boolean;
  /** What was found, in a sentence. */
  found: string;
  /** Why it matters to customers or to ranking. */
  why: string;
  fix: Fix;
  /** The `profile_change` field its to-do writes, when it has one. */
  todoField: "categories" | "description" | "services" | null;
};

/** The profile against the things it should have. `siteDomain` is the Location's own website, to compare the profile's link with. */
export function profileChecks(p: Profile, siteDomain: string | null): ProfileCheck[] {
  const profileDomain = domainOf(p.website);
  const siteOk = !!profileDomain && (!siteDomain || profileDomain === siteDomain);
  return [
    {
      id: "category",
      label: "Main category",
      ok: !!p.primaryCategory,
      found: p.primaryCategory ? `It's ${p.primaryCategory}.` : "No main category is set.",
      why: "The main category is the strongest signal of what searches the business shows for.",
      fix: "google",
      todoField: null,
    },
    {
      id: "more_categories",
      label: "More categories",
      ok: p.additionalCategories.length >= 1,
      found: p.additionalCategories.length
        ? `${p.additionalCategories.length} more: ${p.additionalCategories.join(", ")}.`
        : "No more categories are set.",
      why: "More categories let the business show for related searches its main one doesn't cover.",
      fix: "todo",
      todoField: "categories",
    },
    {
      id: "description",
      label: "Description",
      ok: (p.description ?? "").length >= DESCRIPTION_MIN,
      found: p.description ? `It's ${p.description.length} characters; Google allows 750.` : "There's no description.",
      why: "It says what the business does and where, in the words people search with.",
      fix: "todo",
      todoField: "description",
    },
    {
      id: "services",
      label: "Services",
      ok: p.services.length >= 1,
      found: p.services.length ? `${p.services.length} listed.` : "No services are listed.",
      why: "Each service you list, with a description, is what Google matches a search for that service to.",
      fix: "todo",
      todoField: "services",
    },
    {
      id: "website",
      label: "Website",
      ok: siteOk,
      found: !profileDomain
        ? "No website is set."
        : siteDomain && profileDomain !== siteDomain
          ? `It links to ${profileDomain}, not ${siteDomain}.`
          : `It links to ${profileDomain}.`,
      why: "The link is how customers reach the site, and how Google ties the profile to it.",
      fix: "google",
      todoField: null,
    },
    {
      id: "phone",
      label: "Phone number",
      ok: !!p.phone,
      found: p.phone ? `It's ${p.phone}.` : "No phone number is set.",
      why: "Calls are the most common way customers act on a profile.",
      fix: "google",
      todoField: null,
    },
    {
      id: "hours",
      label: "Opening hours",
      ok: p.hours.length > 0,
      found: p.hours.length ? "They're set." : "No opening hours are set.",
      why: "Customers pick a business that's open, and Google can say so in search.",
      fix: "hours",
      todoField: null,
    },
  ];
}

export type ProfileHealth = {
  linked: boolean;
  /** The profile as Google has it now, so a page showing more than the checks (the opening hours) reads Google once. */
  profile: Profile | null;
  /** Checks passed, out of every check, as a percentage. 0 when not linked. */
  score: number;
  passed: number;
  total: number;
  checks: (ProfileCheck & { todo: string | null })[];
};

/**
 * The linked profile's checks, with the open to-do each one has (the id of the one that would put it right). Not
 * linked: no checks, `linked: false`.
 */
export async function profileHealth(ctx: AppContext, l: LocationRow): Promise<ProfileHealth> {
  const profile = await readProfile(ctx, l);
  if (!profile) return { linked: false, profile: null, score: 0, passed: 0, total: 0, checks: [] };
  const [site] = l.websiteId ? await ctx.db.select({ domain: websites.domain }).from(websites).where(eq(websites.id, l.websiteId)) : [];
  const open = await ctx.db
    .select({ id: todos.id, field: sql<string>`${todos.payload}->>'field'` })
    .from(todos)
    .where(and(eq(todos.locationId, l.id), eq(todos.kind, "profile_change"), eq(todos.status, "open")));
  const checks = profileChecks(profile, domainOf(site?.domain)).map((c) => ({
    ...c,
    todo: c.ok || !c.todoField ? null : (open.find((o) => o.field === c.todoField)?.id ?? null),
  }));
  const passed = checks.filter((c) => c.ok).length;
  return { linked: true, profile, score: Math.round((passed / checks.length) * 100), passed, total: checks.length, checks };
}
