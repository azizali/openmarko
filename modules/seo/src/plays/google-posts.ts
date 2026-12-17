// Post on your profile, when nothing went out in 28 days.

import { and, eq, sql } from "drizzle-orm";
import type { AppContext } from "@app/kernel";
import { list } from "../profile/drafts";
import { todos } from "../schema";
import type { Context, Draft, Play } from "./types";

async function postRule(ctx: AppContext, c: Context): Promise<Draft<"post">[]> {
  if (!c.profile) return [];
  const [last] = await ctx.db
    .select({
      open: sql<number>`count(*) filter (where ${todos.status} = 'open')::int`,
      at: sql<Date | null>`max(${todos.decidedAt}) filter (where ${todos.status} = 'applied')`,
    })
    .from(todos)
    .where(and(eq(todos.locationId, c.l.id), eq(todos.kind, "post")));
  if (last?.open) return [];
  const lastAt = last?.at ? new Date(last.at) : null;
  if (lastAt && Date.now() - lastAt.getTime() < 28 * 86_400_000) return [];
  const service = c.l.services[0];
  const text = [
    service ? `Looking for ${service.toLowerCase()}${c.l.city ? ` in ${c.l.city}` : ""}?` : `Thank you for choosing ${c.l.name}.`,
    `${c.l.name} is here to help${c.l.services.length > 1 ? `, with ${list(c.l.services.slice(1, 4).map((s) => s.toLowerCase()))} too` : ""}.`,
    c.profile.phone ? `Call ${c.profile.phone} or book online.` : "Book online today.",
  ].join(" ");
  const week = Math.floor(Date.now() / (7 * 86_400_000));
  return [
    {
      kind: "post",
      title: service ? `Post about ${service.toLowerCase()}` : "Post an update on your Google Business Profile",
      why: "Recent posts show on your profile and tell Google the business is active.",
      evidence: [
        lastAt
          ? `Your last post from here was ${Math.round((Date.now() - lastAt.getTime()) / (7 * 86_400_000))} weeks ago.`
          : "You haven't posted from here yet.",
      ],
      payload: { text },
      fingerprint: `post:${week}`,
      score: 30,
    },
  ];
}

export const play: Play = {
  meta: {
    id: "google-posts",
    title: "Post on your profile",
    summary:
      "Publish a post about a service and an area. Recent posts tell Google the business is active and give AI answers something to cite.",
    helps: "maps",
    kind: "post",
    status: "partial",
    remaining: "Attach a photo from a real job, name one area, and draft case-study posts.",
    needs: "profile",
    applies: "google",
    watches: "Your last post",
    auto: "seo.publish",
    idle: "You posted in the last 28 days.",
  },
  owns: (kind) => kind === "post",
  detect: postRule,
};
