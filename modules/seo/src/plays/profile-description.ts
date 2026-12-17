// Say what you offer in the profile description.

import { unlessEmergency } from "../lib/emergency";
import { DESCRIPTION_MIN } from "../profile/completeness";
import { descriptionDraft, list } from "../profile/drafts";
import { fieldOf, type Context, type Draft, type Play } from "./types";

function descriptionRule(c: Context): Draft<"profile_change">[] {
  if (!c.profile) return [];
  const before = c.profile.description ?? "";
  const lower = before.toLowerCase();
  const missing = unlessEmergency(c.l, c.l.services, (s) => s)
    .filter((s) => !lower.includes(s.toLowerCase()))
    .slice(0, 4);
  if (before.length >= DESCRIPTION_MIN && !missing.length) return [];
  const after = descriptionDraft(c.l, c.profile);
  if (after.length < 20 || after === before) return [];
  return [
    {
      kind: "profile_change",
      title: before ? "Say what you offer in your description" : "Add a description to your Google Business Profile",
      why: before
        ? "Your description doesn't name the services people search for."
        : "Your profile has no description, so Google has less to match searches with.",
      evidence: missing.length
        ? [`It doesn't mention ${list(missing.map((m) => `“${m}”`))}.`]
        : [`It's ${before.length} characters; Google allows 750.`],
      payload: { field: "description", before, after },
      fingerprint: `profile_change:description:${after.length}:${after.slice(0, 40).toLowerCase()}`,
      score: 55,
    },
  ];
}

export const play: Play = {
  meta: {
    id: "profile-description",
    title: "Say what you offer in the profile description",
    summary: "Write a description that names your services and where you work, up to Google's 750 characters.",
    helps: "maps",
    kind: "profile_change",
    status: "built",
    remaining: null,
    needs: "profile",
    applies: "google",
    watches: "Your profile description",
    auto: "seo.publish",
    idle: "Your description is long enough and names your services.",
  },
  owns: (kind, payload) => kind === "profile_change" && fieldOf(payload) === "description",
  detect: (_ctx, c) => descriptionRule(c),
};
