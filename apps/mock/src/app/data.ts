// Sample data for the mock. Everything here is made up.

export const business = {
  name: "Harbor Heating & Air",
  category: "HVAC contractor",
  address: "2214 Pacific Ave, Tacoma, WA 98402",
  phone: "(253) 555-0142",
  website: "harborheating.com",
  owner: "Dana",
};

export const facts = {
  services: [
    "Furnace repair",
    "Furnace installation",
    "Heat pump installation",
    "Heat pump repair",
    "AC repair",
    "Duct cleaning",
  ],
  areas: ["Tacoma", "Lakewood", "University Place", "Fircrest", "Puyallup"],
  keywords: 42,
  questions: 10,
  competitors: [
    { name: "Sound Comfort HVAC", reviews: 812, rating: 4.9 },
    { name: "Rainier Heating & Cooling", reviews: 541, rating: 4.7 },
    { name: "Commencement Air", reviews: 366, rating: 4.8 },
    { name: "South Sound Furnace Co.", reviews: 198, rating: 4.6 },
  ],
};

// ---------- Playbooks ----------
// A playbook is a recipe: steps stored as data. `verb` is what kind of step it is; a step with `branch` runs only when
// the check before it found something.

export type Verb =
  "look" | "check" | "compare" | "write" | "ask" | "publish" | "measure";
export type Step = { verb: Verb; text: string; branch?: boolean };
export type Mode = "auto" | "ask" | "off";
export type Group =
  "Website" | "Google profile" | "Reviews" | "Listings" | "Watching";

export type Playbook = {
  id: string;
  group: Group;
  title: string;
  /** One sentence for an owner: what it does and why it helps. */
  what: string;
  every: string;
  mode: Mode;
  /** The work is the owner's (photos, claiming a listing): never done on its own. */
  byHand?: true;
  /** Needs a connection that this business doesn't have yet. */
  needs?: "Search Console";
  last: string;
  next: string;
  made: number;
  /** What stands above the steps that run only after a check, when "If something needs doing:" doesn't fit. */
  when?: string;
  steps: Step[];
};

const s = (verb: Verb, text: string, branch?: boolean): Step => ({
  verb,
  text,
  branch,
});

