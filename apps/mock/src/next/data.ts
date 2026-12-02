// Sample data for the Search rethink (#/next). Everything here is made up.

export type Channel = "maps" | "search" | "ai" | "profile";

export const business = {
  name: "Maple & Main Dental",
  category: "Dentist",
  address: "1402 S Congress Ave, Austin, TX",
  website: "mapleandmain.dental",
  rating: 4.8,
  reviews: 212,
};

export const found = {
  services: ["General dentistry", "Teeth whitening", "Invisalign", "Dental implants", "Emergency dentist", "Kids dentistry"],
  cities: ["Austin", "South Austin", "Travis Heights", "Bouldin Creek", "Zilker", "Sunset Valley"],
  competitors: [
    { id: "bright", name: "Bright Smile Austin", rating: 4.9, reviews: 812, distance: "0.6 mi" },
    { id: "congress", name: "Congress Ave Dental", rating: 4.7, reviews: 541, distance: "0.3 mi" },
    { id: "barton", name: "Barton Creek Family Dentistry", rating: 4.8, reviews: 566, distance: "1.8 mi" },
    { id: "lamar", name: "South Lamar Dental Studio", rating: 4.6, reviews: 198, distance: "1.2 mi" },
  ],
  keywords: {
    maps: [
      { q: "dentist", vol: 9900 },
      { q: "emergency dentist", vol: 2400 },
      { q: "invisalign", vol: 1900 },
      { q: "teeth whitening", vol: 1300 },
      { q: "dental implants", vol: 880 },
      { q: "kids dentist", vol: 720 },
    ],
    search: [
      { q: "dentist south austin", vol: 1600 },
      { q: "emergency dentist austin", vol: 1300 },
      { q: "invisalign austin", vol: 880 },
      { q: "best dentist in austin", vol: 720 },
      { q: "dental implants austin cost", vol: 390 },
      { q: "kids dentist austin", vol: 320 },
    ],
    ai: [
      { q: "Who is the best dentist in South Austin?", vol: 0 },
      { q: "Where can I get Invisalign in Austin?", vol: 0 },
      { q: "Is there an emergency dentist open now in Austin?", vol: 0 },
      { q: "Which Austin dentists are good with kids?", vol: 0 },
    ],
  },
};

export const scores: { channel: Channel; label: string; value: string; delta: number; unit: string; of?: string }[] = [
  { channel: "maps", label: "Google Maps", value: "38%", delta: 6, unit: "pts", of: "top 3 in your area" },
  { channel: "search", label: "Google search", value: "8.4", delta: -1.2, unit: "", of: "average position" },
  { channel: "ai", label: "AI answers", value: "3 of 12", delta: 1, unit: "", of: "name you" },
  { channel: "profile", label: "Profile", value: "72", delta: 9, unit: "", of: "out of 100" },
];

export type TaskKind =
  | "post"
  | "review_reply"
  | "review_ask"
  | "category"
  | "description"
  | "page"
  | "faq"
  | "listing"
  | "tracking"
  | "link";

export const taskKinds: { id: TaskKind; label: string; mode: Mode; manual?: boolean }[] = [
  { id: "post", label: "Google posts", mode: "auto" },
  { id: "review_reply", label: "Replies to reviews", mode: "auto" },
  { id: "tracking", label: "New keywords to track", mode: "auto" },
  { id: "review_ask", label: "Review requests", mode: "draft" },
  { id: "category", label: "Profile categories", mode: "draft" },
  { id: "description", label: "Profile description", mode: "draft" },
  { id: "page", label: "Website pages", mode: "draft" },
  { id: "faq", label: "FAQ answers", mode: "draft" },
  { id: "listing", label: "Directory listings", mode: "draft", manual: true },
  { id: "link", label: "Links from other sites", mode: "draft", manual: true },
];

export type Mode = "auto" | "draft" | "off";

export type Gap = {
  id: string;
  title: string;
  you: number;
  them: number;
  unit: string;
  leader: string;
  channels: Channel[];
  fix: string;
  task: TaskKind;
  state: "draft" | "done" | "you";
  draft?: string;
  items?: string[];
};

