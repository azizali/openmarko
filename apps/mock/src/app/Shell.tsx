import { useEffect, useRef, useState } from "react";
import { Link, NavLink, Outlet, useLocation } from "react-router";
import {
  ChartNoAxesColumn,
  ChevronsUpDown,
  FileText,
  LogOut,
  Moon,
  Radar,
  Search,
  Settings,
  Menu,
  Inbox,
  Star,
  Sun,
  type LucideIcon,
} from "lucide-react";
import { cn } from "../components/ui";
import { LogoMark } from "../components/Logo";
import { approvals, business } from "./data";
import { stateOf, useStore } from "./store";
import { useTheme } from "../lib/theme";
import Ask from "./Ask";
import Find from "./Find";

type Item = {
  to: string;
  label: string;
  short?: string;
  icon: LucideIcon;
  end?: boolean;
  count?: true;
};

const nav: Item[] = [
  { to: "/", label: "Dashboard", icon: ChartNoAxesColumn, end: true },
  { to: "/activity", label: "Activity", icon: Inbox, count: true },
  { to: "/tracking", label: "Tracking", icon: Radar },
  { to: "/content", label: "Content", icon: FileText },
  { to: "/reviews", label: "Reviews", icon: Star },
];
// Settings holds the business profile and the playbooks too. It sits at the foot of the sidebar with the theme, the
// person signed in and Log out.
const settings: Item = { to: "/settings", label: "Settings", icon: Settings };

// Phone: four tabs and More, which holds the rest.
const phone = nav.slice(0, 3).concat(nav[4]);
const rest = [nav[3], settings];

const icon =
  "grid size-9 shrink-0 place-items-center rounded-md text-muted transition-colors duration-150 hover:bg-hover hover:text-fg";

export function useWaiting() {
  const s = useStore();
  return approvals.filter((a) => stateOf(s, a.id) === "waiting");
}

