// The app shell: a sidebar with the Organization switcher and the pages the enabled modules add, a command palette
// (⌘K), the assistant (⌘J), the theme toggle, and the page area. Pages a Role can't see, or a module that's off, never
// show. On wide screens the sidebar narrows to icons (⌘\ or its button) and remembers it.
import { Fragment, lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState, type ComponentType, type ReactNode } from "react";
import { Link, NavLink, Navigate, Outlet, useLocation, useNavigate } from "react-router";
import {
  BarChart3,
  BookOpen,
  Check,
  ChevronRight,
  ChevronsUpDown,
  CornerDownLeft,
  LayoutGrid,
  ListChecks,
  ListTodo,
  LogOut,
  Menu,
  MessagesSquare,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  Search,
  Settings,
  Sparkles,
  Sun,
} from "lucide-react";
import { Avatar, cn, ModalDialog, navRow } from "./ui";
import { RailTips, railTip } from "./RailTips";
import { Logo, LogoMark } from "./Logo";
import { useTheme } from "../lib/theme";
import { platformAdminLabel, roleName } from "@app/shared/access";
import { useSession, type Membership } from "../lib/session";
import { modules } from "../lib/modules";
import { useBrand } from "../lib/brand";

// The floating chat widget and what the sidebar's Sparkles button opens. Folds away with the ai module (vite.config.ts).
const AppChat = __MODULE_AI__ ? lazy(() => import("./AppChat")) : null;

type Icon = ComponentType<{
  size?: number;
  strokeWidth?: number;
  className?: string;
}>;
export type NavItem = {
  /** Listed under this small heading in the sidebar, with the entries that follow it that share it. */
  section?: string;
  /** The feature switch (app.config.ts) that shows or hides this entry. */
  feature?: string;
  to: string;
  label: string;
  icon: Icon;
  /**
   * The pages this entry stands for, shown as tabs on them (Rankings: Google Maps, Google search…). The entry is the
   * current one on any of them, and each is offered by name in the command palette.
   */
  within?: { to: string; label: string }[];
  /** Sits at the foot of the sidebar with the account, apart from the pages. */
  foot?: boolean;
  when?: (can: (r: string, a: string) => boolean) => boolean;
};

/** Every page in the app. Optional modules add theirs only when the build has them. */
export const nav: NavItem[] = [
  { to: "/", label: "Dashboard", icon: LayoutGrid },
  // The SEO module, for the Location chosen on the page (where it stands overall is the Dashboard): Rankings, where you stand and who beats
  // you; Actions, what to change to move them; and its settings. Rankings and Actions are one entry each, their pages
  // tabs on the page (ADR 0037), so the sidebar stays four rows however many tools Actions grows.
  ...(modules.seo
    ? (
        [
          [
            "/seo/maps",
            "Rankings",
            BarChart3,
            [
              ["/seo/maps", "Google Maps"],
              ["/seo/keywords", "Google search"],
              ["/seo/ai", "AI answers"],
              ["/seo/competitors", "Competitors"],
            ],
          ],
          [
            "/seo/plan",
            "Improve",
            ListTodo,
            [
              ["/seo/plan", "To-do list"],
              ["/seo/plays", "Plays"],
              ["/seo/site-audit", "Site audit"],
              ["/seo/profile", "Google profile"],
              ["/seo/reviews", "Reviews"],
            ],
          ],
          ["/seo/settings", "Search settings", Settings],
        ] as const
      ).map(([to, label, icon, within]): NavItem => ({
        to,
        label,
        icon,
        within: within?.map(([t, l]) => ({ to: t, label: l })),
        feature: "seo",
        when: (can) => can("seo", "view"),
      }))
    : []),
  ...(modules.automation
    ? [
        {
          to: "/automation",
          label: "Automation",
          icon: ListChecks,
          feature: "automation",
          when: (can) => can("activity", "view"),
        } satisfies NavItem,
      ]
    : []),
  // A Widget answers from the Knowledge bases attached to it.
  ...(modules.ai
    ? [
        {
          to: "/widgets",
          label: "Widgets",
          icon: MessagesSquare,
          section: "AI",
          feature: "assistant",
          when: (can) => can("ai", "configure"),
        } satisfies NavItem,
      ]
    : []),
  ...(modules.knowledge
    ? [
        {
          to: "/knowledge",
          label: "Knowledge base",
          icon: BookOpen,
          section: "AI",
          feature: "knowledge",
          when: (can) => can("knowledge", "view"),
        } satisfies NavItem,
      ]
    : []),
  { to: "/settings", label: "Settings", icon: Settings, foot: true },
];

