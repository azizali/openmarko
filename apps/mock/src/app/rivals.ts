// Sample data for Competitors and Reviews. Everything here is made up.

export type Rival = {
  id: string;
  name: string;
  you?: true;
  rating: number;
  reviews: number;
  /** New reviews in the last 30 days. */
  fresh: number;
  categories: number;
  pages: number;
  /** Share of the area where it shows in the top 3 on the map, across your keywords. */
  share: number;
};

export const rivals: Rival[] = [
  {
    id: "you",
    name: "Harbor Heating & Air",
    you: true,
    rating: 4.8,
    reviews: 212,
    fresh: 6,
    categories: 2,
    pages: 4,
    share: 40,
  },
  {
    id: "sound",
    name: "Sound Comfort HVAC",
    rating: 4.9,
    reviews: 812,
    fresh: 27,
    categories: 6,
    pages: 14,
    share: 71,
  },
  {
    id: "rainier",
    name: "Rainier Heating & Cooling",
    rating: 4.7,
    reviews: 541,
    fresh: 19,
    categories: 5,
    pages: 11,
    share: 58,
  },
  {
    id: "commencement",
    name: "Commencement Air",
    rating: 4.8,
    reviews: 366,
    fresh: 12,
    categories: 4,
    pages: 9,
    share: 44,
  },
  {
    id: "southsound",
    name: "South Sound Furnace Co.",
    rating: 4.6,
    reviews: 198,
    fresh: 5,
    categories: 3,
    pages: 5,
    share: 22,
  },
];

/** A business that shows above this one often enough to be worth watching. */
export const rivalSuggestion = {
  name: "Puget Heating Pros",
  why: "Shows above you for 5 of your keywords",
};

/** What competitors have and this business doesn't, with the work that answers it. */
export type Gap = {
  id: string;
  what: string;
  who: string;
  /** The approval that closes it, when one is written. */
  approval?: string;
  /** Otherwise where the answer is. */
  to?: string;
  say?: string;
};

export const gaps: Gap[] = [
  {
    id: "g1",
    what: "A page for heat pump repair",
    who: "Sound Comfort, Rainier",
    approval: "heat-pump-repair",
  },
  {
    id: "g2",
    what: "The categories Furnace repair service and Heat pump supplier",
    who: "All 3 ahead of you",
    approval: "categories",
  },
  {
    id: "g3",
    what: "A page for Lakewood",
    who: "Rainier, Commencement Air",
    approval: "lakewood",
  },
  {
    id: "g4",
    what: "Four times as many new reviews",
    who: "Sound Comfort, Rainier",
    to: "/playbooks/ask-reviews",
    say: "Asking customers is off. Turn it on",
  },
  {
    id: "g5",
    what: "New photos every month",
    who: "Sound Comfort",
    to: "/playbooks/photos",
    say: "Yours to do: add 5 photos",
  },
];

export const rivalNews = [
  {
    when: "Today",
    who: "Sound Comfort HVAC",
    what: "added a page: Heat pump repair in Tacoma",
    answer: "Your page was written the same morning",
  },
  {
    when: "2 days ago",
    who: "Rainier Heating & Cooling",
    what: "got 9 new reviews in a week",
    answer: "",
  },
  {
    when: "4 days ago",
    who: "Commencement Air",
    what: "added the category Heat pump supplier",
    answer: "The same category is ready for your yes",
  },
  {
    when: "Last week",
    who: "Sound Comfort HVAC",
    what: "posted 3 updates on its Google profile",
    answer: "Yours go out every Tuesday",
  },
  {
    when: "2 weeks ago",
    who: "South Sound Furnace Co.",
    what: "now opens on Saturdays",
    answer: "",
  },
];

// ---------- Reviews ----------

export type Review = {
  id: string;
  name: string;
  stars: number;
  when: string;
  text: string;
  /** The reply on Google, if there is one. */
  reply?: string;
  /** Who sent it. */
  by?: "auto" | "you";
  replied?: string;
  /** A reply is written and waits for a yes: the approval that holds it. */
  approval?: string;
  /** A reply written on request, not posted yet. */
  draft?: string;
};

export const reviewTotals = {
  rating: 4.8,
  count: 212,
  fresh: 6,
  // 5 stars first.
  spread: [178, 22, 6, 4, 2],
};