export const playbooks: Playbook[] = [
  {
    id: "service-pages",
    group: "Website",
    title: "A page for every service",
    what: "People search for one service at a time. Each service gets its own page so Google has something to show.",
    every: "Every Monday",
    mode: "ask",
    last: "Wrote 1 page, 2 days ago",
    next: "Mon, Dec 7",
    made: 4,
    steps: [
      s("look", "Read your services and the searches people make for each"),
      s("check", "Is there a page on your website for each service?"),
      s("compare", "Read the pages of the 3 businesses ranked above you", true),
      s(
        "write",
        "Write the missing page from your services, prices and reviews",
        true,
      ),
      s("ask", "Wait for your yes", true),
      s("publish", "Publish to your website and link it from the menu", true),
      s("measure", "Check its position and calls after 14 days"),
    ],
  },
  {
    id: "area-pages",
    group: "Website",
    title: "A page for every town you serve",
    what: "“Furnace repair Lakewood” shows businesses with a Lakewood page. Each town you serve gets one.",
    every: "Every Monday",
    mode: "ask",
    last: "Wrote 1 page, 2 days ago",
    next: "Mon, Dec 7",
    made: 2,
    steps: [
      s("look", "Read your service areas and what people search in each town"),
      s("check", "Is there a page for each town and your main services?"),
      s(
        "write",
        "Write the missing page with jobs and reviews from that town",
        true,
      ),
      s("ask", "Wait for your yes", true),
      s("publish", "Publish to your website", true),
      s("measure", "Check its position in that town after 14 days"),
    ],
  },
  {
    id: "answer-articles",
    group: "Website",
    title: "Articles that answer what people ask",
    what: "Finds the questions customers type into Google and AI assistants, and writes an article that answers each one.",
    every: "Every Wednesday",
    mode: "ask",
    last: "Wrote 1 article, yesterday",
    next: "Wed, Dec 9",
    made: 6,
    steps: [
      s(
        "look",
        "Collect questions from Google's “People also ask” and AI answers",
      ),
      s("check", "Does your website answer each question already?"),
      s(
        "compare",
        "See which sites Google and AI assistants quote today",
        true,
      ),
      s(
        "write",
        "Write an article that answers it, with your prices and area",
        true,
      ),
      s("ask", "Wait for your yes", true),
      s("publish", "Publish to your website's blog", true),
      s("measure", "Check whether Google or an AI answer quotes it"),
    ],
  },
  {
    id: "faq",
    group: "Website",
    title: "Questions and answers on your pages",
    what: "Adds short questions and answers to service pages, the part AI assistants like to quote.",
    every: "Twice a month",
    mode: "ask",
    last: "Nothing to add, 6 days ago",
    next: "Dec 15",
    made: 3,
    steps: [
      s(
        "look",
        "Read each service page and the questions asked about that service",
      ),
      s("check", "Which questions does the page leave unanswered?"),
      s("write", "Write a short answer to each", true),
      s("ask", "Wait for your yes", true),
      s("publish", "Add them to the page", true),
    ],
  },
  {
    id: "fix-website",
    group: "Website",
    title: "Fix what's broken on your website",
    what: "Crawls your website for broken links, missing page titles and a phone number that doesn't match Google.",
    every: "Every Sunday",
    mode: "auto",
    last: "Fixed 3 page titles, 3 days ago",
    next: "Sun, Dec 6",
    made: 17,
    steps: [
      s("look", "Open every page of your website, the way Google does"),
      s(
        "check",
        "Broken links, missing titles, slow pages, wrong phone number",
      ),
      s("publish", "Fix what can be fixed safely", true),
      s("ask", "Ask you about anything that changes what a page says", true),
    ],
  },
  {
    id: "internal-links",
    group: "Website",
    title: "Link your pages to each other",
    what: "Your most important pages rank better when your other pages link to them.",
    every: "After a page is published",
    mode: "auto",
    last: "Added 4 links, 2 days ago",
    next: "After the next page",
    made: 23,
    steps: [
      s("look", "Find the pages you most want customers to land on"),
      s("check", "Which pages mention that service without linking to it?"),
      s("publish", "Add the link in the sentence that mentions it", true),
      s("measure", "Count links to each important page"),
    ],
  },
  {
    id: "categories",
    group: "Google profile",
    title: "Categories your competitors use",
    what: "Google shows you only for the categories on your profile. Competitors ahead of you list more.",
    every: "Every two weeks",
    mode: "ask",
    last: "Found 2 to add, today",
    next: "Dec 18",
    made: 1,
    steps: [
      s("look", "Read the profiles of the businesses ahead of you on the map"),
      s("compare", "Which categories do they list that you don't?"),
      s("check", "Keep only the ones that match a service you offer", true),
      s("ask", "Wait for your yes", true),
      s("publish", "Add them to your Google profile", true),
      s("measure", "Check the map for those searches after 7 days"),
    ],
  },
  {
    id: "profile-services",
    group: "Google profile",
    title: "Services on your Google profile",
    what: "Keeps the list of services on your profile matching what you offer, each with a short description.",
    every: "Every two weeks",
    mode: "auto",
    last: "Added 2 services, 5 days ago",
    next: "Dec 13",
    made: 8,
    steps: [
      s("look", "Read your services and what competitors' customers mention"),
      s("check", "Which are missing from your Google profile?"),
      s("write", "Write a one-line description for each", true),
      s("publish", "Add them to your Google profile", true),
    ],
  },
  {
    id: "description",
    group: "Google profile",
    title: "Profile description",
    what: "Rewrites the description on your profile when your services or areas change.",
    every: "When your business details change",
    mode: "ask",
    last: "Rewrote it, 4 days ago",
    next: "When details change",
    made: 1,
    steps: [
      s(
        "look",
        "Read your services, areas and what customers praise in reviews",
      ),
      s("check", "Does the description mention them?"),
      s(
        "write",
        "Write a new description within Google's 750 characters",
        true,
      ),
      s("ask", "Wait for your yes", true),
      s("publish", "Update your Google profile", true),
    ],
  },
  {
    id: "google-posts",
    group: "Google profile",
    title: "A Google post every week",
    what: "An active profile ranks better. Posts an offer, a tip or a finished job each week.",
    every: "Every Thursday",
    mode: "auto",
    last: "Posted “Furnace tune-up, $89”, 2 days ago",
    next: "Thu, Dec 10",
    made: 11,
    steps: [
      s(
        "look",
        "Pick this week's topic from the season, your offers and your newest page",
      ),
      s("write", "Write the post and pick a photo from your profile"),
      s("publish", "Post it to your Google profile"),
      s("measure", "Count views and calls from the post"),
    ],
  },
  {
    id: "photos",
    group: "Google profile",
    title: "Fresh photos",
    what: "Profiles with recent photos get more calls. This one needs you: it tells you which photos to take.",
    every: "Every month",
    mode: "ask",
    byHand: true,
    last: "Asked for 5 photos, 9 days ago",
    next: "Jan 1",
    made: 1,
    steps: [
      s(
        "look",
        "Count your photos and your competitors', and how recent they are",
      ),
      s("ask", "Tell you which 5 photos to take"),
      s("publish", "Post the photos you send to your Google profile"),
    ],
  },
  {
    id: "hours",
    group: "Google profile",
    title: "Holiday hours",
    what: "Google warns customers when holiday hours aren't confirmed. Asks you before each holiday.",
    every: "Two weeks before a holiday",
    mode: "ask",
    last: "Set Thanksgiving hours, Nov 14",
    next: "Dec 11, for Christmas",
    made: 2,
    steps: [
      s("look", "Find the next public holiday"),
      s("ask", "Ask whether you're open, and when"),
      s("publish", "Set the special hours on your Google profile"),
    ],
  },
  {
    id: "review-replies",
    group: "Reviews",
    title: "Reply to every review",
    what: "Replies to 4 and 5 star reviews within the hour. Lower ratings always wait for you.",
    every: "When a review arrives",
    mode: "auto",
    last: "Replied to 2 reviews, today",
    next: "At the next review",
    made: 38,
    when: "If it is:",
    steps: [
      s("look", "Read the new review"),
      s("write", "Write a reply that names the job and thanks the customer"),
      s("check", "Is it 4 or 5 stars?"),
      s("publish", "Post the reply", true),
      s("ask", "For 1 to 3 stars, wait for your yes"),
    ],
  },
  {
    id: "ask-reviews",
    group: "Reviews",
    title: "Ask customers for a review",
    what: "The businesses ahead of you get about four times as many new reviews. Texts each customer a link after a job.",
    every: "The day after a job",
    mode: "off",
    last: "Off",
    next: "Turn on to start",
    made: 0,
    steps: [
      s("look", "Take yesterday's finished jobs from the list you add"),
      s("write", "Write a short text in your name with your review link"),
      s("publish", "Send it, once per customer"),
      s("measure", "Count the reviews that follow"),
    ],
  },
  {
    id: "get-listed",
    group: "Listings",
    title: "Get listed where AI looks",
    what: "AI assistants name businesses they find on a few trusted sites. Finds the ones you're missing from.",
    every: "Every month",
    mode: "ask",
    byHand: true,
    last: "Found 2 sites, 8 days ago",
    next: "Jan 2",
    made: 2,
    steps: [
      s("look", "Read which sites AI answers quote for your services"),
      s("check", "Are you listed on each?"),
      s("write", "Fill in the listing with your details", true),
      s(
        "ask",
        "Hand it to you to claim: the site asks the owner to confirm",
        true,
      ),
    ],
  },
  {
    id: "nap",
    group: "Listings",
    title: "Same name, address and phone everywhere",
    what: "Google trusts a business less when its phone number differs from site to site.",
    every: "Every month",
    mode: "auto",
    last: "14 of 16 sites match, 8 days ago",
    next: "Jan 2",
    made: 3,
    steps: [
      s("look", "Find your business on 16 directories and maps"),
      s("compare", "Compare each to your name, address and phone"),
      s("publish", "Correct the ones that take corrections", true),
      s("ask", "Tell you which ones only the owner can change", true),
    ],
  },
  {
    id: "track-searches",
    group: "Watching",
    title: "Track the searches that matter",
    what: "Checks where you show on Google Maps and Google search for each service in each town.",
    every: "Every week",
    mode: "auto",
    last: "Checked 42 searches, yesterday",
    next: "Tue, Dec 8",
    made: 42,
    steps: [
      s("look", "Search Google from 49 spots around your business"),
      s("check", "Where do you show, and who is ahead?"),
      s("look", "Add new searches people start making", true),
    ],
  },
  {
    id: "track-questions",
    group: "Watching",
    title: "Ask the AI assistants about you",
    what: "Asks ChatGPT, Google's AI Overview and Perplexity the questions your customers ask, and sees who they name.",
    every: "Every week",
    mode: "auto",
    last: "4 of 10 answers name you, yesterday",
    next: "Tue, Dec 8",
    made: 10,
    steps: [
      s("look", "Ask each assistant your customers' questions"),
      s("check", "Do they name you? Which sites do they quote?"),
      s(
        "look",
        "Pass the sites they quote to “Get listed where AI looks”",
        true,
      ),
    ],
  },
  {
    id: "competitor-watch",
    group: "Watching",
    title: "Watch your competitors",
    what: "Notices when a competitor adds a page, a category or a burst of reviews, and starts the playbook that answers it.",
    every: "Every day",
    mode: "auto",
    last: "Sound Comfort added a heat pump page, today",
    next: "Tomorrow",
    made: 9,
    steps: [
      s("look", "Read your 4 competitors' profiles and websites"),
      s("compare", "What changed since yesterday?"),
      s("look", "Start the playbook that answers it", true),
    ],
  },
  {
    id: "rank-drop",
    group: "Watching",
    title: "Catch a drop early",
    what: "When a search you rank for slips, finds out why and starts the playbook that fixes it.",
    every: "After every check",
    mode: "auto",
    needs: "Search Console",
    last: "No drops this week",
    next: "After the next check",
    made: 2,
    steps: [
      s("check", "Did any search fall 3 places or more?"),
      s(
        "compare",
        "What changed: your page, a competitor's, or Google's results?",
        true,
      ),
      s("look", "Start the playbook that fixes it", true),
    ],
  },
];