// What the leaders have and the business doesn't, biggest first.
export const gaps: Gap[] = [
  {
    id: "reviews",
    title: "Reviews",
    you: 212,
    them: 640,
    unit: "reviews",
    leader: "Top 3 average",
    channels: ["maps", "ai"],
    fix: "Text recent patients a review link",
    task: "review_ask",
    state: "draft",
    draft:
      "Hi {first name}, thanks for visiting Maple & Main today. If you have a minute, a Google review helps other families find us: {link}",
  },
  {
    id: "pages",
    title: "Service pages",
    you: 1,
    them: 7,
    unit: "pages",
    leader: "Bright Smile Austin",
    channels: ["search", "ai"],
    fix: "3 pages drafted",
    items: ["Invisalign in Austin", "Dental implants", "Emergency dentist"],
    task: "page",
    state: "draft",
  },
  {
    id: "posts",
    title: "Google posts, last 30 days",
    you: 0,
    them: 9,
    unit: "posts",
    leader: "Congress Ave Dental",
    channels: ["maps"],
    fix: "8 posts scheduled for December",
    task: "post",
    state: "done",
  },
  {
    id: "categories",
    title: "Profile categories",
    you: 1,
    them: 4,
    unit: "categories",
    leader: "Bright Smile Austin",
    channels: ["maps"],
    fix: "Add 2 categories",
    items: ["Cosmetic dentist", "Emergency dental service"],
    task: "category",
    state: "draft",
  },
  {
    id: "photos",
    title: "Photos",
    you: 34,
    them: 180,
    unit: "photos",
    leader: "Barton Creek Family Dentistry",
    channels: ["maps"],
    fix: "Add 10 photos of the office and team",
    task: "post",
    state: "you",
  },
  {
    id: "listings",
    title: "Sites AI answers cite",
    you: 1,
    them: 4,
    unit: "sites",
    leader: "Bright Smile Austin",
    channels: ["ai"],
    fix: "Get listed on Healthgrades, Zocdoc, Yelp",
    task: "listing",
    state: "you",
  },
  {
    id: "faq",
    title: "FAQ answers on site",
    you: 0,
    them: 12,
    unit: "answers",
    leader: "Congress Ave Dental",
    channels: ["ai", "search"],
    fix: "12 answers drafted from “People also ask”",
    task: "faq",
    state: "draft",
  },
];

export const doneForYou = [
  { what: "Replied to 5 reviews", when: "Today", task: "review_reply" as TaskKind },
  { what: "Posted “Winter whitening offer”", when: "Yesterday", task: "post" as TaskKind },
  { what: "Started tracking “same day crown austin”", when: "Mon", task: "tracking" as TaskKind },
  { what: "Posted “Meet Dr. Patel”", when: "Mon", task: "post" as TaskKind },
];

export type Rival = {
  id: string;
  name: string;
  rating: number;
  reviews: number;
  beats: Record<Exclude<Channel, "profile">, number>;
  facts: { label: string; them: string; you: string; behind: boolean; gap?: string }[];
};

export const rivals: Rival[] = [
  {
    id: "bright",
    name: "Bright Smile Austin",
    rating: 4.9,
    reviews: 812,
    beats: { maps: 5, search: 4, ai: 3 },
    facts: [
      { label: "Reviews", them: "812", you: "212", behind: true, gap: "reviews" },
      { label: "New reviews a month", them: "38", you: "9", behind: true, gap: "reviews" },
      { label: "Categories", them: "4", you: "1", behind: true, gap: "categories" },
      { label: "Service pages", them: "7", you: "1", behind: true, gap: "pages" },
      { label: "Listed on Healthgrades", them: "Yes", you: "No", behind: true, gap: "listings" },
      { label: "Google posts a month", them: "4", you: "0", behind: true, gap: "posts" },
      { label: "Same-day appointments", them: "No", you: "Yes", behind: false },
      { label: "Open Saturdays", them: "No", you: "Yes", behind: false },
      { label: "Site speed", them: "Slow", you: "Fast", behind: false },
    ],
  },
  {
    id: "congress",
    name: "Congress Ave Dental",
    rating: 4.7,
    reviews: 541,
    beats: { maps: 3, search: 2, ai: 1 },
    facts: [
      { label: "Reviews", them: "541", you: "212", behind: true, gap: "reviews" },
      { label: "Google posts a month", them: "9", you: "0", behind: true, gap: "posts" },
      { label: "FAQ answers", them: "12", you: "0", behind: true, gap: "faq" },
      { label: "Categories", them: "2", you: "1", behind: true, gap: "categories" },
      { label: "Rating", them: "4.7", you: "4.8", behind: false },
      { label: "Service pages", them: "3", you: "1", behind: true, gap: "pages" },
    ],
  },
  {
    id: "barton",
    name: "Barton Creek Family Dentistry",
    rating: 4.8,
    reviews: 566,
    beats: { maps: 2, search: 1, ai: 2 },
    facts: [
      { label: "Reviews", them: "566", you: "212", behind: true, gap: "reviews" },
      { label: "Photos", them: "180", you: "34", behind: true, gap: "photos" },
      { label: "Kids dentistry page", them: "Yes", you: "No", behind: true, gap: "pages" },
      { label: "Rating", them: "4.8", you: "4.8", behind: false },
    ],
  },
  {
    id: "lamar",
    name: "South Lamar Dental Studio",
    rating: 4.6,
    reviews: 198,
    beats: { maps: 0, search: 1, ai: 0 },
    facts: [
      { label: "Reviews", them: "198", you: "212", behind: false },
      { label: "Service pages", them: "5", you: "1", behind: true, gap: "pages" },
    ],
  },
];

