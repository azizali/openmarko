// What a member may set on the profile besides its hours (hours.ts): the main and more categories, the description,
// the services, the website and the phone. Each change goes out under the business's name at once, so what Google
// would refuse or what would mislead is refused here first, in plain words.

import { invalid } from "@app/kernel";
import type { ProfileChange, ServiceItem } from "@app/integrations";

/** Google's own limits on a profile. */
export const limits = {
  description: 750,
  serviceName: 140,
  serviceDescription: 300,
  services: 100,
  moreCategories: 9,
  category: 120,
} as const;

const clean = (s: string) => s.trim().replace(/\s+/g, " ");

function checkCategory(name: string): string {
  const v = clean(name);
  if (!v || v.length > limits.category) throw invalid("A category is a name from Google's list, like Dentist.");
  return v;
}

/** The website as Google stores it: an http or https address with a host. */
export function checkWebsite(raw: string): string {
  const v = raw.trim();
  let url: URL;
  try {
    url = new URL(/^https?:\/\//i.test(v) ? v : `https://${v}`);
  } catch {
    throw invalid("That isn't a web address. Write it like https://example.com.");
  }
  if (!url.hostname.includes(".")) throw invalid("That isn't a web address. Write it like https://example.com.");
  return url.toString();
}

/** A phone number people can dial: 7 to 15 digits, with an optional + and the usual spaces, dashes, dots and brackets. */
export function checkPhone(raw: string): string {
  const v = raw.trim();
  const digits = v.replace(/\D/g, "").length;
  if (!/^\+?[\d\s().-]+$/.test(v) || digits < 7 || digits > 15) throw invalid("That isn't a phone number. Write it like (512) 555-0100.");
  return v;
}

/** Google doesn't allow links in a description, so one is refused here rather than by Google after the change is sent. */
export function checkDescription(raw: string): string {
  const v = raw.trim();
  if (v.length > limits.description) throw invalid(`A description is ${limits.description} characters at most; this is ${v.length}.`);
  if (/https?:\/\/|www\./i.test(v)) throw invalid("Google doesn't allow links in the description.");
  return v;
}

export function checkServices(items: ServiceItem[]): ServiceItem[] {
  if (items.length > limits.services) throw invalid(`A profile lists up to ${limits.services} services.`);
  const seen = new Set<string>();
  return items.map((s) => {
    const label = clean(s.label);
    const description = s.description.trim();
    if (label.length < 2 || label.length > limits.serviceName) throw invalid(`A service name is 2 to ${limits.serviceName} characters.`);
    if (description.length > limits.serviceDescription)
      throw invalid(`“${label}”: a service description is ${limits.serviceDescription} characters at most.`);
    if (seen.has(label.toLowerCase())) throw invalid(`“${label}” is listed twice.`);
    seen.add(label.toLowerCase());
    return { label, description };
  });
}

/**
 * Checks a change to the profile's details and returns it cleaned. `primaryNow` is the profile's current main
 * category, so a "more categories" list can't repeat the main one whether or not it's being changed.
 */
export function checkDetails(change: ProfileChange, primaryNow: string | null): ProfileChange {
  const out: ProfileChange = {};
  if (change.primaryCategory !== undefined) out.primaryCategory = checkCategory(change.primaryCategory);
  const primary = (out.primaryCategory ?? primaryNow ?? "").toLowerCase();
  if (change.additionalCategories) {
    // Each category once, as first written.
    const seen = new Map<string, string>();
    for (const c of change.additionalCategories.map(checkCategory)) if (!seen.has(c.toLowerCase())) seen.set(c.toLowerCase(), c);
    const more = [...seen.entries()];
    if (more.length > limits.moreCategories) throw invalid(`A profile has up to ${limits.moreCategories} more categories.`);
    if (more.some(([k]) => k === primary)) throw invalid("The main category can't also be one of the more categories.");
    out.additionalCategories = more.map(([, v]) => v);
  }
  if (change.description !== undefined) out.description = checkDescription(change.description);
  if (change.services) out.services = checkServices(change.services);
  if (change.website !== undefined) out.website = checkWebsite(change.website);
  if (change.phone !== undefined) out.phone = checkPhone(change.phone);
  return out;
}