export const groups: Group[] = [
  "Website",
  "Google profile",
  "Reviews",
  "Listings",
  "Watching",
];
export const playbookById = (id: string) => playbooks.find((p) => p.id === id)!;

/** The recipe as it is stored. */
export function recipe(p: Playbook) {
  const steps: unknown[] = [];
  let branch: unknown[] | null = null;
  for (const st of p.steps) {
    const step = { do: st.verb, what: st.text };
    if (st.branch) {
      if (!branch) {
        branch = [];
        steps.push({ if: "found", then: branch });
      }
      branch.push(step);
    } else {
      branch = null;
      steps.push(step);
    }
  }
  return {
    id: p.id,
    every: p.every.toLowerCase(),
    reads: ["services", "areas", "keywords", "competitors"],
    steps,
  };
}

// ---------- Approvals: work that is ready and waits for a yes ----------

export type Evidence = { label: string; value: string };

type Base = {
  id: string;
  playbook: string;
  title: string;
  /** Why this, in one sentence an owner can repeat. */
  why: string;
  evidence: Evidence[];
  made: string;
  /** What Publish says and does. */
  action: string;
  done: string;
};

export type Approval =
  | (Base & {
      kind: "page" | "article";
      url: string;
      minutes: number;
      body: { h: string; p: string }[];
      faq?: string[];
    })
  | (Base & { kind: "categories"; items: { name: string; usedBy: string }[] })
  | (Base & {
      kind: "reply";
      review: { name: string; stars: number; text: string; when: string };
      reply: string;
    })
  | (Base & { kind: "text"; before: string; after: string });

