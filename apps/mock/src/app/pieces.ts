// Sample data for Content: everything written for the business, and the key pages it links to. All made up.

export type PieceType = "service" | "area" | "blog" | "social";
export const pieceTypes: { id: PieceType; label: string; one: string }[] = [
  { id: "service", label: "Service pages", one: "Service page" },
  { id: "area", label: "Area pages", one: "Area page" },
  { id: "blog", label: "Blog posts", one: "Blog post" },
  { id: "social", label: "Social posts", one: "Social post" },
];

/** Where a piece is: it waits for a yes, is being written, is planned, or is out. */
export type PieceState = "waiting" | "writing" | "planned" | "published";

export type Piece = {
  id: string;
  type: PieceType;
  title: string;
  state: PieceState;
  /** When it went out, or when it is planned for. */
  when: string;
  /** The key page it links to, by path. */
  key?: string;
  /** The approval that holds it, while it waits. */
  approval?: string;
  /** Visits in the last 30 days (views, for a social post). */
  seen?: number;
  /** Where a social post goes. */
  on?: string;
};

export type KeyPage = {
  path: string;
  name: string;
  /** The tracked keywords it should rank for. None: it is where customers act, not where they land from a search. */
  keywords: string[];
  /** Position on Google for its first keyword: a month ago and now. */
  was?: number;
  now?: number;
  /** Pages that should link to it and don't yet. */
  toAdd: string[];
};

export const keyPages: KeyPage[] = [
  {
    path: "/furnace-repair",
    name: "Furnace repair",
    keywords: [
      "furnace repair",
      "furnace repair tacoma",
      "emergency furnace repair",
    ],
    was: 8,
    now: 4,
    toAdd: ["About us", "Repair or replace a 15-year-old furnace?"],
  },
  {
    path: "/heat-pump-installation",
    name: "Heat pump installation",
    keywords: ["heat pump installation", "heat pump installers near me"],
    was: 9,
    now: 6,
    toAdd: ["Heat pump rebates in Pierce County"],
  },
  {
    path: "/duct-cleaning",
    name: "Duct cleaning",
    keywords: ["duct cleaning tacoma"],
    was: 14,
    now: 9,
    toAdd: [],
  },
  {
    path: "/contact",
    name: "Book a visit",
    keywords: [],
    toAdd: [],
  },
];

/** A page Google already shows for a keyword no key page is for. */
export const keySuggestions: KeyPage[] = [
  {
    path: "/furnace-installation",
    name: "Furnace installation",
    keywords: ["furnace installation tacoma"],
    was: 13,
    now: 11,
    toAdd: ["How much does a new furnace cost in Tacoma?"],
  },
];

const p = (
  id: string,
  type: PieceType,
  title: string,
  state: PieceState,
  when: string,
  more: Partial<Piece> = {},
): Piece => ({ id, type, title, state, when, ...more });

export const pieces: Piece[] = [
  p(
    "heat-pump-repair",
    "service",
    "Heat pump repair in Tacoma",
    "waiting",
    "Today",
    {
      key: "/heat-pump-installation",
      approval: "heat-pump-repair",
    },
  ),
  p(
    "furnace-cost",
    "blog",
    "How much does a new furnace cost in Tacoma?",
    "waiting",
    "Yesterday",
    {
      key: "/furnace-installation",
      approval: "furnace-cost",
    },
  ),
  p("lakewood", "area", "Furnace repair in Lakewood", "waiting", "2 days ago", {
    key: "/furnace-repair",
    approval: "lakewood",
  }),
  p(
    "up",
    "area",
    "Furnace repair in University Place",
    "writing",
    "Ready tomorrow",
    {
      key: "/furnace-repair",
    },
  ),
  p(
    "worth-it",
    "blog",
    "Is a heat pump worth it in Western Washington?",
    "writing",
    "Ready tomorrow",
    {
      key: "/heat-pump-installation",
    },
  ),
  p(
    "offer",
    "social",
    "$89 diagnosis, taken off any repair",
    "planned",
    "Tuesday",
    {
      key: "/contact",
      on: "Google profile",
    },
  ),
  p("ac", "service", "AC repair", "planned", "Monday", { key: "/contact" }),
  p("puyallup", "area", "Furnace repair in Puyallup", "planned", "Next week", {
    key: "/furnace-repair",
  }),
  p(
    "same-day",
    "social",
    "Same-day furnace repair this week",
    "published",
    "Dec 1",
    {
      key: "/furnace-repair",
      on: "Google profile",
      seen: 410,
    },
  ),
  p("duct", "service", "Duct cleaning", "published", "Nov 23", { seen: 187 }),
  p(
    "cold-air",
    "blog",
    "Why is my furnace blowing cold air?",
    "published",
    "Nov 18",
    {
      key: "/furnace-repair",
      seen: 212,
    },
  ),
  p(
    "north-end",
    "social",
    "A heat pump install finished in North End",
    "published",
    "Nov 17",
    {
      key: "/heat-pump-installation",
      on: "Google profile",
      seen: 286,
    },
  ),
  p(
    "rebates",
    "blog",
    "Heat pump rebates in Pierce County",
    "published",
    "Nov 4",
    {
      seen: 340,
    },
  ),
  p("heat-pump", "service", "Heat pump installation", "published", "Oct 26", {
    seen: 264,
  }),
  p(
    "ducts-often",
    "blog",
    "How often should ducts be cleaned?",
    "published",
    "Oct 20",
    {
      key: "/duct-cleaning",
      seen: 96,
    },
  ),
  p(
    "replace",
    "blog",
    "Repair or replace a 15-year-old furnace?",
    "published",
    "Oct 6",
    {
      seen: 158,
    },
  ),
  p("furnace", "service", "Furnace repair", "published", "Sep 28", {
    seen: 512,
  }),
  p(
    "furnace-install",
    "service",
    "Furnace installation",
    "published",
    "Before setup",
    {
      seen: 141,
    },
  ),
];

export const keyName = (path?: string) =>
  [...keyPages, ...keySuggestions].find((k) => k.path === path)?.name;

/** The mock's "today". */
export const TODAY = "2026-12-04";

/** The day each piece went out, or is due, for the calendar (year-month-day). */
export const dates: Record<string, string> = {
  "heat-pump-repair": "2026-12-04",
  "furnace-cost": "2026-12-03",
  lakewood: "2026-12-02",
  up: "2026-12-05",
  "worth-it": "2026-12-05",
  offer: "2026-12-08",
  ac: "2026-12-07",
  puyallup: "2026-12-10",
  "same-day": "2026-12-01",
  duct: "2026-11-23",
  "cold-air": "2026-11-18",
  "north-end": "2026-11-17",
  rebates: "2026-11-04",
  "heat-pump": "2026-10-26",
  "ducts-often": "2026-10-20",
  replace: "2026-10-06",
  furnace: "2026-09-28",
  "furnace-install": "2026-09-01",
};

/** Where an owner's own post can go. */
export const platforms = ["Google profile", "Facebook", "Instagram"] as const;
