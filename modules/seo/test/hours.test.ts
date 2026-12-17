// Opening hours a member sets are checked before they go to Google: it replaces what it has with the list it's given.

import { describe, expect, test } from "bun:test";
import type { OpenPeriod } from "@app/integrations";
import { checkHours, checkSpecialHours } from "../src/profile/hours";

const p = (day: OpenPeriod["day"], open: string, close: string, closeDay = day): OpenPeriod => ({ day, open, close, closeDay });

describe("the usual week", () => {
  test("is returned in week order, and a lunch break is two periods", () => {
    const week = checkHours([p("TUESDAY", "13:00", "17:00"), p("MONDAY", "09:00", "17:00"), p("TUESDAY", "08:00", "12:00")]);
    expect(week.map((x) => `${x.day} ${x.open}`)).toEqual(["MONDAY 09:00", "TUESDAY 08:00", "TUESDAY 13:00"]);
  });

  test("an empty week is allowed: it clears the hours", () => {
    expect(checkHours([])).toEqual([]);
  });

  test("midnight is 24:00, and only as a closing time", () => {
    expect(checkHours([p("FRIDAY", "18:00", "24:00")])).toHaveLength(1);
    expect(() => checkHours([p("FRIDAY", "24:00", "24:00")])).toThrow(/HH:MM/);
  });

  test("refuses backwards, overlapping, malformed and past-midnight periods", () => {
    expect(() => checkHours([p("MONDAY", "17:00", "09:00")])).toThrow(/before closing/);
    expect(() => checkHours([p("MONDAY", "09:00", "09:00")])).toThrow(/before closing/);
    expect(() => checkHours([p("MONDAY", "09:00", "13:00"), p("MONDAY", "12:00", "17:00")])).toThrow(/overlap/);
    expect(() => checkHours([p("MONDAY", "9am", "17:00")])).toThrow(/HH:MM/);
    expect(() => checkHours([p("MONDAY", "09:60", "17:00")])).toThrow(/HH:MM/);
    expect(() => checkHours([p("FRIDAY", "18:00", "02:00", "SATURDAY")])).toThrow(/past midnight/);
  });

  test("periods that touch don't overlap", () => {
    expect(checkHours([p("MONDAY", "09:00", "12:00"), p("MONDAY", "12:00", "17:00")])).toHaveLength(2);
  });
});

describe("one-off dates", () => {
  const today = "2026-12-01";
  const closed = (date: string) => ({ date, closed: true, open: null, close: null });

  test("are returned by date; a closed one carries no times", () => {
    const out = checkSpecialHours(
      [
        { date: "2026-12-25", closed: true, open: "09:00", close: "10:00" },
        { date: "2026-12-24", closed: false, open: "09:00", close: "13:00" },
      ],
      today,
    );
    expect(out).toEqual([{ date: "2026-12-24", closed: false, open: "09:00", close: "13:00" }, closed("2026-12-25")]);
  });

  test("today counts; yesterday, an impossible date and a repeat are refused", () => {
    expect(checkSpecialHours([closed("2026-12-01")], today)).toHaveLength(1);
    expect(() => checkSpecialHours([closed("2026-11-30")], today)).toThrow(/passed/);
    expect(() => checkSpecialHours([closed("2026-02-30")], today)).toThrow(/isn't a date/);
    expect(() => checkSpecialHours([closed("2026-12-25"), closed("2026-12-25")], today)).toThrow(/twice/);
  });

  test("an open date needs times that run forwards", () => {
    expect(() => checkSpecialHours([{ date: "2026-12-24", closed: false, open: null, close: null }], today)).toThrow(/when it opens/);
    expect(() => checkSpecialHours([{ date: "2026-12-24", closed: false, open: "13:00", close: "09:00" }], today)).toThrow(
      /before closing/,
    );
  });
});
