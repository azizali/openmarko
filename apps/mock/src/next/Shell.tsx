import { useEffect, useRef, useState } from "react";
import { NavLink, Outlet, useLocation } from "react-router";
import { ArrowUp, CalendarDays, LayoutGrid, Plug, Sparkles, Users, X, Zap } from "lucide-react";
import { cn } from "../components/ui";
import { LogoMark } from "../components/Logo";
import { ask, samples } from "./chat";
import { business } from "./data";
import { set, useStore } from "./store";
import { Widget } from "./widgets";

const nav = [
  { to: "/next", label: "Insights", icon: LayoutGrid, end: true },
  { to: "/next/competitors", label: "Competitors", icon: Users },
  { to: "/next/content", label: "Content", icon: CalendarDays },
  { to: "/next/autopilot", label: "Autopilot", icon: Zap },
  { to: "/next/connections", label: "Connections", icon: Plug },
];

const pageOf = (path: string) => path.split("/")[2] || "insights";

function Chat({ onClose }: { onClose?: () => void }) {
  const { messages } = useStore();
  const page = pageOf(useLocation().pathname);
  const [text, setText] = useState("");
  const end = useRef<HTMLDivElement>(null);
  useEffect(() => {
    end.current?.scrollIntoView({ block: "end" });
  }, [messages]);
  const send = (q: string) => {
    if (!q.trim()) return;
    ask(q.trim());
    setText("");
  };
  const chips = samples[page] ?? samples.insights;

  return (
    <div className="flex h-full flex-col bg-surface">
      <header className="flex h-14 shrink-0 items-center justify-between gap-2 border-b border-line px-4">
        <p className="flex items-center gap-2 font-medium">
          <span className="grid size-7 place-items-center rounded-full bg-hover text-fg">
            <Sparkles size={14} aria-hidden />
          </span>
          Ask Marko
        </p>
        <div className="flex items-center gap-1">
          {messages.length > 0 && (
            <button
              onClick={() => set({ messages: [] })}
              className="rounded-md px-2 py-1 text-[12.5px] text-muted hover:bg-hover hover:text-fg"
            >
              Clear
            </button>
          )}
          {onClose && (
            <button
              onClick={onClose}
              aria-label="Close chat"
              className="grid size-8 place-items-center rounded-lg text-muted hover:bg-hover"
            >
              <X size={18} />
            </button>
          )}
        </div>
      </header>

      <div className="min-h-0 flex-1 overflow-y-auto px-4 py-4">
        {messages.length === 0 ? (
          <div className="pt-6">
            <p className="font-serif text-[22px] leading-tight">What do you want to know about {business.name}?</p>
            <div className="mt-5 flex flex-col items-start gap-2">
              {chips.map((q) => (
                <button
                  key={q}
                  onClick={() => send(q)}
                  className="rounded-xl border border-line bg-bg px-3 py-2 text-left text-[13.5px] hover:border-line-strong hover:bg-hover"
                >
                  {q}
                </button>
              ))}
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            {messages.map((m) =>
              m.from === "you" ? (
                <p
                  key={m.id}
                  className="anim-fade ml-auto w-fit max-w-[85%] rounded-2xl rounded-br-md bg-ink px-3 py-2 text-[13.5px] text-on-ink"
                >
                  {m.text}
                </p>
              ) : m.pending ? (
                <p key={m.id} className="flex gap-1 py-2" aria-label="Marko is thinking">
                  {[0, 1, 2].map((i) => (
                    <span key={i} className="size-1.5 animate-bounce rounded-full bg-subtle" style={{ animationDelay: `${i * 120}ms` }} />
                  ))}
                </p>
              ) : (
                <div key={m.id} className="anim-fade">
                  <p className="text-[13.5px]">{m.text}</p>
                  {m.widget && <Widget id={m.widget} />}
                </div>
              ),
            )}
            <div ref={end} />
          </div>
        )}
      </div>

      <div className="shrink-0 border-t border-line p-3">
        {messages.length > 0 && (
          <div className="-mx-3 mb-2 flex gap-2 overflow-x-auto px-3 pb-1 [scrollbar-width:none]">
            {chips.map((q) => (
              <button
                key={q}
                onClick={() => send(q)}
                className="shrink-0 rounded-full border border-line px-3 py-1 text-[12.5px] text-muted hover:bg-hover hover:text-fg"
              >
                {q}
              </button>
            ))}
          </div>
        )}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            send(text);
          }}
          className="flex items-center gap-2 rounded-xl border border-line bg-bg px-3 focus-within:border-line-strong"
        >
          <label htmlFor="ask" className="sr-only">
            Ask Marko
          </label>
          <input
            id="ask"
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="Ask about rankings, rivals, content"
            className="h-11 min-w-0 flex-1 bg-transparent text-[14px] outline-none placeholder:text-subtle"
          />
          <button
            type="submit"
            aria-label="Send"
            className="grid size-8 place-items-center rounded-lg bg-ink text-on-ink disabled:opacity-40"
            disabled={!text.trim()}
          >
            <ArrowUp size={16} />
          </button>
        </form>
      </div>
    </div>
  );
}

