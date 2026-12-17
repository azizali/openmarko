// The dashboard (/). With SEO in the build, on, and visible to the member, it's where the business stands on search,
// with what to do next and what was done this week (pages/seo/Dashboard.tsx). Otherwise it's the Organization in three
// figures and what was done this week, from the Activity log.
import { lazy, Suspense } from "react";
import { Link } from "react-router";
import { Card, CardHeader, PageHeader, Stat } from "../components/ui";
import { api, fmtTime } from "../lib/api";
import { useLoad } from "../lib/useLoad";
import { useOrg, useSession } from "../lib/session";
import { modules } from "../lib/modules";

/** SEO's part loads behind its build flag: with SEO off it never reaches the bundle (App.tsx). */
const SeoDashboard = __MODULE_SEO__ ? lazy(() => import("./seo/Dashboard")) : null;

export default function Home() {
  const { can, features } = useSession();
  const seo = SeoDashboard && (!features.seo || features.seo.on) && can("seo", "view");
  if (seo)
    return (
      <Suspense fallback={<PageHeader title="Dashboard" />}>
        <SeoDashboard />
      </Suspense>
    );
  return <OrganizationDashboard />;
}

/** Done in the last seven days. */
const thisWeek = (at: string) => Date.now() - new Date(at).getTime() <= 7 * 86_400_000;

function OrganizationDashboard() {
  const org = useOrg();
  const { can } = useSession();
  const members = useLoad(() => api.api.v1.organizations({ orgId: org.id }).members.get(), [org.id]);
  const features = useLoad(() => api.api.v1.organizations({ orgId: org.id }).features.get(), [org.id]);
  const seeActivity = modules.automation && can("activity", "view");
  const activity = useLoad(
    () => (seeActivity ? api.api.v1.organizations({ orgId: org.id }).activity.get() : Promise.resolve({ data: null, error: null })),
    [org.id, seeActivity],
  );
  const on = features.data ? Object.values(features.data as Record<string, { on: boolean }>).filter((f) => f.on).length : null;
  const total = features.data ? Object.keys(features.data).length : null;
  const week = (activity.data ?? []).filter((a) => thisWeek(a.createdAt as unknown as string));

  return (
    <>
      <PageHeader title="Dashboard" />
      <div className="grid gap-4 sm:grid-cols-3">
        <Card>
          <Stat label="People" value={members.data?.length ?? "–"} hint="Members of this organization" />
        </Card>
        <Card>
          <Stat label="Features on" value={on === null ? "–" : `${on}/${total}`} hint="Settings → Features" />
        </Card>
        <Card>
          <Stat label="Your role" value={<span className="capitalize">{org.role}</span>} />
        </Card>
      </div>
      {seeActivity && (
        <Card className="mt-6 max-w-3xl">
          <CardHeader
            title="Done this week"
            right={
              <Link to="/automation" className="text-[13px] text-muted hover:text-fg">
                All activity
              </Link>
            }
          />
          <ul className="divide-y divide-line">
            {week.slice(0, 10).map((a) => (
              <li key={String(a.id)} className="flex items-baseline justify-between gap-4 py-2 text-[13.5px]">
                <span className="min-w-0 truncate">{a.summary}</span>
                <span className="shrink-0 text-[12px] text-subtle">{fmtTime(a.createdAt as unknown as string)}</span>
              </li>
            ))}
            {activity.data && week.length === 0 && <li className="py-6 text-center text-[13px] text-muted">Nothing yet this week.</li>}
          </ul>
        </Card>
      )}
    </>
  );
}
