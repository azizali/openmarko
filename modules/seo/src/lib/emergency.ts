// Emergency work: whether a business takes it, and which words say so. Only its owner knows, so it is asked at Setup
// and kept on the Location (`takesEmergencies`, changeable in Settings); nothing here guesses it from the profile.
// A yes lets the emergency play suggest, and turns emergency searches and services into suggestions elsewhere. A no,
// or no answer yet, keeps every one of them out, so a business that doesn't do the work is never told to claim it.

/** A search by someone who needs it now: "emergency", "urgent", "24/7", "same day", "after hours", "open now", "tonight". */
export const EMERGENCY = /\b(emergency|urgent|24\/7|24 ?hours?|24 ?hr|same[- ]day|after[- ]hours?|open now|tonight)\b/i;

/** Whether the owner said the business takes emergency or same-day work. Unanswered is not a yes. */
export const takesEmergencies = (l: { takesEmergencies: boolean | null }): boolean => l.takesEmergencies === true;

/** Keeps what a business that doesn't take emergency work may be offered: nothing worded for it. */
export const unlessEmergency = <T>(l: { takesEmergencies: boolean | null }, items: T[], text: (item: T) => string): T[] =>
  takesEmergencies(l) ? items : items.filter((x) => !EMERGENCY.test(text(x)));