export default function Shell() {
  const { chatOpen } = useStore();
  const { pathname } = useLocation();
  const main = useRef<HTMLElement>(null);
  useEffect(() => {
    main.current?.scrollTo(0, 0);
  }, [pathname]);

  return (
    <div className="flex h-dvh overflow-hidden bg-bg">
      {/* Desktop: the menu on the left. */}
      <aside className="hidden w-16 shrink-0 flex-col border-r border-line bg-sidebar lg:flex xl:w-56">
        <div className="flex h-14 items-center gap-2 px-5">
          <LogoMark size={22} />
          <span className="hidden truncate font-medium xl:block">{business.name}</span>
        </div>
        <nav className="flex flex-col gap-0.5 px-2.5 py-2">
          {nav.map((n) => (
            <NavLink
              key={n.to}
              to={n.to}
              end={n.end}
              title={n.label}
              className={({ isActive }) =>
                cn(
                  "flex h-9 items-center gap-2.5 rounded-lg px-2.5 text-[13.5px] text-muted hover:bg-hover hover:text-fg",
                  isActive && "bg-active font-medium text-fg",
                )
              }
            >
              <n.icon size={17} className="shrink-0" aria-hidden />
              <span className="sr-only xl:not-sr-only">{n.label}</span>
            </NavLink>
          ))}
        </nav>
      </aside>

      <main ref={main} className="min-w-0 flex-1 overflow-y-auto pb-20 lg:pb-0">
        {/* Phone: the business name on top. */}
        <div className="sticky top-0 z-20 flex h-14 items-center gap-2 border-b border-line bg-bg/90 px-4 backdrop-blur lg:hidden">
          <LogoMark size={20} />
          <span className="truncate font-medium">{business.name}</span>
        </div>
        <Outlet />
      </main>

      {/* Desktop: the chat, always open on the right. */}
      <aside className="hidden w-[360px] shrink-0 border-l border-line lg:block xl:w-[400px]">
        <Chat />
      </aside>

      {/* Phone: the chat as a full screen sheet. */}
      {chatOpen && (
        <div className="anim-fade fixed inset-0 z-50 lg:hidden" role="dialog" aria-label="Ask Marko">
          <Chat onClose={() => set({ chatOpen: false })} />
        </div>
      )}

      {/* Phone: tabs at the bottom, with Ask always one tap away. */}
      <nav className="fixed inset-x-0 bottom-0 z-40 grid h-16 grid-cols-5 border-t border-line bg-surface pb-[env(safe-area-inset-bottom)] lg:hidden">
        {nav.slice(0, 2).map((n) => (
          <Tab key={n.to} {...n} />
        ))}
        <button
          onClick={() => set({ chatOpen: true })}
          className="flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium text-fg"
        >
          <span className="grid size-9 place-items-center rounded-full bg-ink text-on-ink">
            <Sparkles size={17} aria-hidden />
          </span>
          Ask
        </button>
        {nav.slice(2, 4).map((n) => (
          <Tab key={n.to} {...n} />
        ))}
      </nav>
    </div>
  );
}

function Tab({ to, label, icon: Icon, end }: (typeof nav)[number]) {
  return (
    <NavLink
      to={to}
      end={end}
      className={({ isActive }) =>
        cn("flex flex-col items-center justify-center gap-1 text-[11px] text-muted", isActive && "font-medium text-fg")
      }
    >
      <Icon size={19} aria-hidden />
      {label}
    </NavLink>
  );
}
