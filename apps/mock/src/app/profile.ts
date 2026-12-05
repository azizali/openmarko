import { useSyncExternalStore } from "react";
import { business, facts } from "./data";

// The Google Business Profile as the owner designs it. `live` is what Google has; `draft` is what the page shows and
// edits. Send copies the draft to live. Everything stays in memory: a reload starts over, and nothing is sent anywhere.
//
// Every field here is one Google's APIs let an app write: photos with a kind (cover, logo and the rest), the name,
// categories, phone, website, address, opening date, description, hours, days off, services, the towns served,
// attributes, the booking link and the social links. What they don't allow is listed on the page itself.

export const photoKinds = [
  { id: "work", label: "At work", onGoogle: 14 },
  { id: "team", label: "Team", onGoogle: 4 },
  { id: "outside", label: "Outside", onGoogle: 6 },
  { id: "inside", label: "Inside", onGoogle: 3 },
  { id: "other", label: "Other", onGoogle: 11 },
] as const;
export type PhotoKind = (typeof photoKinds)[number]["id"];

export const days = [
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
  "Sunday",
] as const;

export type DayHours = { open: boolean; from: string; to: string };

/** What Google calls attributes: facts a customer can filter by. */
export const details = [
  "Online estimates",
  "Onsite services",
  "Emergency service, day and night",
  "Wheelchair accessible entrance",
  "Takes credit cards",
  "Veteran-owned",
  "Women-owned",
  "Speaks Spanish",
];

export const socials = ["Facebook", "Instagram", "YouTube"] as const;

/** Categories Google offers for a business like this one. The real list is Google's and has about 4,000. */
export const categoryChoices = [
  "HVAC contractor",
  "Heating contractor",
  "Air conditioning contractor",
  "Air conditioning repair service",
  "Furnace repair service",
  "Heat pump supplier",
  "Air duct cleaning service",
];

export type Profile = {
  cover: string | null;
  logo: string | null;
  photos: { url: string; kind: PhotoKind }[];
  name: string;
  category: string;
  categories: string[];
  phone: string;
  website: string;
  address: string;
  /** YYYY-MM */
  opened: string;
  description: string;
  /** Monday first. */
  hours: DayHours[];
  /** Dates the business is closed, YYYY-MM-DD. */
  daysOff: string[];
  services: string[];
  areas: string[];
  details: string[];
  booking: string;
  social: Record<(typeof socials)[number], string>;
};

const weekday: DayHours = { open: true, from: "07:00", to: "18:00" };

const start: Profile = {
  cover: null,
  logo: null,
  photos: [],
  name: business.name,
  category: business.category,
  categories: ["Heating contractor", "Air conditioning contractor"],
  phone: business.phone,
  website: business.website,
  address: business.address,
  opened: "2009-04",
  description:
    "Family-owned heating and cooling company serving Tacoma since 2009. We repair and install furnaces, heat pumps and air conditioners, and we answer the phone day and night.",
  hours: [
    weekday,
    weekday,
    weekday,
    weekday,
    weekday,
    { open: true, from: "08:00", to: "14:00" },
    { open: false, from: "08:00", to: "14:00" },
  ],
  daysOff: ["2026-12-25", "2027-01-01"],
  services: facts.services,
  areas: facts.areas,
  details: ["Onsite services", "Takes credit cards"],
  booking: "",
  social: { Facebook: "facebook.com/harborheating", Instagram: "", YouTube: "" },
};

/** The parts of the profile, as the owner would name them, and the fields each one covers. */
const parts: { label: string; keys: (keyof Profile)[]; slow?: true }[] = [
  { label: "Cover photo", keys: ["cover"] },
  { label: "Logo", keys: ["logo"] },
  { label: "Photos", keys: ["photos"] },
  { label: "Name", keys: ["name"], slow: true },
  { label: "Categories", keys: ["category", "categories"], slow: true },
  { label: "Phone", keys: ["phone"] },
  { label: "Website", keys: ["website"] },
  { label: "Address", keys: ["address"], slow: true },
  { label: "Opening date", keys: ["opened"] },
  { label: "Description", keys: ["description"] },
  { label: "Hours", keys: ["hours"] },
  { label: "Days off", keys: ["daysOff"] },
  { label: "Services", keys: ["services"] },
  { label: "Towns you serve", keys: ["areas"] },
  { label: "Details", keys: ["details"] },
  { label: "Links", keys: ["booking", "social"] },
];

type Sent = { labels: string[]; slow: boolean };
type Snap = {
  live: Profile;
  draft: Profile;
  changed: string[];
  sent: Sent | null;
};

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
const diff = (live: Profile, draft: Profile) =>
  parts.filter((p) => p.keys.some((k) => !same(live[k], draft[k])));

let snap: Snap = { live: start, draft: start, changed: [], sent: null };
const listeners = new Set<() => void>();
const write = (next: Omit<Snap, "changed">) => {
  snap = { ...next, changed: diff(next.live, next.draft).map((p) => p.label) };
  listeners.forEach((l) => l());
};

export const edit = (patch: Partial<Profile>) =>
  write({ live: snap.live, draft: { ...snap.draft, ...patch }, sent: null });

export const discard = () =>
  write({ live: snap.live, draft: snap.live, sent: null });

export function send() {
  const changed = diff(snap.live, snap.draft);
  write({
    live: snap.draft,
    draft: snap.draft,
    sent: {
      labels: changed.map((p) => p.label),
      slow: changed.some((p) => p.slow),
    },
  });
}

export function useProfile() {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => snap,
  );
}

/** "07:00" as "7 AM", "17:30" as "5:30 PM". */
export function clock(t: string) {
  const [h, m] = t.split(":").map(Number);
  const hour = h % 12 || 12;
  return `${hour}${m ? `:${String(m).padStart(2, "0")}` : ""} ${h < 12 ? "AM" : "PM"}`;
}

/** "2026-12-25" as "Fri, Dec 25, 2026". */
export const dayName = (date: string) =>
  new Date(`${date}T12:00:00`).toLocaleDateString("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
    year: "numeric",
  });