export type ContentItem = {
  id: string;
  day: string;
  date: string;
  kind: "Google post" | "Article" | "FAQ" | "Offer";
  title: string;
  state: "scheduled" | "draft" | "published";
};

export const calendar: { week: string; items: ContentItem[] }[] = [
  {
    week: "This week",
    items: [
      { id: "c1", day: "Mon", date: "Dec 1", kind: "Google post", title: "Meet Dr. Patel", state: "published" },
      { id: "c2", day: "Wed", date: "Dec 3", kind: "Article", title: "Invisalign in Austin: cost and timeline", state: "draft" },
      { id: "c3", day: "Thu", date: "Dec 4", kind: "Google post", title: "Winter whitening offer", state: "scheduled" },
    ],
  },
  {
    week: "Next week",
    items: [
      { id: "c4", day: "Mon", date: "Dec 8", kind: "FAQ", title: "Do you take walk-in emergencies?", state: "draft" },
      { id: "c5", day: "Tue", date: "Dec 9", kind: "Google post", title: "Same-day crowns are here", state: "scheduled" },
      { id: "c6", day: "Fri", date: "Dec 12", kind: "Offer", title: "Free kids' checkup in December", state: "scheduled" },
    ],
  },
  {
    week: "Dec 15",
    items: [
      { id: "c7", day: "Tue", date: "Dec 16", kind: "Article", title: "What to do when a tooth breaks", state: "draft" },
      { id: "c8", day: "Thu", date: "Dec 18", kind: "Google post", title: "Holiday hours", state: "scheduled" },
    ],
  },
];

export const integrations = [
  { id: "gbp", name: "Google Business Profile", gives: "Posts, replies and profile edits", short: "Google profile" },
  { id: "gsc", name: "Google Search Console", gives: "The searches that bring clicks", short: "Search Console" },
  { id: "ga", name: "Google Analytics", gives: "Visits and calls from search", short: "Analytics" },
] as const;

export type IntegrationId = (typeof integrations)[number]["id"];

// Top-3 share on Maps, one point a week for 12 weeks.
export const mapsTrend = [24, 25, 25, 27, 28, 28, 30, 31, 33, 34, 36, 38];
export const rivalTrend = [52, 52, 53, 53, 54, 54, 55, 55, 55, 56, 56, 57];

// What the Google Business Profile Performance API returns: daily counts per metric (calls, directions, website
// clicks, messages, bookings; views split by Maps/Search and mobile/desktop) and monthly search terms. Google
// reports with a few days' delay. Last 28 days against the 28 before; `weeks` is the last 12 weeks, oldest first.
export const profileStats = {
  through: "Nov 28",
  actions: [
    { id: "calls", label: "Calls", now: 64, before: 51, weeks: [9, 11, 10, 12, 11, 13, 12, 12, 14, 15, 16, 19] },
    { id: "directions", label: "Direction requests", now: 118, before: 97, weeks: [20, 21, 23, 22, 24, 25, 24, 27, 26, 29, 31, 32] },
    { id: "website", label: "Website clicks", now: 143, before: 150, weeks: [36, 38, 35, 37, 39, 38, 40, 37, 38, 36, 35, 34] },
    { id: "messages", label: "Messages", now: 12, before: 8, weeks: [1, 2, 1, 2, 2, 2, 3, 2, 2, 3, 3, 4] },
    { id: "bookings", label: "Bookings", now: 9, before: 6, weeks: [1, 1, 2, 1, 1, 2, 2, 1, 2, 2, 2, 3] },
  ],
  views: { now: 5210, before: 4630, maps: { mobile: 2480, desktop: 610 }, search: { mobile: 1590, desktop: 530 } },
  searches: [
    { term: "dentist near me", views: 1840 },
    { term: "maple and main dental", views: 620 },
    { term: "emergency dentist", views: 410 },
    { term: "invisalign austin", views: 260 },
    { term: "dentist south congress", views: 190 },
  ],
};