/** What a draft is, in plain words: the kind of thing, and where it will appear. */
export function whatIs(a: Approval): { kind: string; where: string } {
  switch (a.kind) {
    case "page":
      return { kind: "Website page", where: `A new page on ${a.url}` };
    case "article":
      return { kind: "Blog article", where: `A new article on ${a.url}` };
    case "categories":
      return {
        kind: "Google profile",
        where: "A change to your Google Business Profile",
      };
    case "text":
      return {
        kind: "Google profile",
        where: "A new description on your Google Business Profile",
      };
    case "reply":
      return {
        kind: "Review reply",
        where: "A reply under a customer's review on Google",
      };
  }
}

export const approvals: Approval[] = [
  {
    id: "heat-pump-repair",
    kind: "page",
    playbook: "service-pages",
    title: "Heat pump repair in Tacoma",
    why: "880 people a month search for heat pump repair near you, and you have no page for it. Sound Comfort added one this morning.",
    evidence: [
      { label: "Searches a month", value: "880" },
      { label: "Where you show now", value: "Not on the first 3 pages" },
      { label: "First today", value: "Sound Comfort HVAC" },
    ],
    made: "Today, 6:12 am",
    action: "Publish to website",
    done: "Published to harborheating.com/heat-pump-repair-tacoma",
    url: "harborheating.com/heat-pump-repair-tacoma",
    minutes: 3,
    body: [
      {
        h: "Heat pump repair in Tacoma, usually the same day",
        p: "When a heat pump stops heating, blows cold air or ices over, a Harbor Heating & Air technician can be at your door the same day across Tacoma, Lakewood and University Place. We repair every major brand and carry the common parts on the truck.",
      },
      {
        h: "What we fix",
        p: "Units that run but don't heat, outdoor units frozen solid, tripped breakers, loud fans and compressors, and thermostats that won't hold a temperature. A diagnosis is $89 and is taken off the repair.",
      },
      {
        h: "What Tacoma customers say",
        p: "“Our heat pump quit on the coldest night of the year. They came at 7 the next morning and had it running in an hour.” — a Google review from North End, November.",
      },
    ],
    faq: [
      "How much does heat pump repair cost in Tacoma?",
      "Should I repair or replace a 12-year-old heat pump?",
      "Why is my heat pump blowing cold air?",
    ],
  },
  {
    id: "categories",
    kind: "categories",
    playbook: "categories",
    title: "Add 2 categories to your Google profile",
    why: "The three businesses ahead of you on the map list these, and you offer both services. Google shows a business only for the categories it lists.",
    evidence: [
      { label: "Your categories", value: "2" },
      { label: "Sound Comfort HVAC", value: "6" },
      { label: "Searches these unlock", value: "about 1,900 a month" },
    ],
    made: "Today, 6:04 am",
    action: "Add to Google profile",
    done: "Added to your Google profile",
    items: [
      {
        name: "Furnace repair service",
        usedBy: "Listed by all 3 ahead of you",
      },
      {
        name: "Heat pump supplier",
        usedBy: "Listed by Sound Comfort and Commencement Air",
      },
    ],
  },
  {
    id: "furnace-cost",
    kind: "article",
    playbook: "answer-articles",
    title: "How much does a new furnace cost in Tacoma?",
    why: "Google shows this question under 6 of your searches, and ChatGPT answers it by quoting a national site. No local business answers it yet.",
    evidence: [
      { label: "Searches a month", value: "590" },
      { label: "Quoted today", value: "A national cost guide" },
      { label: "Local answers", value: "None" },
    ],
    made: "Yesterday, 6:20 am",
    action: "Publish to website",
    done: "Published to harborheating.com/blog/new-furnace-cost-tacoma",
    url: "harborheating.com/blog/new-furnace-cost-tacoma",
    minutes: 5,
    body: [
      {
        h: "How much does a new furnace cost in Tacoma?",
        p: "Most Tacoma homes pay between $4,200 and $7,800 for a new gas furnace, installed. The price depends on the size of the house, how efficient the furnace is, and whether the ducts need work.",
      },
      {
        h: "What changes the price",
        p: "A 96% efficient furnace costs about $1,200 more than an 80% one and pays that back in five to seven winters here. Homes built before 1960 often need new venting, which adds $400 to $900.",
      },
      {
        h: "Rebates in Pierce County",
        p: "Puget Sound Energy and Tacoma Power both offer rebates on high-efficiency furnaces and heat pumps. We fill in the forms as part of every installation.",
      },
    ],
    faq: [
      "How long does a furnace last in the Northwest?",
      "Is a heat pump cheaper to run than a gas furnace?",
    ],
  },
  {
    id: "lakewood",
    kind: "page",
    playbook: "area-pages",
    title: "Furnace repair in Lakewood",
    why: "You serve Lakewood, but your website never mentions it. On the map you show in only 2 of 9 spots there.",
    evidence: [
      { label: "Searches a month", value: "320" },
      { label: "Map spots in Lakewood", value: "2 of 9" },
      { label: "First today", value: "Rainier Heating & Cooling" },
    ],
    made: "2 days ago",
    action: "Publish to website",
    done: "Published to harborheating.com/furnace-repair-lakewood",
    url: "harborheating.com/furnace-repair-lakewood",
    minutes: 3,
    body: [
      {
        h: "Furnace repair in Lakewood, WA",
        p: "Harbor Heating & Air has repaired furnaces in Lakewood since 2009, from Lake Steilacoom to Tillicum. We're ten minutes away on Pacific Avenue, and most Lakewood calls are answered the same day.",
      },
      {
        h: "Recent jobs in Lakewood",
        p: "A cracked igniter on Gravelly Lake Drive, a blower motor near Fort Steilacoom Park, and a full furnace replacement in Oakbrook, all in November.",
      },
    ],
  },
  {
    id: "reply-2-star",
    kind: "reply",
    playbook: "review-replies",
    title: "Reply to a 2 star review",
    why: "Replies to low ratings always wait for you. A calm reply within a day matters more to the next customer than the rating does.",
    evidence: [
      { label: "Your rating", value: "4.8 from 212 reviews" },
      { label: "Waiting since", value: "5 hours ago" },
    ],
    made: "Today, 9:40 am",
    action: "Post reply",
    done: "Reply posted on Google",
    review: {
      name: "Marcus T.",
      stars: 2,
      when: "5 hours ago",
      text: "Tech was friendly but showed up two hours late and I'd taken the morning off work. Furnace works now.",
    },
    reply:
      "Marcus, you're right, and I'm sorry. Two hours late isn't okay when you've taken time off. I've taken the visit fee off your bill, and I'm glad the furnace is running. If anything acts up, call me directly at (253) 555-0142. — Dana, owner",
  },
  {
    id: "description",
    kind: "text",
    playbook: "description",
    title: "A new description for your Google profile",
    why: "Your description doesn't mention heat pumps or three of the towns you serve. Google reads it to decide what to show you for.",
    evidence: [
      { label: "Services mentioned", value: "2 of 6" },
      { label: "Towns mentioned", value: "1 of 5" },
    ],
    made: "4 days ago",
    action: "Update Google profile",
    done: "Updated on your Google profile",
    before:
      "Family owned heating and air conditioning company serving Tacoma since 2009. Call us today!",
    after:
      "Family-owned heating and cooling in Tacoma since 2009. We repair and install furnaces and heat pumps, fix air conditioning and clean ducts, usually the same day, across Tacoma, Lakewood, University Place, Fircrest and Puyallup. Diagnosis is $89, taken off any repair.",
  },
];