export const reviews: Review[] = [
  {
    id: "v1",
    name: "Marcus T.",
    stars: 2,
    when: "5 hours ago",
    text: "Tech was friendly but showed up two hours late and I'd taken the morning off work. Furnace works now.",
    approval: "reply-2-star",
  },
  {
    id: "v2",
    name: "Priya S.",
    stars: 5,
    when: "Yesterday",
    text: "Fast and honest. They told me the furnace only needed a new igniter when another company quoted a full replacement.",
    reply:
      "Thank you, Priya. An igniter was all it needed, and we're glad it's running. Call us any time.",
    by: "auto",
    replied: "Sent for you 40 minutes later",
  },
  {
    id: "v3",
    name: "Tom W.",
    stars: 5,
    when: "2 days ago",
    text: "Heat pump installed in one day, and they handled the Tacoma Power rebate forms for us.",
    reply:
      "Thanks, Tom. Enjoy the new heat pump, and the rebate should arrive within six weeks.",
    by: "auto",
    replied: "Sent for you 25 minutes later",
  },
  {
    id: "v4",
    name: "Elena R.",
    stars: 4,
    when: "4 days ago",
    text: "Good work on the duct cleaning. Scheduling took a couple of calls.",
    reply:
      "Thank you, Elena. Sorry the scheduling took two calls. We've added online booking so next time is easier.",
    by: "auto",
    replied: "Sent for you 1 hour later",
  },
  {
    id: "v5",
    name: "Jordan K.",
    stars: 5,
    when: "Last week",
    text: "Dana came out herself on a Sunday when our heat went out. Can't recommend them enough.",
    reply: "Happy to help, Jordan. Stay warm! — Dana",
    by: "you",
    replied: "You replied",
  },
  {
    id: "v6",
    name: "Sam D.",
    stars: 3,
    when: "2 weeks ago",
    text: "Repair was fine but it cost more than I expected for an hour of work.",
    reply:
      "Sam, thank you for saying so. The part was $140 of that bill and I should have explained it before we started. Call me if you'd like to go over it. — Dana, owner",
    by: "you",
    replied: "Written for you, sent after your yes",
  },
  {
    id: "v7",
    name: "Alicia M.",
    stars: 5,
    when: "3 weeks ago",
    text: "",
    reply: "Thank you for the five stars, Alicia.",
    by: "auto",
    replied: "Sent for you 30 minutes later",
  },
  {
    id: "v8",
    name: "Carol P.",
    stars: 5,
    when: "3 months ago",
    text: "Have used Harbor for years. Always on time, always fair.",
    draft:
      "Carol, thank you for sticking with us all these years. It means a lot. See you at the next tune-up.",
  },
  {
    id: "v9",
    name: "Ben H.",
    stars: 1,
    when: "4 months ago",
    text: "Nobody called back after I left two messages.",
  },
];

// ---------- One competitor, closer up ----------

/** Whether this business has the same thing: it does, one is written and waits, or it doesn't. */
export type Have = "have" | "written" | "none";

export type RivalDetail = {
  site: string;
  address: string;
  hours: string;
  photos: number;
  /** Posts on its Google profile in the last 30 days. */
  posts: number;
  /** Share of its reviews that got a reply. */
  replies: number;
  /** New reviews a month, oldest first, six months. */
  trend: number[];
  categories: { name: string; you: Have }[];
  pages: { name: string; you: Have; approval?: string }[];
};

export const yours = {
  hours: "Mon to Fri, 7 to 6",
  photos: 38,
  posts: 4,
  replies: 100,
  trend: [3, 4, 3, 5, 5, 6],
};

const cat = (name: string, you: Have = "none") => ({ name, you });
const pg = (name: string, you: Have = "none", approval?: string) => ({
  name,
  you,
  approval,
});
const hvac = cat("HVAC contractor", "have");
const heating = cat("Heating contractor", "have");
const furnaceCat = cat("Furnace repair service", "written");
const heatPumpCat = cat("Heat pump supplier", "written");
const furnacePg = pg("Furnace repair", "have");
const heatPumpRepairPg = pg("Heat pump repair", "written", "heat-pump-repair");
const lakewoodPg = pg("Furnace repair in Lakewood", "written", "lakewood");

export const rivalDetails: Record<string, RivalDetail> = {
  sound: {
    site: "soundcomforthvac.com",
    address: "4810 S Tacoma Way, Tacoma",
    hours: "Every day, 7 to 8",
    photos: 240,
    posts: 9,
    replies: 96,
    trend: [18, 21, 19, 24, 22, 27],
    categories: [
      hvac,
      heating,
      furnaceCat,
      heatPumpCat,
      cat("Air conditioning contractor"),
      cat("Air duct cleaning service"),
    ],
    pages: [
      furnacePg,
      heatPumpRepairPg,
      pg("Heat pump installation", "have"),
      pg("Duct cleaning", "have"),
      pg("AC repair"),
      pg("Emergency furnace repair"),
      pg("Furnace repair in Puyallup"),
    ],
  },
  rainier: {
    site: "rainierheating.com",
    address: "9102 Bridgeport Way SW, Lakewood",
    hours: "Mon to Sat, 7 to 7",
    photos: 160,
    posts: 5,
    replies: 88,
    trend: [11, 12, 14, 13, 16, 19],
    categories: [
      hvac,
      heating,
      furnaceCat,
      cat("Air conditioning contractor"),
      cat("Air conditioning repair service"),
    ],
    pages: [
      furnacePg,
      heatPumpRepairPg,
      lakewoodPg,
      pg("Furnace installation", "have"),
      pg("AC repair"),
      pg("Furnace repair in University Place"),
    ],
  },
  commencement: {
    site: "commencementair.com",
    address: "1530 Center St, Tacoma",
    hours: "Mon to Fri, 8 to 6",
    photos: 95,
    posts: 3,
    replies: 74,
    trend: [8, 9, 9, 10, 11, 12],
    categories: [
      hvac,
      furnaceCat,
      heatPumpCat,
      cat("Air conditioning contractor"),
    ],
    pages: [
      furnacePg,
      lakewoodPg,
      pg("Heat pump installation", "have"),
      pg("AC installation"),
      pg("Mini split installation"),
    ],
  },
  southsound: {
    site: "southsoundfurnace.com",
    address: "702 Meridian E, Puyallup",
    hours: "Mon to Sat, 8 to 5",
    photos: 41,
    posts: 0,
    replies: 35,
    trend: [4, 3, 5, 4, 6, 5],
    categories: [hvac, heating, cat("Furnace parts supplier")],
    pages: [
      furnacePg,
      pg("Furnace installation", "have"),
      pg("Furnace repair in Puyallup"),
      pg("Furnace tune-up"),
    ],
  },
};

export const rivalByName = (name: string) =>
  rivals.find((r) => !r.you && r.name === name);
