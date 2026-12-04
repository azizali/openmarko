// List every service, with a description: the ones the owner entered, and what the #1 competitor is known for (ADR 0044).

import { and, eq } from "drizzle-orm";
import type { AppContext } from "@app/kernel";
import { unlessEmergency } from "../lib/emergency";
import { list, serviceBlurb } from "../profile/drafts";
import { serviceTopics, servicesFromRival } from "../profile/suggest";
import { meaningless } from "../onboarding/ideas";
import { praise } from "../onboarding/service";
import { todos } from "../schema";
import { fieldOf, forEmergency, type Context, type Draft, type Play } from "./types";

function servicesRule(c: Context): Draft<"profile_change">[] {
  if (!c.profile) return [];
  const listed = new Set(c.profile.services.map((s) => s.label.toLowerCase()));
  const missing = unlessEmergency(c.l, c.l.services, (s) => s)
    .filter((s) => s.length >= 2 && s.length <= 140 && !listed.has(s.toLowerCase()))
    .slice(0, 10);
  if (!missing.length) return [];
  const { phone } = c.profile;
  const after = [...c.profile.services, ...missing.map((label) => ({ label, description: serviceBlurb(c.l, phone, label) }))];
  return [
    {
      kind: "profile_change",
      title: missing.length === 1 ? `Add “${missing[0]}” to your profile's services` : `Add ${missing.length} services to your profile`,
      why: "Services on your profile, each with a description, are what Google matches searches for that service to.",
      evidence: [
        c.profile.services.length
          ? `Your profile lists ${c.profile.services.length} ${c.profile.services.length === 1 ? "service" : "services"} and not ${list(missing.map((m) => `“${m}”`))}.`
          : `Your profile lists no services. You offer ${list(missing.map((m) => `“${m}”`))}.`,
      ],
      payload: { field: "services", before: c.profile.services, after },
      fingerprint: `profile_change:services:${missing
        .map((m) => m.toLowerCase())
        .sort()
        .join("|")}`,
      score: 65,
    },
  ];
}

/**
 * The "copy the #1 competitor's services" play. Google shows no business's service list to anyone but its owner, so
 * this reads what the competitor first on your map is known for: the topics its customers mention in reviews. The
 * ones your profile doesn't list become services, named and described (service and city) by a model when one is set up.
 * The owner ticks the ones they offer: the to-do carries `from`, so it's never applied whole. A new to-do comes only
 * when the competitor or its topics change, so the model isn't asked every cycle.
 */
export async function rivalServiceDrafts(ctx: AppContext, c: Context): Promise<Draft<"profile_change">[]> {
  const rival = c.rivals[0];
  if (!c.profile || !rival?.topics.length) return [];
  const listed = [...c.profile.services.map((s) => s.label), ...c.l.services].map((s) => s.toLowerCase());
  const known = (t: string) => listed.some((x) => x === t.toLowerCase() || x.includes(t.toLowerCase()) || t.toLowerCase().includes(x));
  const topics = unlessEmergency(
    c.l,
    serviceTopics(rival.topics, (t) => praise.test(t), meaningless),
    (t) => t,
  ).filter((t) => !known(t));
  if (!topics.length) return [];
  const fingerprint = `profile_change:services:from:${rival.placeId}:${topics
    .map((t) => t.toLowerCase())
    .sort()
    .join("|")}`;
  const [seen] = await ctx.db
    .select({ id: todos.id })
    .from(todos)
    .where(and(eq(todos.locationId, c.l.id), eq(todos.fingerprint, fingerprint)));
  if (seen) return [];
  const { services } = await servicesFromRival(ctx, c.l, c.profile, rival, topics);
  if (!services.length) return [];
  const where = c.l.city ? ` and ${c.l.city}` : "";
  return [
    {
      kind: "profile_change",
      title: `Add the services ${rival.name} is known for, that you offer`,
      why: `${rival.name} leads you on Google Maps. Its customers name these services in reviews, and your profile doesn't list them. Tick the ones you offer: each goes on your profile with a description that names the service${where}.`,
      evidence: [
        `${rival.name} is in the top 3 on more of your map than anyone else.`,
        `Its customers mention ${list(topics.slice(0, 6).map((t) => `“${t}”`))}.`,
      ],
      payload: {
        field: "services",
        before: c.profile.services,
        after: [...c.profile.services, ...services],
        from: { name: rival.name, placeId: rival.placeId },
      },
      fingerprint,
      score: 70,
    },
  ];
}

export const play: Play = {
  meta: {
    id: "service-list",
    title: "List every service, with a description",
    summary:
      "Add each service you offer to your profile's Services, with a short description that names the service and the city: the ones you entered, and the ones customers of the business first on your map mention, which you tick.",
    helps: "maps",
    kind: "profile_change",
    picks: true,
    status: "built",
    remaining: null,
    needs: "profile",
    applies: "google",
    watches: "Your services, and the leader's reviews",
    auto: "seo.publish",
    idle: "Every service you entered is already listed on your profile.",
  },
  owns: (kind, payload) => kind === "profile_change" && fieldOf(payload) === "services" && !forEmergency(payload),
  detect: async (ctx, c) => [...servicesRule(c), ...(await rivalServiceDrafts(ctx, c))],
};
