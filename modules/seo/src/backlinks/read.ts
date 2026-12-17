// Whether a Location's backlinks have been read. Apart from service.ts, which reads the To-do list and so can't be
// imported by it.

import { and, eq } from "drizzle-orm";
import type { Db } from "@app/kernel";
import { backlinkReads } from "../schema";

export async function hasBacklinksRead(db: Db, locationId: string): Promise<boolean> {
  const [read] = await db
    .select({ checkId: backlinkReads.checkId })
    .from(backlinkReads)
    .where(and(eq(backlinkReads.locationId, locationId), eq(backlinkReads.you, true), eq(backlinkReads.full, true)))
    .limit(1);
  return !!read;
}
