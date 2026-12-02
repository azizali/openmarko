import { getState, set, type Msg, type WidgetId } from "./store";

type Answer = { text: string; widget?: WidgetId };

// The mock answers these questions; anything else gets a pointer back to them.
const answers: Record<string, Answer> = {
  "Why is Bright Smile ahead of me?": {
    text: "Three things: 4x the reviews, 3 more categories, and pages for each service. Two of the fixes are drafted.",
    widget: "gaps",
  },
  "What should I do this week?": {
    text: "Approve these three. Together they cover your biggest gaps.",
    widget: "week",
  },
  "How am I doing on Maps?": {
    text: "You're in the top 3 for 38% of your area, up from 24% in October. Bright Smile is at 57%.",
    widget: "trend",
  },
  "Write a Google post about Invisalign": {
    text: "Here's a draft for Thursday. Invisalign is your third most searched service.",
    widget: "post",
  },
  "Does ChatGPT recommend me?": {
    text: "3 of 12 answers name you. They lean on Healthgrades and Yelp, where you're missing or thin.",
    widget: "ai",
  },
  "What am I missing?": {
    text: "Connect these two to see the searches that bring clicks and the calls they turn into.",
    widget: "connect",
  },
};

export const samples: Record<string, string[]> = {
  insights: ["What should I do this week?", "Why is Bright Smile ahead of me?", "Does ChatGPT recommend me?"],
  competitors: ["Why is Bright Smile ahead of me?", "How am I doing on Maps?", "Does ChatGPT recommend me?"],
  content: ["Write a Google post about Invisalign", "What should I do this week?", "How am I doing on Maps?"],
  autopilot: ["What should I do this week?", "What am I missing?", "Write a Google post about Invisalign"],
  connections: ["What am I missing?", "How am I doing on Maps?", "What should I do this week?"],
};

let seq = Date.now();

export function ask(question: string) {
  const you: Msg = { id: ++seq, from: "you", text: question };
  const pendingId = ++seq;
  set((s) => ({ messages: [...s.messages, you, { id: pendingId, from: "ai", text: "", pending: true }], chatOpen: true }));
  const a = answers[question] ?? {
    text: "In this mock I can answer the suggested questions. Try one of them.",
  };
  window.setTimeout(() => {
    const msgs = getState().messages.map((m) => (m.id === pendingId ? { ...m, ...a, pending: false } : m));
    set({ messages: msgs });
  }, 900);
}
