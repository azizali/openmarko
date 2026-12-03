// The proof beside a done to-do: whether the change landed, and what the numbers did since. Pure: the readings
// come from proof-history.ts. A ranking can't be pinned on one change, so the proof never says "because":
//   - `confirmed` is what can be known: the next audit or crawl looked for the fix, or the app made the change on Google.
//   - an `own` measure is a number the to-do names itself (the keyword a link is for, a newly tracked keyword).
//   - a `shared` measure is the check the to-do should move, from the last reading before it was done to the newest
//     after, with how many other changes were made in between: they share the result, none is given the credit.
// Only what was read on both sides is compared, so a keyword added in between never shows as a gain. Calls and
// clicks are one number for the whole Location and stay on the dashboard, never beside one to-do.

import { issueOf } from "../audit/issues";
import { pathOf } from "../key-pages/logic";
import type { Helps, TodoKind } from "./kinds";

/** A reading sooner than this after the change is "early": Google has hardly had time to take it in. */
export const EARLY_DAYS = 7;
const DAY_MS = 86_400_000;
/** Google's first page. */
const FIRST_PAGE = 10;

export type History = {
  /** Map grids of active keywords searched on Google Maps. */
  scans: { keywordId: string; at: Date; top3: number; spots: number }[];
  /** Google searches of active keywords searched there. `position` null: not found. */
  serps: { keywordId: string; at: Date; position: number | null }[];
  /** AI answers to active questions, one per question and assistant. */
  answers: { questionId: string; engine: string; at: Date; named: boolean }[];
  /** Site audits, with the count of each kind of issue found and the links found to the pages links were asked for. */
  audits: {
    at: Date;
    issues: Record<string, number>;
    links: { from: string; to: string }[];
  }[];
  keywords: { id: string; term: string }[];
  questions: { id: string; text: string }[];
  /** Every to-do applied in the period, with the checks it should move. */
  applied: { id: string; helps: Helps[]; at: Date }[];
};

export type DoneTodo = {
  id: string;
  kind: TodoKind;
  payload: Record<string, unknown>;
  helps: Helps[];
  decidedAt: Date;
};

export type Confirmed = {
  /** `yes`, `partly`, `no`: what a later audit found. `live`: the app made it on Google. `waiting`: no audit since. `unchecked`: nothing can look. */
  state: "yes" | "partly" | "no" | "live" | "waiting" | "unchecked";
  text: string;
};

export type Measure = {
  scope: "own" | "shared";
  label: string;
  /** `percent` of the area, a `count` out of `total`, or a `position` on Google (null: not found). */
  unit: "percent" | "count" | "position";
  before: number | null;
  now: number | null;
  total: number | null;
  /** `waiting`: nothing read since. `first`: nothing read before. `early`: read within a week of the change. */
  state: "waiting" | "first" | "early" | "read";
  /** Null unless both sides were read. */
  direction: "better" | "worse" | "same" | null;
  readAt: Date | null;
  /** Other changes made between the two readings that should move the same check. */
  sharedWith: number;
};

export type Proof = { confirmed: Confirmed; measures: Measure[] };

const day = (d: Date) =>
  d.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  });
const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();
const newest = <T extends { at: Date }>(rows: T[]): T | null => rows.reduce<T | null>((n, r) => (!n || n.at < r.at ? r : n), null);

/** Per key, the newest reading up to `when` and the newest after it. */
function sides<T extends { at: Date }>(rows: T[], key: (r: T) => string, when: Date) {
  const before = new Map<string, T>();
  const after = new Map<string, T>();
  for (const r of rows) {
    const side = r.at.getTime() <= when.getTime() ? before : after;
    const held = side.get(key(r));
    if (!held || held.at < r.at) side.set(key(r), r);
  }
  return { before, after };
}

function directionOf(before: number, now: number, better: "higher" | "lower"): Measure["direction"] {
  if (before === now) return "same";
  return now > before === (better === "higher") ? "better" : "worse";
}

const stateOf = (when: Date, readAt: Date): Measure["state"] =>
  readAt.getTime() - when.getTime() < EARLY_DAYS * DAY_MS ? "early" : "read";

type Check<T> = {
  label: string;
  unit: "percent" | "count";
  rows: T[];
  key: (r: T) => string;
  /** The figure over a set of readings, one per key. */
  value: (rows: T[]) => number;
};

