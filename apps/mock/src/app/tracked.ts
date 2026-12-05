// Sample data for Tracking: what is watched on Google Maps, Google search, AI answers and the website. All made up.

export type Kind = "maps" | "search" | "ai";

// ---------- Google Maps: one grid of 49 spots around the business per keyword ----------

export type Pack = {
  name: string;
  rating: number;
  reviews: number;
  you?: true;
};
export type MapsKeyword = {
  id: string;
  q: string;
  vol: number;
  /** How strong the business is for it: sets how far from the door it still shows in the top 3. */
  reach: number;
  /** Points of top-3 share gained in the last month. */
  gain: number;
  /** The three businesses Google shows on the map at the business's own door. */
  pack: Pack[];
};

const you = (): Pack => ({ name: "You", rating: 4.8, reviews: 212, you: true });
const sound: Pack = { name: "Sound Comfort HVAC", rating: 4.9, reviews: 812 };
const rainier: Pack = {
  name: "Rainier Heating & Cooling",
  rating: 4.7,
  reviews: 541,
};
const comm: Pack = { name: "Commencement Air", rating: 4.8, reviews: 366 };
const south: Pack = {
  name: "South Sound Furnace Co.",
  rating: 4.6,
  reviews: 198,
};

export const mapsKeywords: MapsKeyword[] = [
  {
    id: "furnace-repair",
    q: "furnace repair",
    vol: 2400,
    reach: 0.78,
    gain: 9,
    pack: [you(), sound, rainier],
  },
  {
    id: "hvac-contractor",
    q: "hvac contractor",
    vol: 1900,
    reach: 0.62,
    gain: 8,
    pack: [sound, you(), comm],
  },
  {
    id: "heat-pump-installation",
    q: "heat pump installation",
    vol: 880,
    reach: 0.55,
    gain: 13,
    pack: [sound, you(), rainier],
  },
  {
    id: "furnace-installation",
    q: "furnace installation",
    vol: 720,
    reach: 0.5,
    gain: 6,
    pack: [rainier, sound, you()],
  },
  {
    id: "ac-repair",
    q: "ac repair",
    vol: 1600,
    reach: 0.36,
    gain: -2,
    pack: [sound, comm, rainier],
  },
  {
    id: "duct-cleaning",
    q: "duct cleaning",
    vol: 590,
    reach: 0.3,
    gain: 12,
    pack: [comm, south, sound],
  },
  {
    id: "heat-pump-repair",
    q: "heat pump repair",
    vol: 880,
    reach: 0.2,
    gain: 2,
    pack: [sound, rainier, comm],
  },
];

export const SIZE = 7;