// ---------- Activity: what was done, run by run ----------

export type Outcome = "changed" | "waiting" | "checked";
export type Run = {
  id: string;
  playbook: string;
  day: string;
  time: string;
  /** What came of it, in a sentence. */
  result: string;
  outcome: Outcome;
  /** What each step found. Same order as the playbook's steps; shorter when the run stopped early. */
  found: string[];
  approval?: string;
  /** Its number on the charts, when it changed something customers can see. */
  mark?: number;
};

export const runs: Run[] = [
  {
    id: "r1",
    playbook: "review-replies",
    day: "Today",
    time: "9:40 am",
    result: "Wrote a reply to Marcus T.'s 2 star review. It waits for you.",
    outcome: "waiting",
    approval: "reply-2-star",
    found: [
      "A 2 star review about a late arrival",
      "Reply written in your voice, with an apology and your number",
      "2 stars: not posted on its own",
    ],
  },
  {
    id: "r2",
    playbook: "review-replies",
    day: "Today",
    time: "8:15 am",
    result: "Replied to 2 new 5 star reviews.",
    outcome: "changed",
    found: [
      "2 new reviews, both 5 stars",
      "Replies name the furnace install and the duct cleaning",
      "Both 5 stars",
      "Posted on Google",
    ],
  },
  {
    id: "r3",
    playbook: "service-pages",
    day: "Today",
    time: "6:12 am",
    result: "Wrote “Heat pump repair in Tacoma”. It waits for you.",
    outcome: "waiting",
    approval: "heat-pump-repair",
    found: [
      "6 services, 31 searches about them",
      "No page for heat pump repair or duct cleaning",
      "Sound Comfort, Rainier and Commencement Air all have one; theirs are about 600 words with prices",
      "640 words, with your $89 diagnosis and a North End review",
    ],
  },
  {
    id: "r5",
    playbook: "categories",
    day: "Today",
    time: "6:04 am",
    result: "Found 2 categories to add. They wait for you.",
    outcome: "waiting",
    approval: "categories",
    found: [
      "3 profiles ahead of you on the map",
      "They list 9 categories you don't",
      "2 match services you offer",
    ],
  },
  {
    id: "r4",
    playbook: "competitor-watch",
    day: "Today",
    time: "6:02 am",
    result:
      "Sound Comfort HVAC added a heat pump repair page. Started “A page for every service”.",
    outcome: "checked",
    found: [
      "4 profiles and 4 websites read",
      "1 new page at Sound Comfort; no new categories; Rainier gained 6 reviews",
      "Started “A page for every service” and “Categories your competitors use”",
    ],
  },
  {
    id: "r6",
    playbook: "answer-articles",
    day: "Yesterday",
    time: "6:20 am",
    result:
      "Wrote “How much does a new furnace cost in Tacoma?”. It waits for you.",
    outcome: "waiting",
    approval: "furnace-cost",
    found: [
      "23 questions collected",
      "Your website answers 4 of them",
      "ChatGPT and Google quote a national cost guide",
      "780 words with Tacoma prices and Pierce County rebates",
    ],
  },
  {
    id: "r8",
    playbook: "track-questions",
    day: "Yesterday",
    time: "5:50 am",
    result: "4 of 10 AI answers name you, 1 more than last week.",
    outcome: "checked",
    found: [
      "10 questions asked of 3 assistants",
      "Perplexity now names you for “who fixes furnaces in Tacoma”; it quotes your furnace repair page",
    ],
  },
  {
    id: "r7",
    playbook: "track-searches",
    day: "Yesterday",
    time: "5:30 am",
    result: "Checked 42 searches. 5 moved up, 1 moved down.",
    outcome: "checked",
    found: [
      "49 spots, 42 searches",
      "“furnace repair tacoma” up from 6 to 4; “ac repair tacoma” down from 8 to 9",
    ],
  },
  {
    id: "r9",
    playbook: "google-posts",
    day: "Wed, Dec 2",
    time: "10:00 am",
    result: "Posted “Furnace tune-up, $89 through December”.",
    outcome: "changed",
    mark: 5,
    found: [
      "Topic: your December offer",
      "Post written; photo of the van from your profile",
      "Posted on Google",
    ],
  },
  {
    id: "r11",
    playbook: "internal-links",
    day: "Wed, Dec 2",
    time: "8:05 am",
    result: "Added 4 links to the new duct cleaning page.",
    outcome: "changed",
    found: [
      "Duct cleaning is a page you want found",
      "4 pages mention duct cleaning without a link",
      "Links added in those sentences",
    ],
  },
  {
    id: "r10",
    playbook: "service-pages",
    day: "Wed, Dec 2",
    time: "8:02 am",
    result: "Published “Duct cleaning in Tacoma” after your yes.",
    outcome: "changed",
    mark: 5,
    found: [
      "6 services, 31 searches",
      "No page for duct cleaning",
      "Competitors' pages read",
      "Page written",
      "You said yes at 8:02 am",
      "Published and linked from the Services menu",
    ],
  },
  {
    id: "r12",
    playbook: "fix-website",
    day: "Tue, Dec 1",
    time: "3:00 am",
    result: "Fixed 3 page titles and 1 broken link.",
    outcome: "changed",
    found: [
      "38 pages opened",
      "3 pages share one title; 1 link goes to a page that's gone",
      "Titles rewritten, link repointed",
    ],
  },
  {
    id: "r13",
    playbook: "profile-services",
    day: "Sun, Nov 29",
    time: "6:00 am",
    result:
      "Added “Heat pump repair” and “Duct cleaning” to your Google profile.",
    outcome: "changed",
    mark: 4,
    found: [
      "6 services",
      "2 missing from the profile",
      "Descriptions written",
      "Added on Google",
    ],
  },
];

