// Opening hours as a member may set them: the usual week, and one-off dates (holidays). Google replaces what it has
// with the whole list it's given, so a mistake here is published as it stands; every rule below keeps a list that
// would mislead customers (overlapping, backwards or past times) from going out.

import { invalid } from "@app/kernel";
import { weekdays, type OpenPeriod, type SpecialDay } from "@app/integrations";

const TIME = /^(?:[01]\d|2[0-3]):[0-5]\d$/;
const minutes = (hhmm: string) => {
  const [h, m] = hhmm.split(":").map(Number);
  return h! * 60 + m!;
};
/** A close at the very end of the day is "24:00"; any other close is a time of day. */
const validClose = (t: string) => t === "24:00" || TIME.test(t);

/**
 * Checks the usual week: every period is one day, opens before it closes, and none overlaps another that day.
 * Opening past midnight is set on Google, not here: a period that closes on another day is refused.
 * Returns the periods in week order.
 */
export function checkHours(hours: OpenPeriod[]): OpenPeriod[] {
  for (const p of hours) {
    if (!weekdays.includes(p.day)) throw invalid("That isn't a day of the week.");
    if (p.closeDay !== p.day) throw invalid("Hours that run past midnight can only be set on Google.");
    if (!TIME.test(p.open) || !validClose(p.close)) throw invalid("Times are written as HH:MM, like 09:00.");
    if (minutes(p.open) >= minutes(p.close)) throw invalid(`On ${dayName(p.day)}, opening must be before closing.`);
  }
  const sorted = hours.toSorted((a, b) => weekdays.indexOf(a.day) - weekdays.indexOf(b.day) || minutes(a.open) - minutes(b.open));
  for (let i = 1; i < sorted.length; i++) {
    const [a, b] = [sorted[i - 1]!, sorted[i]!];
    if (a.day === b.day && minutes(b.open) < minutes(a.close)) throw invalid(`On ${dayName(a.day)}, two periods overlap.`);
  }
  return sorted;
}

const MAX_SPECIAL_DAYS = 100;

/** Checks one-off dates: real dates from `today` on, each once, and open ones with sensible times. Returns them by date. */
export function checkSpecialHours(days: SpecialDay[], today: string): SpecialDay[] {
  if (days.length > MAX_SPECIAL_DAYS) throw invalid(`Google keeps up to ${MAX_SPECIAL_DAYS} special dates.`);
  const seen = new Set<string>();
  for (const d of days) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(d.date) || new Date(`${d.date}T00:00:00Z`).toISOString().slice(0, 10) !== d.date)
      throw invalid(`${d.date} isn't a date.`);
    if (d.date < today) throw invalid(`${d.date} has passed.`);
    if (seen.has(d.date)) throw invalid(`${d.date} is listed twice.`);
    seen.add(d.date);
    if (d.closed) continue;
    if (!d.open || !d.close || !TIME.test(d.open) || !validClose(d.close))
      throw invalid(`Set when it opens and closes on ${d.date}, or mark it closed.`);
    if (minutes(d.open) >= minutes(d.close)) throw invalid(`On ${d.date}, opening must be before closing.`);
  }
  return [...days]
    .sort((a, b) => a.date.localeCompare(b.date))
    .map((d) => (d.closed ? { date: d.date, closed: true, open: null, close: null } : d));
}

const dayName = (d: string) => d.charAt(0) + d.slice(1).toLowerCase();