/** A keyword's rank at each of the 49 spots, row by row; null where the business isn't in the first 20. */
export function gridOf(k: MapsKeyword): (number | null)[] {
  const out: (number | null)[] = [];
  let seed = [...k.id].reduce((a, c) => (a * 31 + c.charCodeAt(0)) % 9973, 7);
  const rnd = () =>
    (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
  const mid = (SIZE - 1) / 2;
  // How many spots out from the door the business still shows in the top 3.
  const radius = 0.6 + k.reach * 4.2;
  for (let y = 0; y < SIZE; y++)
    for (let x = 0; x < SIZE; x++) {
      // Stronger to the south-west, where the business is better known.
      const d = Math.hypot(x - mid + 0.5, y - mid - 0.3);
      const rank = Math.round(
        1 +
          (d / radius) * 2.4 +
          rnd() * 1.6 -
          0.8 +
          Math.max(0, d - radius) * 2.5,
      );
      out.push(rank > 20 ? null : Math.max(1, rank));
    }
  // At the door itself, the grid agrees with the map pack.
  const at = k.pack.findIndex((p) => p.you);
  out[Math.floor(out.length / 2)] =
    at === -1 ? Math.max(4, out[Math.floor(out.length / 2)] ?? 4) : at + 1;
  return out;
}

export const shareOf = (g: (number | null)[]) =>
  Math.round((g.filter((r) => r !== null && r <= 3).length / g.length) * 100);
export const centerOf = (g: (number | null)[]) => g[Math.floor(g.length / 2)];

export function band(rank: number | null): "top" | "mid" | "low" | "none" {
  if (rank === null) return "none";
  return rank <= 3 ? "top" : rank <= 10 ? "mid" : "low";
}
export const bandColor = {
  top: "var(--good)",
  mid: "var(--warn)",
  low: "var(--bad)",
  none: "var(--border-strong)",
};

// ---------- Google search ----------

export type SearchKeyword = {
  id: string;
  q: string;
  vol: number;
  was: number | null;
  now: number | null;
  first: string;
  did: string | null;
  shows?: string;
};

export const searchKeywords: SearchKeyword[] = [
  {
    id: "s1",
    q: "furnace repair tacoma",
    vol: 1900,
    was: 9,
    now: 4,
    first: "Sound Comfort HVAC",
    did: "Page published Oct 12",
    shows: "Map pack",
  },
  {
    id: "s2",
    q: "ac repair tacoma",
    vol: 1300,
    was: 8,
    now: 9,
    first: "Sound Comfort HVAC",
    did: null,
    shows: "Map pack",
  },
  {
    id: "s3",
    q: "heat pump repair tacoma",
    vol: 880,
    was: null,
    now: null,
    first: "Sound Comfort HVAC",
    did: "A page waits for your yes",
  },
  {
    id: "s4",
    q: "heat pump installation tacoma",
    vol: 720,
    was: 14,
    now: 6,
    first: "Rainier Heating & Cooling",
    did: "Page published Nov 9",
    shows: "AI Overview",
  },
  {
    id: "s5",
    q: "duct cleaning tacoma",
    vol: 590,
    was: null,
    now: 11,
    first: "Commencement Air",
    did: "Page published Dec 2",
  },
  {
    id: "s6",
    q: "new furnace cost tacoma",
    vol: 590,
    was: null,
    now: null,
    first: "A national cost guide",
    did: "An article waits for your yes",
    shows: "AI Overview",
  },
  {
    id: "s7",
    q: "furnace installation tacoma",
    vol: 480,
    was: 7,
    now: 5,
    first: "Rainier Heating & Cooling",
    did: "Questions and answers added",
  },
  {
    id: "s8",
    q: "furnace repair lakewood",
    vol: 320,
    was: null,
    now: null,
    first: "Rainier Heating & Cooling",
    did: "A page waits for your yes",
    shows: "Map pack",
  },
];

// ---------- AI answers ----------

export const assistants = ["ChatGPT", "Google AI", "Perplexity"] as const;
export type AiQuestion = {
  id: string;
  q: string;
  names: [boolean, boolean, boolean];
  cites: string;
};

export const aiQuestions: AiQuestion[] = [
  {
    id: "a1",
    q: "Who fixes furnaces in Tacoma?",
    names: [true, false, true],
    cites: "Your furnace repair page, Yelp",
  },
  {
    id: "a2",
    q: "Best HVAC company in Tacoma?",
    names: [false, false, true],
    cites: "Yelp, Angi",
  },
  {
    id: "a3",
    q: "Who installs heat pumps near Tacoma?",
    names: [true, true, false],
    cites: "Your heat pump page, Google reviews",
  },
  {
    id: "a4",
    q: "How much does a new furnace cost in Tacoma?",
    names: [false, false, false],
    cites: "A national cost guide",
  },
  {
    id: "a5",
    q: "Is there an emergency furnace repair open now in Tacoma?",
    names: [false, false, false],
    cites: "Sound Comfort's website",
  },
  {
    id: "a6",
    q: "Who cleans air ducts in Pierce County?",
    names: [false, true, false],
    cites: "Your duct cleaning page",
  },
];

// ---------- Suggestions: what the app thinks should be tracked too ----------

export type Suggestion = { q: string; why: string };

export const suggestions: Record<Kind, Suggestion[]> = {
  maps: [
    {
      q: "furnace repair near me",
      why: "410 people found your profile with it last month",
    },
    { q: "heat pump service", why: "Sound Comfort ranks first for it" },
    { q: "emergency furnace repair", why: "1,100 searches a month near you" },
    { q: "boiler repair", why: "2 of your reviews mention boilers" },
    { q: "thermostat installation", why: "Listed on your services page" },
  ],
  search: [
    {
      q: "furnace repair university place",
      why: "You serve it and nothing is tracked there",
    },
    {
      q: "heat pump rebates tacoma",
      why: "Google shows it under 4 of your searches",
    },
    { q: "furnace tune up tacoma", why: "Matches your December offer" },
    { q: "ductless mini split tacoma", why: "Rainier gets clicks for it" },
  ],
  ai: [
    {
      q: "Is a heat pump worth it in Western Washington?",
      why: "Asked under 4 of your searches",
    },
    {
      q: "Who offers same-day furnace repair in Lakewood?",
      why: "You serve Lakewood",
    },
    {
      q: "Which Tacoma HVAC companies handle rebates?",
      why: "You fill in rebate forms; nobody says so",
    },
  ],
};

// ---------- Website: the audit ----------

export const audit = {
  health: 82,
  was: 71,
  pages: 38,
  checked: "Sunday, 3:00 am",
  issues: [
    {
      id: "i1",
      title: "2 services have no page",
      pages: 2,
      state: "yours",
      note: "One is written and waits for your yes.",
      to: "/activity/todo",
    },
    {
      id: "i2",
      title: "3 towns you serve are never mentioned",
      pages: 3,
      state: "yours",
      note: "One page is written and waits for your yes.",
      to: "/activity/todo",
    },
    {
      id: "i3",
      title: "Phone number differs from Google on 1 page",
      pages: 1,
      state: "fixing",
      note: "Being corrected tonight.",
      to: "/playbooks/fix-website",
    },
    {
      id: "i4",
      title: "5 pages load slowly on phones",
      pages: 5,
      state: "hand",
      note: "Large photos. Your web person can shrink them; here is the list.",
      to: "/playbooks/fix-website",
    },
    {
      id: "i5",
      title: "3 pages shared one title",
      pages: 3,
      state: "fixed",
      note: "Fixed Tuesday.",
      to: "/activity/done",
    },
    {
      id: "i6",
      title: "1 broken link",
      pages: 1,
      state: "fixed",
      note: "Fixed Tuesday.",
      to: "/activity/done",
    },
    {
      id: "i7",
      title: "No local business details for Google to read",
      pages: 38,
      state: "fixed",
      note: "Added Nov 22.",
      to: "/activity/done",
    },
  ] as {
    id: string;
    title: string;
    pages: number;
    state: "yours" | "fixing" | "hand" | "fixed";
    note: string;
    to: string;
  }[],
};