const iconBtn =
  "grid size-7 shrink-0 place-items-center rounded-md text-muted transition-colors hover:bg-hover hover:text-fg pointer-coarse:size-9";
const onPath = (path: string, to: string) => (to === "/" ? path === "/" : path === to || path.startsWith(`${to}/`));
/** Whether a sidebar entry is the current one: its own page, or one of the pages it stands for. */
const isHere = (path: string, item: NavItem) => onPath(path, item.to) || !!item.within?.some((w) => onPath(path, w.to));

/** The keyboard shortcuts, written the way this computer's keyboard labels them. */
const mac = typeof navigator !== "undefined" && /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent);
const shortcut = { search: "K", assistant: "J", sidebar: "\\" } as const;
const keys = (key: string) => (mac ? `⌘${key}` : `Ctrl ${key}`);
function Kbd({ k }: { k: string }) {
  return <kbd className="ml-auto shrink-0 rounded border border-line px-1 font-sans text-[11px] leading-[16px] text-subtle">{keys(k)}</kbd>;
}

const narrowKey = "sidebar-narrow";
function storedNarrow() {
  try {
    return localStorage.getItem(narrowKey) === "1";
  } catch {
    return false; // storage blocked: wide, the default
  }
}

/** Whether the wide-screen sidebar shows icons only, remembered on this browser. */
function useNarrowSidebar() {
  const [narrow, setNarrow] = useState(storedNarrow);
  const toggle = useCallback(
    () =>
      setNarrow((v) => {
        try {
          localStorage.setItem(narrowKey, v ? "0" : "1");
        } catch {
          // storage blocked: it just won't be remembered
        }
        return !v;
      }),
    [],
  );
  return [narrow, toggle] as const;
}

/** A row in the narrow sidebar: just the icon, its name in the tooltip (RailTips) and for screen readers. */
const narrowRow = (active: boolean) => cn(navRow(active), "w-9 justify-center px-0 pointer-coarse:w-9");

function SidebarLink({ item, path, narrow }: { item: NavItem; path: string; narrow?: boolean }) {
  const here = isHere(path, item);
  const link = (
    <Link
      to={item.to}
      aria-current={here ? "page" : undefined}
      {...(narrow ? railTip(item.label) : {})}
      className={narrow ? narrowRow(here) : navRow(here)}
    >
      <item.icon size={15} strokeWidth={1.75} className="shrink-0" />
      <span className={narrow ? "sr-only" : "flex-1 truncate"}>{item.label}</span>
    </Link>
  );
  // The wide sidebar lists the pages an entry stands for beneath it, folded away with the chevron; the narrow one has
  // room for the entry alone.
  if (narrow || !item.within) return link;
  return <Group item={item} here={here} path={path} link={link} />;
}