/** What is scheduled next, soonest first. */
export const upNext = [
  {
    when: "Tonight",
    playbook: "track-searches",
    what: "Check 42 searches on the map",
  },
  { when: "Tomorrow", playbook: "competitor-watch", what: "Read 4 competitors" },
  { when: "Sun", playbook: "fix-website", what: "Crawl 38 pages" },
  {
    when: "Mon",
    playbook: "service-pages",
    what: "Duct cleaning is done; 1 service left without a page",
  },
];

// ---------- Results ----------

// One point a week, oldest first, 24 weeks. The Google profile's own counts.
export const weeks = [
  "Jun 22",
  "Jun 29",
  "Jul 6",
  "Jul 13",
  "Jul 20",
  "Jul 27",
  "Aug 3",
  "Aug 10",
  "Aug 17",
  "Aug 24",
  "Aug 31",
  "Sep 7",
  "Sep 14",
  "Sep 21",
  "Sep 28",
  "Oct 5",
  "Oct 12",
  "Oct 19",
  "Oct 26",
  "Nov 2",
  "Nov 9",
  "Nov 16",
  "Nov 23",
  "Nov 30",
];

export type MetricId = "calls" | "directions" | "visits";
export const metrics: {
  id: MetricId;
  label: string;
  noun: string;
  data: number[];
}[] = [
  {
    id: "calls",
    label: "Calls",
    noun: "calls",
    data: [
      9, 8, 10, 9, 9, 11, 10, 9, 10, 11, 10, 12, 11, 11, 12, 11, 13, 12, 13, 12,
      13, 15, 17, 19,
    ],
  },
  {
    id: "directions",
    label: "Directions",
    noun: "direction requests",
    data: [
      14, 13, 15, 14, 16, 15, 15, 17, 16, 16, 18, 17, 17, 19, 18, 20, 19, 21,
      20, 22, 23, 25, 26, 29,
    ],
  },
  {
    id: "visits",
    label: "Website visits",
    noun: "website visits",
    data: [
      61, 58, 63, 60, 64, 66, 62, 65, 67, 64, 69, 70, 68, 72, 71, 74, 78, 77,
      83, 86, 92, 99, 108, 121,
    ],
  },
];

