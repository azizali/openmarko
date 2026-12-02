// Google profile (/seo/profile): how complete the linked Google Business Profile is, as a checklist read from Google each
// time the page opens: what's there, what's missing and why it matters, with an editor for each (ProfileEditors.tsx, and
// the opening hours' in Hours.tsx) and a link to the to-do that would write it. Below it, the opening hours and the
// link customers use to leave a review. Linking the profile is in Search settings.
import { useState } from "react";
import { Badge, Button, Callout, Card, CardHeader, Progress, StatusMark } from "../../components/ui";
import { LoadError } from "../../components/Feedback";
import { useLoad } from "../../lib/useLoad";
import { locationApi, type ProfileHealth } from "./api";
import { Snippet } from "./actions";
import { OpeningHours } from "./Hours";
import { EditDrawer, type EditField } from "./ProfileEditors";
import { Source } from "./parts";
import { SeoHeader, useSeo, useSeoNavigate } from "./Seo";

type Check = ProfileHealth["checks"][number];

/**
 * The address that opens Google's review form for the business, to send customers in a text, email or on a card. It
 * needs only the business's Google place id, so it works before the Google Business Profile is linked.
 */
const reviewAddress = (placeId: string) => `https://search.google.com/local/writereview?placeid=${encodeURIComponent(placeId)}`;

/** Which editor each check opens. */
const editorOf: Record<Check["id"], EditField | "hours"> = {
  category: "category",
  more_categories: "more_categories",
  description: "description",
  services: "services",
  website: "website",
  phone: "phone",
  hours: "hours",
};

function Row({ check, canEdit, onEdit }: { check: Check; canEdit: boolean; onEdit: () => void }) {
  const go = useSeoNavigate();
  return (
    <li className="flex items-start gap-3 px-4 py-3.5 sm:px-5">
      <StatusMark
        tone={check.ok ? "good" : "warn"}
        kind={check.ok ? "check" : "alert"}
        size={20}
        className="mt-px"
        label={check.ok ? "Done" : "Missing"}
      />
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
          <h3 className="text-[14px] font-medium">{check.label}</h3>
          {!check.ok && check.todo && <Badge tone="info">To do</Badge>}
        </div>
        <p className="mt-0.5 text-[13px]">{check.found}</p>
        {!check.ok && <p className="mt-1 max-w-[68ch] text-[12.5px] text-muted">{check.why}</p>}
        {(canEdit || (!check.ok && check.todo)) && (
          <div className="mt-2 flex flex-wrap items-center gap-2">
            {canEdit && (
              <Button size="sm" variant={check.ok ? "ghost" : "secondary"} onClick={onEdit}>
                {check.ok ? "Edit" : check.id === "hours" ? "Set hours" : "Add"}
              </Button>
            )}
            {!check.ok && check.todo && (
              <Button size="sm" variant="ghost" onClick={() => go("/seo/plan")}>
                See the to-do
              </Button>
            )}
          </div>
        )}
      </div>
    </li>
  );
}

export default function GoogleProfile() {
  const { orgId, location, can } = useSeo();
  const go = useSeoNavigate();
  const health = useLoad(() => locationApi(orgId, location.id).profile.health.get(), [orgId, location.id, location.profileName]);
  const [editing, setEditing] = useState<EditField | "hours" | null>(null);
  const h = health.data;
  const saved = async () => {
    await health.reload();
    setEditing(null);
  };
  return (
    <>
      <SeoHeader
        tab="profile"
        sub={
          !h
            ? "How complete your Google Business Profile is."
            : h.linked
              ? `${h.passed} of ${h.total} things a profile should have are there.`
              : "Link your Google Business Profile to see what it's missing."
        }
      />
      {health.error ? (
        <LoadError what="your Google Business Profile">{health.error}</LoadError>
      ) : !h ? null : (
        <div className="grid gap-4">
          {h.linked && h.profile ? (
            <>
              {h.profile.pendingEdits && (
                <Callout>
                  Google is reviewing a recent change to your profile. It can take a while to show, and for a change to the main category
                  Google may ask you to verify the business again.
                </Callout>
              )}
              <Card pad={false} className="overflow-hidden">
                <div className="flex items-center gap-4 border-b border-line px-4 py-4 sm:px-5">
                  <span className="num text-[28px] leading-none font-medium">
                    {h.score}% <span className="text-[15px] font-normal text-muted">complete</span>
                  </span>
                  <Progress value={h.score} tone={h.score >= 80 ? "good" : h.score >= 50 ? "warn" : "bad"} className="flex-1" />
                </div>
                <ul className="divide-y divide-line">
                  {h.checks.map((c) => (
                    <Row key={c.id} check={c} canEdit={can("publish")} onEdit={() => setEditing(editorOf[c.id])} />
                  ))}
                </ul>
              </Card>
              <Card>
                <CardHeader title="Opening hours" sub="Read from Google. Saving changes them on your profile at once." />
                <OpeningHours
                  profile={h.profile}
                  canEdit={can("publish")}
                  editing={editing === "hours"}
                  onEdit={() => setEditing("hours")}
                  onClose={() => setEditing(null)}
                  onSaved={saved}
                />
              </Card>
            </>
          ) : (
            <Card>
              <p className="text-[13.5px] text-muted">
                Every check works without it. Linking your profile shows what it's missing, lets to-dos be applied to it, and shows calls
                and clicks.
              </p>
              {can("manage") && (
                <Button className="mt-3" variant="primary" onClick={() => go("/seo/settings?link=profile")}>
                  Link Google Business Profile
                </Button>
              )}
            </Card>
          )}
          {h.profile && editing && editing !== "hours" && (
            <EditDrawer field={editing} profile={h.profile} onClose={() => setEditing(null)} onSaved={saved} />
          )}
          {location.googlePlaceId && (
            <Card>
              <CardHeader
                title="Ask for reviews"
                sub="Send this link to happy customers in a text or email, or put it on a card. It opens Google's review form for the business."
              />
              <Snippet label="Review link" text={reviewAddress(location.googlePlaceId)} />
            </Card>
          )}
          <Source>Your profile as Google has it when this page opens, through the Google Business Profile API.</Source>
        </div>
      )}
    </>
  );
}
