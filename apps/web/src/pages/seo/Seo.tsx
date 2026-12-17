// Search (/seo, the SEO module), for one Location at a time. Each page is its own row in the sidebar (ADR 0041):
// To-do and Reviews, where what waits for someone is; Google profile and Website (the site audit, with its Key pages) and Backlinks,
// the business's presence; Google Maps, Google search, AI answers and Competitors, its rankings. A page may have deeper pages under it (/seo/maps/<keyword>, /seo/site-audit/<issue>),
// read from the rest of the path by the page itself, with "Google Maps ›" above its name as the way back. The Location
// comes from `?location=`, else the one last opened in this Organization, else the first; a switcher shows only when
// there's more than one. Where it stands overall is the Dashboard (pages/seo/Dashboard.tsx), which /seo opens. With no Location
// yet, SEO starts with setup (/seo/setup). Each page lives in its own file beside this one.
import { createContext, lazy, use, useEffect, useMemo, type ReactNode } from "react";
import { Link, Navigate, useNavigate, useParams, useSearchParams } from "react-router";
import { ChevronRight, MapPin } from "lucide-react";
import { PageHeader, Select, type Crumb } from "../../components/ui";
import { LoadError } from "../../components/Feedback";
import { useLoad } from "../../lib/useLoad";
import { useOrg, useSession } from "../../lib/session";
import { locationApi, seoApi, type LocationView } from "./api";
import { CheckNow, ChecksProvider, kindsOf, useAfterCheck } from "./checks";
import { remember, remembered } from "./remember";

const pages = {
  maps: lazy(() => import("./Maps")),
  keywords: lazy(() => import("./Keywords")),
  ai: lazy(() => import("./Ai")),
  competitors: lazy(() => import("./Competitors")),
  plan: lazy(() => import("./Plan")),
  "site-audit": lazy(() => import("./SiteAudit")),
  backlinks: lazy(() => import("./Backlinks")),
  profile: lazy(() => import("./GoogleProfile")),
  reviews: lazy(() => import("./Reviews")),
  settings: lazy(() => import("./Settings")),
};
export type SeoTab = keyof typeof pages;

/** The page names, as the sidebar and the page's heading say them. */
export const tabNames: Record<SeoTab, string> = {
  maps: "Google Maps",
  keywords: "Google search",
  ai: "AI answers",
  competitors: "Competitors",
  plan: "To-do",
  "site-audit": "Website",
  backlinks: "Backlinks",
  profile: "Google profile",
  reviews: "Reviews",
  settings: "Search settings",
};

type SeoContextValue = {
  orgId: string;
  location: LocationView;
  locations: LocationView[];
  /** Reloads the Locations (after a change to one). */
  reload: () => Promise<void>;
  can: (action: "view" | "track" | "publish" | "manage") => boolean;
};
const SeoContext = createContext<SeoContextValue | null>(null);

export function useSeo(): SeoContextValue {
  const v = use(SeoContext);
  if (!v) throw new Error("useSeo needs the SEO page around it.");
  return v;
}

/**
 * The Organization's launched Locations and the one being looked at: `?location=`, else the one last opened here, else
 * the first. Search's pages and the dashboard share it, so both open on the same Location.
 */
export function useSeoLocation() {
  const org = useOrg();
  const { can } = useSession();
  const [params] = useSearchParams();
  const locations = useLoad(() => seoApi(org.id).locations.get(), [org.id]);
  const list = useMemo(() => (locations.data ?? []).filter((l) => l.status !== "draft"), [locations.data]);
  const asked = params.get("location") ?? remembered(org.id);
  const location = list.find((l) => l.id === asked) ?? list[0];

  useEffect(() => {
    if (location) remember(org.id, location.id);
  }, [org.id, location]);
  // Stable between renders, so pages can depend on it (and on `can`) in effects.
  const reload = locations.reload;
  const value = useMemo<SeoContextValue | null>(
    () =>
      location
        ? {
            orgId: org.id,
            location,
            locations: list,
            reload,
            can: (action) => can("seo", action),
          }
        : null,
    [org.id, location, list, reload, can],
  );
  return { locations, value };
}

/** One Location's context for what's inside it, with what's being checked: Search's pages, and the dashboard. */
export function SeoScope({ value, children }: { value: SeoContextValue; children: ReactNode }) {
  return (
    <SeoContext value={value}>
      <ChecksProvider>{children}</ChecksProvider>
    </SeoContext>
  );
}

export default function Seo() {
  const { tab } = useParams();
  const { locations, value } = useSeoLocation();
  const known = !!tab && Object.hasOwn(pages, tab);
  if (locations.error) return <LoadError what="SEO">{locations.error}</LoadError>;
  if (!locations.data) return null;
  // Nothing launched yet: a draft goes back to where setup left off.
  if (!value) {
    const draft = locations.data.find((l) => l.status === "draft");
    return <Navigate replace to={draft ? `/seo/setup?location=${draft.id}` : "/seo/setup"} />;
  }
  // Where the business stands is the dashboard: /seo and a tab that isn't a page land there.
  if (!known) return <Navigate replace to={`/?location=${value.location.id}`} />;
  const Page = pages[tab as SeoTab];
  return (
    <SeoScope value={value}>
      <Page />
    </SeoScope>
  );
}