/** The weeks work went out that customers can see, numbered in the order it happened. */
export const marks = [
  { n: 1, week: 16, what: "Furnace repair page published" },
  { n: 2, week: 18, what: "14 services added to the profile" },
  { n: 3, week: 20, what: "Heat pump page published" },
  { n: 4, week: 22, what: "2 services added, 9 reviews answered" },
  { n: 5, week: 23, what: "Duct cleaning page published" },
];

export const standing = [
  {
    id: "maps",
    label: "Google Maps",
    value: "40%",
    of: "of the area around you shows you in the first 3 on Google Maps",
    was: "33% a month ago",
    color: "var(--check-maps)",
    bars: [22, 22, 24, 25, 25, 27, 28, 29, 31, 33, 36, 40],
    max: 60,
  },
  {
    id: "search",
    label: "Google search",
    value: "7 of 12",
    of: "main searches show you on page one",
    was: "4 a month ago",
    color: "var(--check-search)",
    bars: [3, 3, 3, 4, 4, 4, 4, 4, 5, 6, 6, 7],
    max: 12,
  },
  {
    id: "ai",
    label: "AI answers",
    value: "4 of 10",
    of: "answers name you",
    was: "2 a month ago",
    color: "var(--check-ai)",
    bars: [1, 1, 1, 2, 2, 2, 2, 2, 3, 3, 3, 4],
    max: 10,
  },
];