export default function Shell() {
  const waiting = useWaiting().length;
  const { pathname } = useLocation();
  const main = useRef<HTMLElement>(null);
  const [more, setMore] = useState(false);
  const [finding, setFinding] = useState(false);
  const [dark, setDark] = useTheme();
  useEffect(() => {
    main.current?.scrollTo(0, 0);
    setMore(false);
    setFinding(false);
  }, [pathname]);
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() !== "k" || !(e.metaKey || e.ctrlKey)) return;
      e.preventDefault();
      setFinding((v) => !v);
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, []);

  return (
    <div className="flex h-dvh overflow-hidden bg-bg">
      <aside className="hidden w-60 shrink-0 flex-col border-r border-line bg-sidebar lg:flex">
        <button
          className="mx-2.5 mt-3 flex h-11 items-center gap-2.5 rounded-lg px-2.5 text-left hover:bg-hover"
          title="Switch business"
        >
          <LogoMark size={22} />
          <span className="min-w-0 flex-1 truncate font-medium">
            {business.name}
          </span>
          <ChevronsUpDown
            size={14}
            className="shrink-0 text-subtle"
            aria-hidden
          />
        </button>
        <button
          onClick={() => setFinding(true)}
          className="mx-2.5 mt-2 flex h-9 items-center gap-2.5 rounded-md border border-line bg-surface px-2.5 text-[13.5px] text-muted transition-colors duration-150 hover:border-line-strong hover:text-fg"
        >
          <Search size={15} className="shrink-0" aria-hidden />
          <span className="flex-1 text-left">Search</span>
          <kbd className="font-sans text-[11.5px] text-subtle">⌘K</kbd>
        </button>
        <nav className="mt-3 flex flex-col gap-0.5 px-2.5">
          {nav.map((n) => (
            <NavLink
              key={n.to}
              to={n.to}
              end={n.end}
              className={({ isActive }) =>
                cn(
                  "flex h-9 items-center gap-2.5 rounded-md px-2.5 text-[13.5px] text-muted transition-colors duration-150 hover:bg-hover hover:text-fg",
                  isActive && "bg-active font-medium text-fg",
                )
              }
            >
              <n.icon size={16} className="shrink-0" aria-hidden />
              <span className="flex-1">{n.label}</span>
              {n.count && waiting > 0 && (
                <span className="num grid h-5 min-w-5 place-items-center rounded-full bg-accent-soft px-1.5 text-[12px] font-medium text-accent">
                  {waiting}
                </span>
              )}
            </NavLink>
          ))}
        </nav>
        {/* The foot: who is signed in, then Settings, the theme and Log out as icons. */}
        <div className="mt-auto flex items-center gap-0.5 border-t border-line px-2.5 py-2.5">
          <Link
            to="/settings/profile"
            title="Your profile"
            className="flex h-9 min-w-0 flex-1 items-center gap-2.5 rounded-md px-2 text-[13.5px] transition-colors duration-150 hover:bg-hover"
          >
            <span className="grid size-6 shrink-0 place-items-center rounded-full border border-line bg-surface text-[11.5px] font-medium">
              D
            </span>
            <span className="truncate">Dana</span>
          </Link>
          <NavLink
            to="/settings"
            aria-label="Settings"
            title="Settings"
            className={({ isActive }) =>
              cn(
                icon,
                (isActive || pathname.startsWith("/playbooks")) &&
                  "bg-active text-fg",
              )
            }
          >
            <Settings size={16} aria-hidden />
          </NavLink>
          <button
            role="switch"
            aria-checked={dark}
            aria-label="Dark mode"
            title={dark ? "Light mode" : "Dark mode"}
            onClick={() => setDark(!dark)}
            className={icon}
          >
            {dark ? <Sun size={16} aria-hidden /> : <Moon size={16} aria-hidden />}
          </button>
          <button aria-label="Log out" title="Log out" className={icon}>
            <LogOut size={16} aria-hidden />
          </button>
        </div>
      </aside>

      <main
        ref={main}
        className="paper min-w-0 flex-1 overflow-y-auto pb-36 lg:pb-16"
      >
        <div className="sticky top-0 z-20 flex h-12 items-center gap-2 border-b border-line bg-bg/95 px-4 lg:hidden">
          <LogoMark size={20} />
          <span className="min-w-0 flex-1 truncate font-medium">
            {business.name}
          </span>
          <button
            onClick={() => setFinding(true)}
            aria-label="Search"
            className="-mr-2 grid size-10 place-items-center rounded-md text-muted hover:text-fg"
          >
            <Search size={18} aria-hidden />
          </button>
        </div>
        <Outlet />
      </main>

      <Ask />
      {finding && <Find onClose={() => setFinding(false)} />}

      {more && (
        <div className="fixed inset-0 z-30 lg:hidden">
          <button
            aria-label="Close"
            className="absolute inset-0 bg-black/25"
            onClick={() => setMore(false)}
          />
          <ul className="anim-fade absolute inset-x-0 bottom-16 divide-y divide-line border-t border-line bg-surface pb-1">
            {rest.map((n) => (
              <li key={n.to}>
                <NavLink
                  to={n.to}
                  className={({ isActive }) =>
                    cn(
                      "flex h-13 items-center gap-3 px-5 text-[15px]",
                      isActive && "font-medium",
                    )
                  }
                >
                  <n.icon size={18} className="text-muted" aria-hidden />
                  {n.label}
                </NavLink>
              </li>
            ))}
          </ul>
        </div>
      )}

      <nav className="fixed inset-x-0 bottom-0 z-40 grid h-16 grid-cols-5 border-t border-line bg-surface pb-[env(safe-area-inset-bottom)] lg:hidden">
        {phone.map((n) => (
          <NavLink
            key={n.to}
            to={n.to}
            end={n.end}
            className={({ isActive }) =>
              cn(
                "relative flex flex-col items-center justify-center gap-1 text-[11.5px] text-muted",
                isActive && "font-medium text-fg",
              )
            }
          >
            <span className="relative">
              <n.icon size={19} aria-hidden />
              {n.count && waiting > 0 && (
                <span className="num absolute -top-1.5 -right-2.5 grid h-4 min-w-4 place-items-center rounded-full bg-accent px-1 text-[10.5px] font-medium text-white">
                  {waiting}
                </span>
              )}
            </span>
            {n.short ?? n.label}
          </NavLink>
        ))}
        <button
          onClick={() => setMore(!more)}
          aria-expanded={more}
          className={cn(
            "flex flex-col items-center justify-center gap-1 text-[11.5px] text-muted",
            (more || rest.some((n) => pathname.startsWith(n.to))) &&
              "font-medium text-fg",
          )}
        >
          <Menu size={19} aria-hidden />
          More
        </button>
      </nav>
    </div>
  );
}