/** The check a to-do should move, before and since: null when nothing was read before it, so there's nothing to compare. */
function shared<T extends { at: Date }>(todo: DoneTodo, check: Helps, c: Check<T>, h: History, now: Date): Measure | null {
  const { before, after } = sides(c.rows, c.key, todo.decidedAt);
  if (!before.size) return null;
  const both = [...after.keys()].filter((k) => before.has(k));
  const was = both.length ? both.map((k) => before.get(k)!) : [...before.values()];
  const is = both.map((k) => after.get(k)!);
  const from = newest(was)!.at;
  const readAt = newest(is)?.at ?? null;
  const until = readAt ?? now;
  const a = c.value(was);
  const b = is.length ? c.value(is) : null;
  return {
    scope: "shared",
    label: c.label,
    unit: c.unit,
    before: a,
    now: b,
    total: c.unit === "count" ? was.length : null,
    state: readAt ? stateOf(todo.decidedAt, readAt) : "waiting",
    direction: b === null ? null : directionOf(a, b, "higher"),
    readAt,
    sharedWith: h.applied.filter((x) => x.id !== todo.id && x.helps.includes(check) && x.at > from && x.at <= until).length,
  };
}

const share = (rows: History["scans"]) => {
  const spots = rows.reduce((n, r) => n + r.spots, 0);
  return spots ? Math.round((rows.reduce((n, r) => n + r.top3, 0) / spots) * 100) : 0;
};

function sharedFor(todo: DoneTodo, check: Helps, h: History, now: Date): Measure | null {
  if (check === "maps")
    return shared(
      todo,
      check,
      {
        label: "Area in Google Maps' top 3",
        unit: "percent",
        rows: h.scans,
        key: (r) => r.keywordId,
        value: share,
      },
      h,
      now,
    );
  if (check === "keywords")
    return shared(
      todo,
      check,
      {
        label: "Keywords on Google's first page",
        unit: "count",
        rows: h.serps,
        key: (r) => r.keywordId,
        value: (rows) => rows.filter((r) => r.position !== null && r.position <= FIRST_PAGE).length,
      },
      h,
      now,
    );
  return shared(
    todo,
    check,
    {
      label: "AI answers that name you",
      unit: "count",
      rows: h.answers,
      key: (r) => `${r.questionId}:${r.engine}`,
      value: (rows) => rows.filter((r) => r.named).length,
    },
    h,
    now,
  );
}

/** One keyword's Google position, before and since. Null when it was never read. */
function positionOf(todo: DoneTodo, keywordId: string, term: string, h: History): Measure | null {
  const { before, after } = sides(
    h.serps.filter((s) => s.keywordId === keywordId),
    () => "",
    todo.decidedAt,
  );
  const was = before.get("");
  const is = after.get("");
  if (!was && !is) return null;
  // Not found counts as worse than any position.
  const rank = (p: number | null) => p ?? Number.MAX_SAFE_INTEGER;
  return {
    scope: "own",
    label: `"${term}" on Google search`,
    unit: "position",
    before: was?.position ?? null,
    now: is?.position ?? null,
    total: null,
    state: !is ? "waiting" : !was ? "first" : stateOf(todo.decidedAt, is.at),
    direction: was && is ? directionOf(rank(was.position), rank(is.position), "lower") : null,
    readAt: is?.at ?? null,
    sharedWith: 0,
  };
}

/** A first reading: there is no before to set it against. */
const first = (label: string, unit: Measure["unit"], now: number | null, total: number | null, readAt: Date): Measure => ({
  scope: "own",
  label,
  unit,
  before: null,
  now,
  total,
  state: "first",
  direction: null,
  readAt,
  sharedWith: 0,
});

const live = (text: string): Confirmed => ({ state: "live", text });
const unchecked: Confirmed = {
  state: "unchecked",
  text: "Marked done by hand. Nothing can check this one from here.",
};

/** What the first audit after the fix found of its issue. */
function fixConfirmed(todo: DoneTodo, h: History): Confirmed {
  const audit = newest(h.audits.filter((a) => a.at > todo.decidedAt));
  if (!audit)
    return {
      state: "waiting",
      text: "Marked done. The next site audit checks it.",
    };
  const { code, count: was } = todo.payload as { code: string; count: number };
  const left = audit.issues[code] ?? 0;
  const unit = issueOf(code)?.per === "page" ? (n: number) => `${n} ${n === 1 ? "page" : "pages"}` : (n: number) => String(n);
  if (!left)
    return {
      state: "yes",
      text: `Fixed: the audit of ${day(audit.at)} no longer finds it (it was ${unit(was)}).`,
    };
  if (left < was)
    return {
      state: "partly",
      text: `Partly fixed: the audit of ${day(audit.at)} still finds ${unit(left)}, down from ${was}.`,
    };
  return {
    state: "no",
    text: `Not fixed yet: the audit of ${day(audit.at)} still finds ${unit(left)}.`,
  };
}

