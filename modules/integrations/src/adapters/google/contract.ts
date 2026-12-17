// What `profile.manage` (Google Business Profile) takes and returns. Provider-neutral in shape; Google is the only
// provider today. A location is named the way the v4 API names it: `accounts/<id>/locations/<id>`.

export type ProfileLocation = {
  name: string;
  title: string;
  address: string | null;
  placeId: string | null;
};

/** One service the business lists on its profile, with what it says about it (Google allows 300 characters). */
export type ServiceItem = { label: string; description: string };

export const weekdays = ["MONDAY", "TUESDAY", "WEDNESDAY", "THURSDAY", "FRIDAY", "SATURDAY", "SUNDAY"] as const;
export type Day = (typeof weekdays)[number];

/** One stretch the business is open. Times are "HH:MM" on a 24-hour clock; a close of "24:00" is midnight at day's end. */
export type OpenPeriod = {
  day: Day;
  open: string;
  close: string;
  closeDay: Day;
};

/** A date the usual hours don't apply to: closed, or open for a different stretch. `date` is YYYY-MM-DD. */
export type SpecialDay = {
  date: string;
  closed: boolean;
  open: string | null;
  close: string | null;
};

export type Profile = {
  title: string;
  primaryCategory: string | null;
  additionalCategories: string[];
  description: string | null;
  /** The services the business wrote itself. Google also has a fixed list of service types, which a change leaves alone. */
  services: ServiceItem[];
  website: string | null;
  phone: string | null;
  /** The usual weekly hours: empty when none are set. A day may have several periods, or none (closed). */
  hours: OpenPeriod[];
  /** Holiday and other one-day hours, from today on. */
  specialHours: SpecialDay[];
  /** Google is holding a recent change for review: it can take a while to show, and a main category change can ask to verify again. */
  pendingEdits: boolean;
};

/**
 * A change to apply. Categories are display names ("Emergency dental service"). `services` replaces the written ones.
 * `hours` and `specialHours` replace what the profile has, which is why they're whole lists.
 */
export type ProfileChange = {
  /** The main category, by display name. Changing it can move where the business ranks, and Google may review it. */
  primaryCategory?: string;
  additionalCategories?: string[];
  website?: string;
  /** The main phone number; other numbers the profile has are kept. */
  phone?: string;
  description?: string;
  services?: ServiceItem[];
  hours?: OpenPeriod[];
  specialHours?: SpecialDay[];
};

export type DailyMetrics = {
  /** YYYY-MM-DD */
  day: string;
  calls: number;
  websiteClicks: number;
  directionRequests: number;
  /** Chats started from the profile. */
  messages: number;
  /** Bookings made through Reserve with Google. */
  bookings: number;
  /** Views on Google Maps, on phones and computers together. */
  impressionsMaps: number;
  /** Views on Google search, on phones and computers together. */
  impressionsSearch: number;
  /** The part of each seen on a phone; the rest was on a computer. */
  impressionsMapsMobile: number;
  impressionsSearchMobile: number;
};

/** A customer's review on the profile, with the business's reply when it has one. `name` is Google's address for it. */
export type Review = {
  /** `accounts/<id>/locations/<id>/reviews/<id>` */
  name: string;
  reviewer: string;
  /** Google hides who wrote it: the name is then "A Google user". */
  anonymous: boolean;
  stars: 1 | 2 | 3 | 4 | 5;
  /** Absent when the customer only left stars. */
  comment: string | null;
  createdAt: string;
  /** When the review last changed (the customer edited it), which is how Google orders them. */
  updatedAt: string;
  reply: { comment: string; updatedAt: string } | null;
};

/** One page of reviews, most recently changed first, and the profile's own totals. `next` is what to ask for the page after. */
export type ReviewsPage = {
  reviews: Review[];
  average: number | null;
  total: number;
  next: string | null;
};

export type ProfileInput =
  | { op: "locations" }
  | { op: "read"; location: string }
  | { op: "update"; location: string; change: ProfileChange }
  | { op: "post"; location: string; text: string }
  | { op: "deletePost"; post: string }
  | { op: "reviews"; location: string; pageToken?: string }
  | { op: "reply"; review: string; comment: string }
  | { op: "deleteReply"; review: string }
  | { op: "performance"; location: string; from: string; to: string }
  | { op: "searchTerms"; location: string; month: string }
  /**
   * Where Google sends word of new and changed reviews for every location of the location's account: a Cloud Pub/Sub
   * topic (`projects/<id>/topics/<id>`), or null to stop. One setting per Google account.
   */
  | { op: "notifications"; location: string; topic: string | null };

export type ProfileOutput =
  | { locations: ProfileLocation[] }
  | { profile: Profile }
  | { ok: true }
  | { post: string }
  | ReviewsPage
  | { days: DailyMetrics[] }
  | { terms: { term: string; impressions: number }[] };
