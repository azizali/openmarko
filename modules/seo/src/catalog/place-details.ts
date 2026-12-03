// A competitor's full Google profile, as the to-do rules need it: every category it lists (a map result shows one or
// two) and what customers mention in its reviews. Read through `places.details` (one paid request), kept on the place
// for a month, and shared by every Organization that sees the place. A failed read keeps what was there.

import { eq, inArray } from "drizzle-orm";
import type { AppContext } from "@app/kernel";
import { invoke, type BusinessDetails } from "@app/integrations";
import type { LocationRow } from "../locations/service";
import { places } from "../schema";

const MONTH_MS = 30 * 86_400_000;

export type PlaceFacts = { id: string; categories: string[]; primaryCategory: string | null; topics: string[]; detailsAt: Date | null };

/**
 * The places' full profiles, read again for any never read or a month old. At most `max` are read per call, so a
 * cycle's cost stays known. Returns what is kept after, by place id.
 */
export async function placeFacts(ctx: AppContext, l: LocationRow, placeIds: string[], max = 3): Promise<Map<string, PlaceFacts>> {
  if (!placeIds.length) return new Map();
  const rows = await ctx.db.select().from(places).where(inArray(places.id, placeIds));
  const stale = rows.filter((p) => !p.detailsAt || Date.now() - p.detailsAt.getTime() > MONTH_MS).slice(0, max);
  for (const p of stale) {
    const found = await invoke<{ details: BusinessDetails | null }>(ctx, l.organizationId, "places.details", {
      placeId: p.googlePlaceId,
      name: p.name,
      address: p.address,
      lat: p.lat,
      lng: p.lng,
      countryCode: l.countryCode,
      languageCode: l.languageCode,
    })
      .then((r) => r.output.details)
      .catch(() => null);
    // Nothing read (no provider, or it failed): try again next cycle, and keep what the map showed.
    if (!found) continue;
    const set = {
      topics: found.topics.map((t) => t.term).slice(0, 30),
      detailsAt: new Date(),
      ...(found.categories.length && { categories: found.categories, primaryCategory: found.primaryCategory ?? p.primaryCategory }),
    };
    await ctx.db.update(places).set(set).where(eq(places.id, p.id));
    Object.assign(p, set);
  }
  return new Map(
    rows.map((p) => [
      p.id,
      { id: p.id, categories: p.categories, primaryCategory: p.primaryCategory, topics: p.topics, detailsAt: p.detailsAt },
    ]),
  );
}