/** An entry with its pages beneath it: open while you're on one of them, folded away when you're not. The chevron overrides that until you move. */
function Group({ item, here, path, link }: { item: NavItem; here: boolean; path: string; link: ReactNode }) {
  const [open, setOpen] = useState(here);
  // Moving onto the entry's pages opens it, moving off folds it, so the sidebar follows where you are.
  useEffect(() => setOpen(here), [here]);
  const id = `sub-${item.to.replace(/\W+/g, "-")}`;
  return (
    <>
      <div className="relative">
        {link}
        <button
          onClick={() => setOpen(!open)}
          aria-expanded={open}
          aria-controls={id}
          aria-label={`${open ? "Collapse" : "Expand"} ${item.label}`}
          className="absolute top-1/2 right-1 grid size-6 -translate-y-1/2 place-items-center rounded text-subtle hover:bg-active hover:text-fg"
        >
          <ChevronRight size={14} className={cn("transition-transform", open && "rotate-90")} />
        </button>
      </div>
      {open && (
        <ul id={id} className="mb-1 ml-[19px] flex flex-col gap-px border-l border-line pl-2">
          {item.within!.map((w) => {
            const on = onPath(path, w.to);
            return (
              <li key={w.to}>
                <Link
                  to={w.to}
                  aria-current={on ? "page" : undefined}
                  className={cn(
                    "block truncate rounded-md px-2 py-1 text-[13px] hover:bg-hover hover:text-fg",
                    on ? "font-medium text-fg" : "text-muted",
                  )}
                >
                  {w.label}
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}

function OrgSwitcher({ narrow }: { narrow?: boolean }) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const { organizations, org, partners, switchOrg, me } = useSession();
  const navigate = useNavigate();
  useEffect(() => {
    if (!open) return;
    const outside = (e: PointerEvent) => {
      if (!root.current?.contains(e.target as Node)) setOpen(false);
    };
    const escape = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    window.addEventListener("pointerdown", outside);
    window.addEventListener("keydown", escape);
    return () => {
      window.removeEventListener("pointerdown", outside);
      window.removeEventListener("keydown", escape);
    };
  }, [open]);
  const initial = (org?.name ?? me?.name ?? "?").charAt(0).toUpperCase();
  const isPartner = (o: Membership) => partners.some((a) => a.id === o.id);
  const isClient = (o: Membership) => partners.some((a) => a.id === o.partnerId);
  const kind = org ? (isPartner(org) ? "Partner" : isClient(org) ? "Client" : null) : (me?.email ?? null);
  const others = organizations.filter((o) => !isPartner(o) && !isClient(o));
  const groups = [
    { label: "Partner", orgs: organizations.filter(isPartner) },
    { label: "Clients", orgs: organizations.filter(isClient) },
    {
      label: others.length > 1 ? "Organizations" : "Organization",
      orgs: others,
    },
  ].filter((g) => g.orgs.length > 0);
  return (
    <div ref={root} className="relative">
      <button
        onClick={() => setOpen(!open)}
        className={cn("flex min-h-10 items-center gap-2.5 rounded-md p-1 text-left hover:bg-hover", narrow ? "mx-auto" : "w-full")}
        aria-expanded={open}
        aria-label={narrow ? `Organization: ${org?.name ?? "none"}` : undefined}
        {...(narrow ? railTip(org?.name ?? "No organization", { group: "Organization" }) : {})}
      >
        <span className="grid size-7 shrink-0 place-items-center rounded-md bg-ink text-[13px] font-semibold text-on-ink">{initial}</span>
        {!narrow && (
          <>
            <span className="min-w-0 flex-1 leading-tight">
              <span className="block truncate text-[13px] font-medium">{org?.name ?? "No organization"}</span>
              {kind && <span className="block truncate text-[12px] text-muted">{kind}</span>}
            </span>
            <ChevronsUpDown size={14} className="text-subtle" />
          </>
        )}
      </button>
      {open && (
        <div
          className={cn(
            "anim-fade absolute z-30 rounded-lg border border-line bg-surface p-1 shadow-float",
            // In the narrow sidebar it opens beside the rail rather than under it: there's no room below.
            narrow ? "top-0 left-full ml-2 w-60" : "top-full right-0 left-0 mt-1",
          )}
        >
          {groups.map((g) => (
            <div key={g.label}>
              <div className="px-2 pt-1 pb-0.5 text-[11px] font-medium tracking-[0.06em] text-subtle uppercase">{g.label}</div>
              {g.orgs.map((o) => (
                <div key={o.id} className="flex items-center rounded hover:bg-hover">
                  <button
                    onClick={() => {
                      void switchOrg(o.id);
                      setOpen(false);
                    }}
                    className="flex min-w-0 flex-1 items-center gap-2 rounded px-2 py-1.5 text-left text-[13px]"
                  >
                    <span className="grid size-5 shrink-0 place-items-center rounded bg-hover text-[11px] font-semibold">
                      {o.name.charAt(0).toUpperCase()}
                    </span>
                    <span className="min-w-0 flex-1 truncate">{o.name}</span>
                    {o.id === org?.id && <Check size={14} />}
                  </button>
                  <button
                    onClick={() => {
                      void switchOrg(o.id);
                      setOpen(false);
                      void navigate("/settings/general");
                    }}
                    aria-label={`Settings for ${o.name}`}
                    title="Settings"
                    className="mr-1 grid size-6 shrink-0 place-items-center rounded text-subtle hover:bg-active hover:text-fg"
                  >
                    <Settings size={14} strokeWidth={1.75} />
                  </button>
                </div>
              ))}
            </div>
          ))}
          <div className="my-1 border-t border-line" />
          <NavLink
            to="/onboarding"
            onClick={() => setOpen(false)}
            className="flex items-center gap-1.5 rounded px-2 py-1.5 text-[13px] text-muted hover:bg-hover"
          >
            <Plus size={13} /> New organization
          </NavLink>
        </div>
      )}
    </div>
  );
}

/** Something the command menu does in place rather than a page it goes to, shown with its shortcut. */
type PaletteAction = { label: string; key: string; run: () => void };

function CommandPalette({ onClose, items, actions }: { onClose: () => void; items: NavItem[]; actions: PaletteAction[] }) {
  const [q, setQ] = useState("");
  const [idx, setIdx] = useState(0);
  const navigate = useNavigate();
  const { admin, partner } = useSession();
  const found = useMemo(() => {
    const pages: { label: string; hint: string; to?: string; key?: string; run?: () => void }[] = [
      ...actions.map((a) => ({ label: a.label, hint: "", key: a.key, run: a.run })),
      ...items.flatMap((i) =>
        i.within
          ? i.within.map((w) => ({ label: `${i.label} · ${w.label}`, hint: "Page", to: w.to }))
          : [{ label: i.label, hint: "Page", to: i.to }],
      ),
      ...[
        "general",
        "features",
        "connections",
        "team",
        ...(modules.billing ? ["billing"] : []),
        ...(partner ? ["clients", "whitelabel"] : []),
        "profile",
        "appearance",
      ].map((s) => ({
        label: `Settings · ${s[0]!.toUpperCase()}${s.slice(1)}`,
        hint: "Settings",
        to: `/settings/${s}`,
      })),
      ...(admin
        ? [
            {
              label: platformAdminLabel,
              hint: "Settings",
              to: "/settings/admin-users",
            },
          ]
        : []),
      { label: "New organization", hint: "Setup", to: "/onboarding" },
    ];
    return pages.filter((i) => i.label.toLowerCase().includes(q.toLowerCase())).slice(0, 8);
  }, [q, items, actions, admin, partner]);
  const go = (it: (typeof found)[number]) => {
    onClose();
    if (it.run) it.run();
    else if (it.to) void navigate(it.to);
  };
  return (
    <ModalDialog
      onClose={onClose}
      label="Command menu"
      className="anim-fade fixed inset-x-0 top-[14vh] mx-auto h-fit w-[calc(100%-2rem)] max-w-lg overflow-hidden rounded-xl border border-line shadow-float"
    >
      <div className="flex items-center gap-2.5 border-b border-line px-4">
        <Search size={16} className="text-subtle" />
        <input
          value={q}
          onChange={(e) => {
            setQ(e.target.value);
            setIdx(0);
          }}
          onKeyDown={(e) => {
            if (e.key === "ArrowDown") {
              e.preventDefault();
              setIdx((i) => Math.min(found.length - 1, i + 1));
            }
            if (e.key === "ArrowUp") {
              e.preventDefault();
              setIdx((i) => Math.max(0, i - 1));
            }
            if (e.key === "Enter" && found[idx]) go(found[idx]!);
          }}
          placeholder="Go to…"
          aria-label="Search"
          className="h-12 flex-1 bg-transparent text-[14.5px] outline-none placeholder:text-subtle"
        />
      </div>
      <ul className="max-h-80 overflow-y-auto p-1.5">
        {found.map((it, i) => (
          <li key={(it.to ?? "") + it.label}>
            <button
              onMouseEnter={() => setIdx(i)}
              onClick={() => go(it)}
              className={cn("flex w-full items-center gap-3 rounded-md px-3 py-2 text-left text-[13.5px]", i === idx && "bg-hover")}
            >
              {it.label.startsWith("New ") && <Plus size={13} className="shrink-0 text-subtle" />}
              <span className="flex-1 truncate">{it.label}</span>
              {it.key ? <Kbd k={it.key} /> : <span className="text-[12px] text-subtle">{it.hint}</span>}
              {i === idx && <CornerDownLeft size={13} className="text-subtle" />}
            </button>
          </li>
        ))}
        {!found.length && <li className="px-3 py-6 text-center text-[13px] text-muted">No results for “{q}”</li>}
      </ul>
    </ModalDialog>
  );
}

export default function Layout() {
  const [dark, setDark] = useTheme();
  const [cmd, setCmd] = useState(false);
  const [mobileNav, setMobileNav] = useState(false);
  const [chatOpen, setChatOpen] = useState(false);
  const [narrow, toggleNarrow] = useNarrowSidebar();
  const loc = useLocation();
  const navigate = useNavigate();
  const { loading, me, org, organizations, can, signOut, features, admin } = useSession();
  const brand = useBrand();

  // Everyone who may chat has the widget, as long as the Organization has the assistant switched on.
  const hasChat = modules.ai && can("ai", "chat") && features.assistant?.on !== false;
  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      if (!(e.metaKey || e.ctrlKey) || e.altKey || e.shiftKey) return;
      const k = e.key.toLowerCase();
      if (k === shortcut.search.toLowerCase()) {
        e.preventDefault();
        setCmd((v) => !v);
      } else if (k === shortcut.assistant.toLowerCase() && hasChat) {
        e.preventDefault();
        setCmd(false);
        setChatOpen((v) => !v);
      } else if (k === shortcut.sidebar) {
        e.preventDefault();
        toggleNarrow();
      }
    };
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, [hasChat, toggleNarrow]);
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [loc.pathname]);
  // Switching Organization leaves what belonged to the old one (a SEO setup in progress, a chosen Location): SEO
  // starts over from its own entry, which resumes any draft the new Organization has. The narrow-view menu closes too.
  const orgId = org?.id;
  const lastOrg = useRef(orgId);
  useEffect(() => {
    const was = lastOrg.current;
    lastOrg.current = orgId;
    // The first Organization arriving as the page loads isn't a switch: a reload or a shared link stays where it was.
    if (!was || was === orgId) return;
    setMobileNav(false); // the narrow-view menu was opened for the old Organization
    if (loc.pathname.startsWith("/seo")) void navigate("/seo", { replace: true });
  }, [orgId, loc.pathname, navigate]);

  if (loading) return null;
  if (!me) return <Navigate to="/sign-in" replace state={{ from: loc.pathname }} />;
  if (!org) return <Navigate to="/onboarding" replace />;

  // A feature that's off hides its menu entry, and its page says so (Settings → Features turns it back on).
  const switched = (n: NavItem) => !n.feature || features[n.feature]?.on !== false;
  const items = nav.filter((n) => (!n.when || n.when(can)) && switched(n));
  const offHere = nav.find((n) => n.feature && isHere(loc.pathname, n) && !switched(n));
  const chatButton = hasChat && !onPath(loc.pathname, "/widgets");
  const openChat = () => {
    setChatOpen(!chatOpen);
    setMobileNav(false);
  };
  const actions: PaletteAction[] = [
    ...(hasChat ? [{ label: `Ask ${brand.assistant}`, key: shortcut.assistant, run: () => setChatOpen(true) }] : []),
    { label: narrow ? "Widen sidebar" : "Narrow sidebar", key: shortcut.sidebar, run: toggleNarrow },
  ];

  const pages = items.filter((n) => !n.foot);
  const foot = items.filter((n) => n.foot);
  /** A tooltip in the narrow sidebar (RailTips), a plain `title` in the wide one. */
  const named = (rail: boolean, name: string, key?: string) =>
    rail ? railTip(name, { shortcut: key && keys(key) }) : { title: key ? `${name} (${keys(key)})` : name };
  const sidebarToggle = (rail: boolean) => (
    <button
      onClick={toggleNarrow}
      aria-label={narrow ? "Widen sidebar" : "Narrow sidebar"}
      {...named(rail, narrow ? "Widen sidebar" : "Narrow sidebar", shortcut.sidebar)}
      className={cn(iconBtn, "hidden lg:grid")}
    >
      {narrow ? <PanelLeftOpen size={15} strokeWidth={1.75} /> : <PanelLeftClose size={15} strokeWidth={1.75} />}
    </button>
  );
  const themeButton = (rail: boolean) => (
    <button
      onClick={() => setDark(!dark)}
      aria-label={dark ? "Light mode" : "Dark mode"}
      {...named(rail, dark ? "Light mode" : "Dark mode")}
      className={iconBtn}
    >
      {dark ? <Sun size={15} strokeWidth={1.75} /> : <Moon size={15} strokeWidth={1.75} />}
    </button>
  );
  const signOutButton = (rail: boolean) => (
    <button onClick={() => void signOut()} aria-label="Sign out" {...named(rail, "Sign out")} className={iconBtn}>
      <LogOut size={15} strokeWidth={1.75} />
    </button>
  );
  const roleLine = `${roleName(org.role)}${admin ? ` · ${platformAdminLabel}` : ""}`;

  // Search and the assistant are icons beside the logo; their tooltips and the command menu name the shortcuts.
  const sidebar = (
    <div className="flex h-full flex-col gap-1 px-2.5 py-2.5">
      <div className="flex h-8 items-center gap-0.5">
        <NavLink to="/" aria-label={`${brand.name} dashboard`} className="mr-auto flex h-7 items-center rounded-md px-2 hover:bg-hover">
          <Logo size={17} />
        </NavLink>
        {hasChat && (
          <button
            onClick={openChat}
            aria-label={`Ask ${brand.assistant}`}
            aria-pressed={chatOpen}
            title={`Ask ${brand.assistant} (${keys(shortcut.assistant)})`}
            className={iconBtn}
          >
            <Sparkles size={15} strokeWidth={1.75} />
          </button>
        )}
        <button onClick={() => setCmd(true)} aria-label="Search" title={`Search (${keys(shortcut.search)})`} className={iconBtn}>
          <Search size={15} strokeWidth={1.75} />
        </button>
        {sidebarToggle(false)}
      </div>
      <OrgSwitcher />
      <nav className="mt-1 flex flex-1 flex-col gap-px overflow-y-auto" aria-label="Main">
        {pages.map((n, i) => (
          <Fragment key={n.to}>
            {n.section && pages[i - 1]?.section !== n.section && (
              <div className="mt-3 px-2 pb-1 text-[11px] font-medium tracking-[0.06em] text-subtle uppercase">{n.section}</div>
            )}
            <SidebarLink item={n} path={loc.pathname} />
          </Fragment>
        ))}
      </nav>
      <div className="flex flex-col gap-1 border-t border-line pt-2">
        {foot.map((n) => (
          <SidebarLink key={n.to} item={n} path={loc.pathname} />
        ))}
        <div className="flex items-center gap-0.5">
          <div className="flex min-w-0 flex-1 items-center gap-2.5 px-1 py-0.5">
            <Avatar name={me.name} className="size-7 text-[11px]" />
            <div className="min-w-0 flex-1 leading-tight">
              <div className="truncate text-[12.5px] font-medium">{me.name}</div>
              <div
                className="truncate text-[12px] text-muted"
                title={`Your role in ${org.name}${admin ? `, and ${platformAdminLabel.toLowerCase()} of the whole app` : ""}`}
              >
                {roleLine}
              </div>
            </div>
          </div>
          {themeButton(false)}
          {signOutButton(false)}
        </div>
      </div>
    </div>
  );

  // The narrow sidebar: the same things as icons, their names and shortcuts in tooltips. Wide screens only.
  const narrowSidebar = (
    <RailTips className="flex h-full flex-col items-center gap-1 px-2 py-2.5">
      <NavLink
        to="/"
        aria-label={`${brand.name} dashboard`}
        {...named(true, brand.name)}
        className="grid h-8 w-9 place-items-center rounded-md hover:bg-hover"
      >
        <LogoMark size={18} />
      </NavLink>
      {sidebarToggle(true)}
      <OrgSwitcher narrow />
      <button onClick={() => setCmd(true)} aria-label="Search" {...named(true, "Search", shortcut.search)} className={narrowRow(false)}>
        <Search size={15} strokeWidth={1.75} />
      </button>
      {hasChat && (
        <button
          onClick={openChat}
          aria-label={`Ask ${brand.assistant}`}
          aria-pressed={chatOpen}
          {...named(true, `Ask ${brand.assistant}`, shortcut.assistant)}
          className={narrowRow(chatOpen)}
        >
          <Sparkles size={15} strokeWidth={1.75} />
        </button>
      )}
      <nav className="mt-1 flex w-full flex-1 flex-col items-center gap-px overflow-y-auto border-t border-line pt-2" aria-label="Main">
        {pages.map((n, i) => (
          <Fragment key={n.to}>
            {n.section && pages[i - 1]?.section !== n.section && <div role="separator" className="my-1 w-5 border-t border-line" />}
            <SidebarLink item={n} path={loc.pathname} narrow />
          </Fragment>
        ))}
      </nav>
      <div className="flex w-full flex-col items-center gap-1 border-t border-line pt-2">
        {foot.map((n) => (
          <SidebarLink key={n.to} item={n} path={loc.pathname} narrow />
        ))}
        <span {...railTip(`${me.name} · ${roleLine}`)} className="py-0.5">
          <Avatar name={me.name} className="size-7 text-[11px]" />
        </span>
        {themeButton(true)}
        {signOutButton(true)}
      </div>
    </RailTips>
  );

  return (
    <div className="flex min-h-full">
      {/* Sticky makes the sidebar its own stacking context, so without a z-index the page (later in the DOM) paints over
          anything that spills out of it, like the Organization menu in the narrow sidebar. */}
      <aside
        className={cn(
          "sidebar-scope sticky top-0 z-30 hidden h-screen shrink-0 border-r border-line bg-sidebar lg:block print:hidden",
          narrow ? "w-14" : "w-60",
        )}
      >
        {narrow ? narrowSidebar : sidebar}
      </aside>
      {mobileNav && (
        <ModalDialog
          onClose={() => setMobileNav(false)}
          label="Navigation"
          className="sidebar-scope anim-fade fixed inset-y-0 left-0 h-dvh max-h-none w-64 border-r border-line bg-sidebar lg:hidden"
        >
          <div
            className="h-full"
            onClick={(e) => {
              if ((e.target as HTMLElement).closest("a")) setMobileNav(false);
            }}
          >
            {sidebar}
          </div>
        </ModalDialog>
      )}
      <div className="relative min-w-0 flex-1">
        <div className="sticky top-0 z-20 flex h-12 items-center gap-3 border-b border-line bg-bg/90 px-4 backdrop-blur lg:hidden print:hidden">
          <button
            onClick={() => setMobileNav(true)}
            aria-label="Open navigation"
            className="-ml-1 grid size-9 place-items-center rounded-md hover:bg-hover"
          >
            <Menu size={18} />
          </button>
          <Logo size={20} />
          <button
            onClick={() => setDark(!dark)}
            aria-label={dark ? "Light mode" : "Dark mode"}
            className="-mr-1 ml-auto grid size-9 place-items-center rounded-md hover:bg-hover"
          >
            {dark ? <Sun size={18} /> : <Moon size={18} />}
          </button>
        </div>
        {/* Room at the bottom so the floating chat button never covers the last row. */}
        <main className={cn("relative mx-auto w-full max-w-[1180px] px-4 py-6 sm:px-6 lg:px-8 lg:py-7", chatButton && "pb-24 lg:pb-24")}>
          {organizations.length === 0 ? (
            <Navigate to="/onboarding" replace />
          ) : offHere ? (
            <p className="py-16 text-center text-[14px] text-muted">
              {offHere.label} is off for this organization. Turn it on in Settings → Features.
            </p>
          ) : (
            <Outlet />
          )}
        </main>
      </div>
      {cmd && <CommandPalette onClose={() => setCmd(false)} items={items} actions={actions} />}
      {AppChat && hasChat && (
        <Suspense fallback={null}>
          {/* No floating button on Widgets: the page has its own widget in the preview, and two would confuse. */}
          <AppChat key={org.id} open={chatOpen} onOpenChange={setChatOpen} launcher={chatButton} />
        </Suspense>
      )}
    </div>
  );
}
