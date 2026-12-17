import { business, facts } from "./data";
import type { PieceType } from "./pieces";
import type { ContentDefaults, Knowledge, OwnPiece } from "./store";

// What stands behind "Write it for me" and the checks beside a draft. The drafts are canned (the product would ask a
// model, with the company's knowledge in hand); the checks are real and run on whatever is typed.

export const voices: Record<Knowledge["voice"], { label: string; sample: string }> = {
  friendly: {
    label: "Friendly",
    sample: "Furnace acting up? We'll come take a look today.",
  },
  plain: {
    label: "Straight to the point",
    sample: "Furnace repair in Tacoma. Same day when you call before noon.",
  },
  expert: {
    label: "The expert",
    sample: "A furnace that turns on and off every few minutes usually has a dirty flame sensor.",
  },
};

const price = "A diagnosis is $89, and that comes off the bill if we do the repair.";
const call = `Call ${business.phone}.`;

/** A draft written from what the company told us, in its voice. */
export function draft(type: PieceType, about: string, k: Knowledge): { title: string; text: string; from: string[] } {
  const t = about.trim();
  const from = [...(k.notes.length ? ["your notes"] : []), ...k.files.slice(0, 1), "your website", "your Google profile"];
  if (type === "social") {
    const lead = t || "Furnace acting up";
    const text = {
      friendly: `${lead}? We'll come take a look today. ${price} ${call}`,
      plain: `${lead}. Same day when you call before noon. Diagnosis $89, taken off any repair. ${business.phone}`,
      expert: `${lead}: most of the time the cause is small when it's caught early. We find it, show you, and give you a price before any work starts. ${price} ${call}`,
    }[k.voice];
    return { title: "", text, from };
  }
  if (type === "blog") {
    const title = t || "5 signs your furnace needs a repair before winter";
    return {
      title,
      from,
      text: `Most furnaces tell you something is wrong weeks before they stop. Here is what we see most often on calls around Tacoma.\n\nStrange noises. A bang when it starts is usually dirty burners. A squeal is a worn belt or bearing.\n\nA yellow pilot light. It should be blue. Yellow means it isn't burning clean, and that's one to call about the same day.\n\nRooms that never warm up. Often a clogged filter or leaking ducts, not the furnace itself.\n\nA higher gas bill for the same weather.\n\nTurning on and off every few minutes. Usually a dirty flame sensor, a 20-minute fix.\n\n${price} ${call}`,
    };
  }
  if (type === "service") {
    const title = t || "Furnace tune-up";
    return {
      title,
      from,
      text: `A yearly tune-up keeps your furnace safe and stops most winter breakdowns before they happen.\n\nWhat we do: clean the burners, check the heat exchanger for cracks, test the safety controls, and change the filter. It takes about an hour.\n\nWe've been doing this in Tacoma since 2009, and the same people who answer the phone come to your door.\n\n${call}`,
    };
  }
  const town = facts.areas.find((a) => t.includes(a)) ?? "Fircrest";
  return {
    title: t || `Furnace repair in ${town}`,
    from,
    text: `Furnace stopped in ${town}? We're in ${town} most days and can usually be at your door the same day when you call before noon.\n\n${price}\n\nFamily owned, in Tacoma since 2009.\n\n${call}`,
  };
}

/** How long a post can be on each platform. */
export const limits: Record<string, number> = {
  "Google profile": 1500,
  Facebook: 63206,
  Instagram: 2200,
};

/** Phrases that read like an advert or a machine. */
const tells = [
  "in today's",
  "whether you're",
  "we've got you covered",
  "game-changer",
  "game changer",
  "delve",
  "take it to the next level",
  "one-stop shop",
  "don't hesitate",
  "state-of-the-art",
];

export const hashtags = "#tacoma #hvac #furnacerepair";

/** What a platform shows: its own wording if the author changed it, and hashtags on Instagram when they're on. */
export function wording(p: Pick<OwnPiece, "text" | "per">, platform: string, d: ContentDefaults) {
  const text = p.per?.[platform] ?? p.text;
  return platform === "Instagram" && d.hashtags && text.trim() && !text.includes("#") ? `${text.trim()}\n\n${hashtags}` : text;
}

export type Check = {
  /** ok: fine. fix: worth a look. must: it can't go out like this. */
  state: "ok" | "fix" | "must";
  text: string;
};

export function checks(p: Pick<OwnPiece, "type" | "title" | "text" | "on" | "image" | "per">, k: Knowledge, d: ContentDefaults): Check[] {
  const out: Check[] = [];
  const social = p.type === "social";
  const text = `${p.title} ${p.text}`.toLowerCase();
  if (!p.text.trim()) return [{ state: "must", text: "Nothing is written yet" }];
  if (!social && !p.title.trim()) out.push({ state: "must", text: "It needs a title" });
  if (social && !p.on.length) out.push({ state: "must", text: "Tick where it goes" });
  if (social)
    for (const on of p.on) {
      const n = wording(p, on, d).length;
      if (n > limits[on])
        out.push({
          state: "must",
          text: `Too long for ${on}: ${n.toLocaleString("en-US")} of ${limits[on].toLocaleString("en-US")} characters`,
        });
    }
  if (social && p.on.includes("Instagram") && !p.image) out.push({ state: "must", text: "Instagram needs a photo" });
  if (!social && p.title.length > 60)
    out.push({
      state: "fix",
      text: `Google will cut the title short: ${p.title.length} of 60 characters`,
    });

  const banned = k.avoid.filter((w) => text.includes(w.toLowerCase()));
  for (const w of banned) out.push({ state: "fix", text: `Says “${w}”, a word you never use` });
  const advert = tells.filter((w) => text.includes(w));
  for (const w of advert) out.push({ state: "fix", text: `“${w}” reads like an advert` });
  if ((p.text.match(/!/g) ?? []).length > 1) out.push({ state: "fix", text: "More than one exclamation mark" });
  if (!banned.length && !advert.length) out.push({ state: "ok", text: "Sounds like a person wrote it" });

  out.push(
    /\(\d{3}\)|\bcall\b|\bbook\b|\bvisit\b|https?:|\.com/i.test(p.text)
      ? { state: "ok", text: "Says how to reach you" }
      : { state: "fix", text: "Doesn't say how to reach you" },
  );
  out.push(
    facts.areas.some((a) => text.includes(a.toLowerCase()))
      ? { state: "ok", text: "Names a town you serve" }
      : { state: "fix", text: "Names no town you serve" },
  );
  if (social && !p.on.includes("Instagram")) out.push(p.image ? { state: "ok", text: "Has a photo" } : { state: "fix", text: "No photo" });
  return out;
}
