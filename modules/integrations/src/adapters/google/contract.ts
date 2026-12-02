// What `profile.manage` (Google Business Profile) takes and returns. Provider-neutral in shape; Google is the only
// provider today. A location is named the way the v4 API names it: `accounts/<id>/locations/<id>`.

export type ProfileLocation = { name: string; title: string; address: string | null; placeId: string | null };

/** One service the business lists on its profile, with what it says about it (Google allows 300 characters). */
export type ServiceItem = { label: string; description: string };

export type Profile = {
  title: string;
  primaryCategory: string | null;
  additionalCategories: string[];
  description: string | null;
  /** The services the business wrote itself. Google also has a fixed list of service types, which a change leaves alone. */
  services: ServiceItem[];
  website: string | null;
  phone: string | null;
  /** Opening hours are set. */
  hasHours: boolean;
};

/** A change to apply. Categories are display names ("Emergency dental service"). `services` replaces the written ones. */
export type ProfileChange = { additionalCategories?: string[]; description?: string; services?: ServiceItem[] };

export type DailyMetrics = {
  /** YYYY-MM-DD */
  day: string;
  calls: number;
  websiteClicks: number;
  directionRequests: number;
  impressionsMaps: number;
  impressionsSearch: number;
};

export type ProfileInput =
  | { op: "locations" }
  | { op: "read"; location: string }
  | { op: "update"; location: string; change: ProfileChange }
  | { op: "post"; location: string; text: string }
  | { op: "deletePost"; post: string }
  | { op: "performance"; location: string; from: string; to: string }
  | { op: "searchTerms"; location: string; month: string };

export type ProfileOutput =
  | { locations: ProfileLocation[] }
  | { profile: Profile }
  | { ok: true }
  | { post: string }
  | { days: DailyMetrics[] }
  | { terms: { term: string; impressions: number }[] };