export const searches = [
  {
    q: "furnace repair tacoma",
    vol: 1900,
    was: 9,
    now: 4,
    did: "Published a page, Oct 12",
  },
  {
    q: "heat pump installation tacoma",
    vol: 720,
    was: 14,
    now: 6,
    did: "Published a page, Nov 9",
  },
  {
    q: "duct cleaning tacoma",
    vol: 590,
    was: null,
    now: 11,
    did: "Published a page, Dec 2",
  },
  {
    q: "furnace installation tacoma",
    vol: 480,
    was: 7,
    now: 5,
    did: "Added questions and answers",
  },
  {
    q: "ac repair tacoma",
    vol: 1300,
    was: 8,
    now: 9,
    did: "Nothing yet: off season",
  },
  {
    q: "heat pump repair tacoma",
    vol: 880,
    was: null,
    now: null,
    did: "A page waits for your yes",
  },
  {
    q: "furnace repair lakewood",
    vol: 320,
    was: null,
    now: null,
    did: "A page waits for your yes",
  },
];

export const workDone = [
  { n: 4, what: "pages published" },
  { n: 6, what: "articles published" },
  { n: 11, what: "Google posts" },
  { n: 38, what: "review replies" },
  { n: 17, what: "website fixes" },
  { n: 23, what: "links added" },
];

export const connections = [
  {
    id: "gbp",
    name: "Google Business Profile",
    gives: "Posts, review replies and profile changes go out through it.",
    on: true,
  },
  {
    id: "site",
    name: "Your website (WordPress)",
    gives: "Pages and articles are published to harborheating.com.",
    on: true,
  },
  {
    id: "gsc",
    name: "Google Search Console",
    gives: "Shows which searches bring clicks, so a drop is caught early.",
    on: false,
  },
  {
    id: "fb",
    name: "Facebook and Instagram",
    gives: "The weekly post goes out there too.",
    on: false,
  },
] as const;
export type ConnectionId = (typeof connections)[number]["id"];