export function LocationSwitcher() {
  const { location, locations } = useSeo();
  const [, setParams] = useSearchParams();
  if (locations.length < 2) return null;
  return (
    <label className="inline-flex items-center gap-1.5 text-[13px] text-muted">
      <MapPin size={14} aria-hidden />
      <span className="sr-only">Location</span>
      <Select
        size="sm"
        value={location.id}
        onChange={(e) =>
          setParams(
            (p) => {
              p.set("location", e.target.value);
              return p;
            },
            { replace: true },
          )
        }
      >
        {locations.map((l) => (
          <option key={l.id} value={l.id}>
            {l.name}
          </option>
        ))}
      </Select>
    </label>
  );
}

/**
 * A page's header: the page's name (a deep page's own name, under "Google Maps ›" as the way back; a page further down
 * adds the steps between, "Google Maps › dentist ›") with the page's line under it, the Location switcher, the page's
 * own buttons and Check now at the top right.
 * It is the app's PageHeader, so every page has the same rhythm. Check now's
 * caption says when the data was last checked (checks.tsx). `trail` is the steps below the page, ending with this page.
 */
export function SeoHeader({
  tab,
  title,
  trail,
  sub,
  actions,
  todos,
  switcher = true,
}: {
  tab: SeoTab;
  title?: ReactNode;
  /** The steps between the section and this page, ending with this page. */
  trail?: Crumb[];
  sub: ReactNode;
  actions?: ReactNode;
  /** The check whose open actions a link after `sub` counts, opening them on the To-do list. Shown only when there are some. */
  todos?: "maps" | "keywords" | "ai";
  /** False where the page lists the Locations itself (settings), so there's one way to choose, not two. */
  switcher?: boolean;
}) {
  const href = useSeoHref();
  const line = todos ? (
    <>
      {sub}
      <TodosLink helps={todos} />
    </>
  ) : (
    sub
  );
  const deep = !!trail;
  // The way back up from a deep page: its list first ("Google Maps ›"), then the steps between it and this page.
  const back: Crumb[] = deep ? [{ label: tabNames[tab], to: href(`/seo/${tab}`) }, ...trail.slice(0, -1)] : [];
  return (
    <PageHeader
      detail={deep}
      title={deep ? title : (title ?? tabNames[tab])}
      sub={line || undefined}
      crumbs={
        back.length > 0 && (
          <nav aria-label="Back" className="flex flex-wrap items-center gap-1">
            {back.map((c, i) => (
              <span key={i} className="flex min-w-0 items-center gap-1">
                {c.to ? (
                  <Link to={c.to} className="truncate underline-offset-2 hover:text-fg hover:underline">
                    {c.label}
                  </Link>
                ) : (
                  <span className="truncate">{c.label}</span>
                )}
                <ChevronRight size={13} className="shrink-0 text-subtle" aria-hidden />
              </span>
            ))}
          </nav>
        )
      }
      actions={
        <CheckNow
          view={tab}
          before={
            <>
              {switcher && <LocationSwitcher />}
              {actions}
            </>
          }
        />
      }
    />
  );
}

/**
 * " · 3 actions ›" after a check page's line: how many open actions would move this check, opening them on the Action
 * plan with its filter set. It sits in the line, not among the buttons, and says nothing when there are none.
 */
function TodosLink({ helps }: { helps: "maps" | "keywords" | "ai" }) {
  const { orgId, location } = useSeo();
  const href = useSeoHref();
  const open = useLoad(() => locationApi(orgId, location.id).todos.get(), [orgId, location.id]);
  // To-dos are written once a check cycle ends, so the count follows any check finishing.
  useAfterCheck(kindsOf.dashboard, open.reload);
  const count = open.data?.open.filter((s) => s.helpsAll.includes(helps)).length ?? 0;
  if (!count) return null;
  return (
    <>
      {" · "}
      <Link to={href(`/seo/plan?helps=${helps}`)} className="inline-flex items-center gap-0.5 text-fg underline-offset-2 hover:underline">
        {count} {count === 1 ? "action" : "actions"}
        <ChevronRight size={13} aria-hidden />
      </Link>
    </>
  );
}

/** A link to another SEO page that keeps the Location: `href("/seo/maps/abc")` → `/seo/maps/abc?location=…`. */
export function useSeoHref() {
  const { location } = useSeo();
  return (to: string) => `${to}${to.includes("?") ? "&" : "?"}location=${location.id}`;
}

/** Goes to another SEO page, keeping the Location. */
export function useSeoNavigate() {
  const navigate = useNavigate();
  const { location } = useSeo();
  return (to: string) => navigate(`${to}${to.includes("?") ? "&" : "?"}location=${location.id}`);
}
