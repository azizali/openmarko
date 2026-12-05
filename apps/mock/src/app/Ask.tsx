import { useEffect, useRef, useState } from "react";
import { Link } from "react-router";
import { ArrowUp, MessageCircle, X } from "lucide-react";
import { set } from "./store";

type Msg = {
  from: "you" | "app";
  text: string;
  link?: { to: string; label: string };
};

// What the mock can answer. Anything else gets the last one.
const answers: {
  q: string;
  a: string;
  link?: { to: string; label: string };
  track?: string;
}[] = [
  {
    q: "Why did calls go up?",
    a: "Calls rose from 50 to 64 in four weeks. The climb starts the week the heat pump page went out and continues after the duct cleaning page. I can't prove one caused the other, but both pages now show on page one.",
    link: { to: "/", label: "Open the Dashboard" },
  },
  {
    q: "Who is beating me on the map?",
    a: "Sound Comfort HVAC. They're in the map pack for 6 of your 7 keywords. They have 812 reviews to your 212 and list 6 categories to your 2. Two categories are ready for your yes.",
    link: { to: "/tracking/maps", label: "Open Google Maps" },
  },
  {
    q: "What should I approve first?",
    a: "The heat pump repair page. 880 people a month search for it, you have no page, and Sound Comfort added one this morning.",
    link: { to: "/approve/heat-pump-repair", label: "Read the page" },
  },
  {
    q: "Track boiler repair tacoma",
    a: "Done. “boiler repair tacoma” is tracked on Google search. Its first check runs tonight.",
    link: { to: "/tracking/search", label: "Open Google search" },
    track: "boiler repair tacoma",
  },
];
const fallback =
  "I can answer that once I'm connected to the real app. In this mock, try one of the questions below.";

/** The chat: a button at the corner of every page, opening a panel beside the work. */
export default function Ask() {
  const [open, setOpen] = useState(false);
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [text, setText] = useState("");
  const end = useRef<HTMLDivElement>(null);
  useEffect(() => {
    end.current?.scrollIntoView({ block: "end" });
  }, [msgs]);
  useEffect(() => {
    if (!open) return;
    const h = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, [open]);

  const send = (q: string) => {
    if (!q.trim()) return;
    const hit = answers.find(
      (x) => x.q.toLowerCase() === q.trim().toLowerCase(),
    );
    if (hit?.track)
      set((s) => ({
        tracked: {
          ...s.tracked,
          search: [
            ...s.tracked.search.filter((x) => x !== hit.track),
            hit.track!,
          ],
        },
      }));
    setMsgs((m) => [
      ...m,
      { from: "you", text: q.trim() },
      { from: "app", text: hit?.a ?? fallback, link: hit?.link },
    ]);
    setText("");
  };

  if (!open)
    return (
      <button
        onClick={() => setOpen(true)}
        className="fixed right-4 bottom-20 z-40 inline-flex h-12 items-center gap-2 rounded-full bg-ink px-5 text-[14px] font-medium text-on-ink shadow-float hover:opacity-90 lg:right-6 lg:bottom-6"
      >
        <MessageCircle size={18} aria-hidden />
        Ask
      </button>
    );

  return (
    <aside
      role="dialog"
      aria-label="Ask"
      className="anim-slide fixed inset-0 z-50 flex flex-col bg-surface shadow-float lg:inset-auto lg:top-4 lg:right-4 lg:bottom-4 lg:w-[400px] lg:rounded-xl lg:border lg:border-line"
    >
      <header className="flex h-14 shrink-0 items-center justify-between border-b border-line px-5">
        <p className="font-medium">Ask</p>
        <button
          onClick={() => setOpen(false)}
          aria-label="Close"
          className="grid size-9 place-items-center rounded-lg text-muted hover:bg-hover"
        >
          <X size={18} aria-hidden />
        </button>
      </header>

      <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-5 py-5">
        {msgs.length === 0 && (
          <p className="font-serif text-[22px] leading-tight">
            Ask anything about your business on Google.
          </p>
        )}
        {msgs.map((m, i) =>
          m.from === "you" ? (
            <p
              key={i}
              className="ml-auto w-fit max-w-[85%] rounded-2xl rounded-br-md bg-ink px-3.5 py-2 text-on-ink"
            >
              {m.text}
            </p>
          ) : (
            <div key={i} className="anim-fade max-w-[92%]">
              <p>{m.text}</p>
              {m.link && (
                <Link
                  to={m.link.to}
                  onClick={() => window.innerWidth < 1024 && setOpen(false)}
                  className="mt-2 inline-block text-[13px] font-medium underline underline-offset-4"
                >
                  {m.link.label}
                </Link>
              )}
            </div>
          ),
        )}
        <div ref={end} />
      </div>

      <div className="shrink-0 border-t border-line p-3">
        <div className="-mx-3 mb-2 flex gap-2 overflow-x-auto px-3 pb-1 [scrollbar-width:none]">
          {answers.map((x) => (
            <button
              key={x.q}
              onClick={() => send(x.q)}
              className="h-8 shrink-0 rounded-full border border-line px-3 text-[13px] text-muted hover:bg-hover hover:text-fg"
            >
              {x.q}
            </button>
          ))}
        </div>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            send(text);
          }}
          className="flex items-center gap-2 rounded-xl border border-line bg-bg px-3 focus-within:border-line-strong"
        >
          <label htmlFor="ask" className="sr-only">
            Your question
          </label>
          <input
            id="ask"
            autoFocus
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="Ask, or say what to track"
            className="h-11 min-w-0 flex-1 bg-transparent outline-none placeholder:text-subtle"
          />
          <button
            type="submit"
            aria-label="Send"
            disabled={!text.trim()}
            className="grid size-8 place-items-center rounded-lg bg-ink text-on-ink disabled:opacity-40"
          >
            <ArrowUp size={16} aria-hidden />
          </button>
        </form>
      </div>
    </aside>
  );
}