/** Whether the first crawl after the links were added found them. */
function linkConfirmed(todo: DoneTodo, h: History): Confirmed {
  const audit = newest(h.audits.filter((a) => a.at > todo.decidedAt));
  if (!audit)
    return {
      state: "waiting",
      text: "Marked done. The next site audit looks for the links.",
    };
  const { to, from } = todo.payload as { to: string; from: { url: string }[] };
  const linking = new Set(audit.links.filter((l) => pathOf(l.to) === pathOf(to)).map((l) => pathOf(l.from)));
  const found = from.filter((f) => linking.has(pathOf(f.url))).length;
  const pages = `${from.length} ${from.length === 1 ? "page" : "pages"}`;
  if (found === from.length)
    return {
      state: "yes",
      text: `Found: the crawl of ${day(audit.at)} sees the link on ${from.length === 1 ? "the page" : `all ${pages}`}.`,
    };
  if (found)
    return {
      state: "partly",
      text: `The crawl of ${day(audit.at)} sees the link on ${found} of ${pages}.`,
    };
  return {
    state: "no",
    text: `Not found yet: the crawl of ${day(audit.at)} doesn't see the link.`,
  };
}

/** The proof for one done to-do. `now` only bounds the window other changes are counted in while nothing is read yet. */
export function proofOf(todo: DoneTodo, h: History, now = new Date()): Proof {
  const sharedMeasures = (check: Helps | undefined) => {
    const m = check ? sharedFor(todo, check, h, now) : null;
    return m ? [m] : [];
  };
  switch (todo.kind) {
    case "track_keyword": {
      const k = h.keywords.find((x) => same(x.term, (todo.payload as { term: string }).term));
      const serp = k ? newest(h.serps.filter((s) => s.keywordId === k.id && s.at > todo.decidedAt)) : null;
      const scan = k ? newest(h.scans.filter((s) => s.keywordId === k.id && s.at > todo.decidedAt)) : null;
      return {
        confirmed: live(serp || scan ? "Being tracked." : "Being tracked. Its first reading comes with the next check."),
        measures: [
          ...(scan ? [first("Area in Google Maps' top 3", "percent", share([scan]), null, scan.at)] : []),
          ...(serp ? [first("On Google search", "position", serp.position, null, serp.at)] : []),
        ],
      };
    }
    case "track_question": {
      const q = h.questions.find((x) => same(x.text, (todo.payload as { text: string }).text));
      const answers = q
        ? [
            ...sides(
              h.answers.filter((a) => a.questionId === q.id),
              (a) => a.engine,
              todo.decidedAt,
            ).after.values(),
          ]
        : [];
      return {
        confirmed: live(answers.length ? "Being asked." : "Being asked. Its first answers come with the next check."),
        measures: answers.length
          ? [first("AI assistants that name you", "count", answers.filter((a) => a.named).length, answers.length, newest(answers)!.at)]
          : [],
      };
    }
    case "profile_change":
      return {
        confirmed: live("Live on your Google profile."),
        measures: sharedMeasures("maps"),
      };
    case "post":
      return {
        confirmed: live("Posted on your Google profile."),
        measures: sharedMeasures("maps"),
      };
    case "site_fix":
      return {
        confirmed: fixConfirmed(todo, h),
        measures: sharedMeasures(todo.helps[0]),
      };
    case "add_link": {
      const { keyword } = todo.payload as { keyword: string };
      const k = h.keywords.find((x) => same(x.term, keyword));
      const own = k ? positionOf(todo, k.id, k.term, h) : null;
      // The keyword the link is for says more than every keyword together; without it, the check as a whole.
      return {
        confirmed: linkConfirmed(todo, h),
        measures: own ? [own] : sharedMeasures("keywords"),
      };
    }
    case "listing":
      return { confirmed: unchecked, measures: sharedMeasures("ai") };
    case "review_replies":
      return { confirmed: unchecked, measures: sharedMeasures("maps") };
  }
}
