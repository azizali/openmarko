// Drafts for the profile's description and services, for a member to read, change and then save: a model writes them
// when one is set up (ctx.textModel, the ai module), and the plain wording of drafts.ts stands in when it isn't, when the
// Plan's allowance is used up, or when the model's answer breaks a rule Google has (too long, a link, not a list).
// Nothing here changes the profile.

import { z } from "zod";
import { textModelOf, type AppContext } from "@app/kernel";
import type { Profile, ServiceItem } from "@app/integrations";
import type { LocationRow } from "../locations/service";
import { checkDescription, checkServices, limits } from "./details";
import { descriptionDraft, serviceBlurb } from "./drafts";

/** Who wrote it: a model, or the plain wording built from what the business entered. */
export type By = "model" | "template";

const facts = (l: LocationRow, p: Profile) =>
  [
    `Business: ${l.name}`,
    l.city ? `City: ${l.city}` : null,
    p.primaryCategory ? `Main category: ${p.primaryCategory}` : null,
    p.additionalCategories.length ? `More categories: ${p.additionalCategories.join(", ")}` : null,
    l.services.length ? `Services it entered: ${l.services.join(", ")}` : null,
    p.services.length ? `Services already on its profile: ${p.services.map((s) => s.label).join(", ")}` : null,
    p.description ? `Its current description: ${p.description}` : null,
  ]
    .filter(Boolean)
    .join("\n");

const DESCRIPTION_SYSTEM = [
  "You write the description on a local business's Google Business Profile.",
  "Rules: 400 to 700 characters. Plain and specific. Say what the business does, which services, and where, in the words customers search with.",
  "No links, no phone numbers, no emoji, no capital-letter shouting, no prices or offers, no claims like 'best' or '#1'.",
  "Use only the facts given; do not invent awards, years or staff. Write in the first person plural ('we').",
  "Answer with the description only.",
].join(" ");

export async function suggestDescription(ctx: AppContext, l: LocationRow, p: Profile): Promise<{ text: string; by: By }> {
  const model = textModelOf(ctx);
  if (model) {
    try {
      const text = await model.complete({
        organizationId: l.organizationId,
        system: DESCRIPTION_SYSTEM,
        prompt: facts(l, p),
        maxOutputTokens: 400,
      });
      return { text: checkDescription(text.replace(/^["“]|["”]$/g, "")), by: "model" };
    } catch {
      // No model set up, no allowance left, or an answer Google would refuse: the plain draft below.
    }
  }
  return { text: descriptionDraft(l, p), by: "template" };
}

const SERVICES_SYSTEM = [
  "You list the services on a local business's Google Business Profile, each with a short description.",
  `Answer with a JSON array only, no other text: [{"label": "...", "description": "..."}].`,
  `3 to 10 services. A label is a plain service name, at most 60 characters. A description is one or two sentences, at most ${limits.serviceDescription} characters, that names the service and the city.`,
  "Start from the services the business entered or already lists; add only services that are typical for its category. No prices, links or phone numbers.",
].join(" ");

const answer = z.array(z.object({ label: z.string(), description: z.string() })).min(1);

/** A model answers in prose around its JSON sometimes; take the array. */
const jsonArray = (text: string): unknown => {
  const from = text.indexOf("[");
  const to = text.lastIndexOf("]");
  return from >= 0 && to > from ? JSON.parse(text.slice(from, to + 1)) : null;
};

export async function suggestServices(ctx: AppContext, l: LocationRow, p: Profile): Promise<{ services: ServiceItem[]; by: By }> {
  const model = textModelOf(ctx);
  if (model) {
    try {
      const text = await model.complete({
        organizationId: l.organizationId,
        system: SERVICES_SYSTEM,
        prompt: facts(l, p),
        maxOutputTokens: 1200,
      });
      return { services: checkServices(answer.parse(jsonArray(text))), by: "model" };
    } catch {
      // Same as the description: fall back to what the business entered.
    }
  }
  // What's on the profile keeps its own words; each service the business entered that isn't there yet gets a blurb.
  const have = new Map(p.services.map((s) => [s.label.toLowerCase(), s]));
  const entered = l.services
    .filter((s) => s.length >= 2 && s.length <= limits.serviceName)
    .map((s) => have.get(s.toLowerCase()) ?? { label: s, description: serviceBlurb(l, p.phone, s) });
  const extra = p.services.filter((s) => !l.services.some((x) => x.toLowerCase() === s.label.toLowerCase()));
  return { services: checkServices([...extra, ...entered].slice(0, limits.services)), by: "template" };
}
