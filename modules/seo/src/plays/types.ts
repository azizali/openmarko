// What a play is: what the docs and the app say about it (`meta`), which To-dos are its own (`owns`), and how it
// decides what to suggest for a Location (`detect`). Applying a To-do is its kind's (todos/kinds.ts, the automation
// executor), since several plays make the same kind: a profile change is categories, services or the description.

import type { AppContext } from "@app/kernel";
import type { Profile } from "@app/integrations";
import type { LocationRow } from "../locations/service";
import type { Helps, Payload, TodoKind } from "../todos/kinds";

/** `built` works end to end; `partial` works but leaves out part of the play. */
export type PlayStatus = "built" | "partial";

/** A play as the docs and the app describe it. */
export type PlayMeta = {
  id: string;
  title: string;
  /** One sentence for a customer: what it does and why it helps. */
  summary: string;
  /** What it moves: Google Maps, Google search, or AI answers. */
  helps: "maps" | "keywords" | "ai";
  /** The To-do kind it makes. */
  kind: TodoKind;
  status: PlayStatus;
  /** What is left, for `partial`. */
  remaining: string | null;
  /** What it has to have before it can look: the linked profile, a map check, a site audit, or the owner's answer. */
  needs: "profile" | "map_scan" | "site_audit" | "backlinks" | "emergency" | null;
  /** Who makes the change: the app, on Google, when you press the button; or you, on your website (the app can't edit it). */
  applies: "google" | "app" | "website" | "none";
  /** What the play reads to decide, in the customer's words: the signal it watches. */
  watches: string | null;
  /** The Auto-apply action that lets it act on its own, when it can (see the web app's autoApply.tsx). */
  auto: "seo.track" | "seo.publish" | "seo.reply" | null;
  /** What the page says when the play looked and found nothing to do. */
  idle: string;
  /** What it adds is ticked by the owner before it goes out (ADR 0044): never one click, never on its own. */
  picks?: true;
};

/** A To-do a play wants written. run.ts stores it, unless its fingerprint was seen before. */
export type Draft<K extends TodoKind = TodoKind> = {
  kind: K;
  title: string;
  why: string;
  evidence: string[];
  payload: Payload<K>;
  fingerprint: string;
  score: number;
  /** The check it moves most, when the kind doesn't say (a site fix). */
  helps?: Helps;
  /** The check it came from (a site fix: the audit). */
  checkId?: string;
};

/** A business ahead of you on the map. */
export type Rival = {
  placeId: string;
  name: string;
  domain: string | null;
  categories: string[];
  primaryCategory: string | null;
  /** What its customers mention in reviews: read for the top three only (catalog/place-details.ts). */
  topics: string[];
  /** How many grid spots it holds in the top 3. */
  spots: number;
};

/** What every play reads, gathered once per run (context.ts). */
export type Context = {
  l: LocationRow;
  yourDomain: string | null;
  yourCategories: string[];
  /** The linked profile as Google has it now; null when not linked or Google can't be read. */
  profile: Profile | null;
  /** The businesses ahead of you on the map, most top-3 spots first. */
  rivals: Rival[];
  trackedTerms: Set<string>;
  trackedQuestions: Set<string>;
  /** The automation Run the provider calls are counted against, when there is one. */
  runId: string | null;
};

export type Play = {
  meta: PlayMeta;
  /** Whether a To-do of this kind and payload is this play's: what the To-do list groups by. */
  owns: (kind: string, payload: unknown) => boolean;
  /** What to suggest now, from data the checks already gathered. */
  detect: (ctx: AppContext, c: Context) => Draft[] | Promise<Draft[]>;
};

/** A payload's `field` and `for`, for `owns`. */
export const fieldOf = (payload: unknown) => (payload as { field?: string } | null)?.field;
export const forEmergency = (payload: unknown) => (payload as { for?: string } | null)?.for === "emergency";
