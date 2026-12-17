// The plain wording the app drafts for a profile without a model: a description and a blurb for each service, made from
// what the business entered. To-dos use them (the plays, plays/*.ts), and so does a suggestion when no model is available
// (suggest.ts), so the two say the same thing.

import type { Profile } from "@app/integrations";
import { limits } from "./details";

/** "a, b and c". */
export const list = (names: string[]) =>
  names.length <= 1 ? (names[0] ?? "") : `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;

type Business = { name: string; city: string | null; takesEmergencies?: boolean | null };

/** A short description: what the business is, where, what it offers, how to reach it. */
export function descriptionDraft(l: Business & { services: string[] }, p: Pick<Profile, "primaryCategory" | "phone">): string {
  const services = l.services.slice(0, 6);
  const category = (p.primaryCategory ?? "business").toLowerCase();
  return [
    `${l.name} is a ${category}${l.city ? ` in ${l.city}` : ""}.`,
    services.length ? `We offer ${list(services.map((s) => s.toLowerCase()))}.` : "",
    // Only when the owner said so (Setup, Settings): a business that doesn't take it must never claim it.
    l.takesEmergencies ? "We take emergency and same-day appointments." : "",
    p.phone ? `Call ${p.phone} or book online.` : "Book online or stop by.",
  ]
    .filter(Boolean)
    .join(" ")
    .slice(0, limits.description);
}

/** What a service's description says on the profile: the service, where, and how to reach the business. */
export function serviceBlurb(l: Business, phone: string | null, service: string): string {
  const where = l.city ? ` in ${l.city}` : "";
  const call = phone ? `Call ${phone} to book.` : "Contact us to book.";
  return `${l.name} offers ${service.toLowerCase()}${where}. ${call}`.slice(0, limits.serviceDescription);
}
