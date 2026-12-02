// Google profile (/seo/profile): how complete the linked Google Business Profile is, as a checklist read from Google each
// time the page opens: what's there, what's missing, why it matters, and where to put it right (a to-do in the To-do
// list, the opening hours editor below, or Google itself). Below it, the opening hours and the link customers use to
// leave a review. Linking the profile is in Search settings.
import { ExternalLink } from "lucide-react";
import { useState } from "react";
import { Badge, Button, Card, CardHeader, Progress, StatusMark } from "../../components/ui";
import { LoadError } from "../../components/Feedback";
import { useLoad } from "../../lib/useLoad";
import { locationApi, type ProfileHealth } from "./api";
import { Snippet } from "./actions";
import { OpeningHours } from "./Hours";
import { Source } from "./parts";
import { SeoHeader, useSeo, useSeoNavigate } from "./Seo";

type Check = ProfileHealth["checks"][number];

/**
 * The address that opens Google's review form for the business, to send customers in a text, email or on a card. It
 * needs only the business's Google place id, so it works before the Google Business Profile is linked.
 */
const reviewAddress = (placeId: string) => `https://search.google.com/local/writereview?placeid=${encodeURIComponent(placeId)}`;

function Row({ check, canEdit, onHours }: { check: Check; canEdit: boolean; onHours: () => void }) {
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
        {!check.ok && (
          <div className="mt-2 text-[13px]">
            {check.fix === "todo" &&
              (check.todo ? (
                <Button size="sm" onClick={() => go("/seo/plan")}>
                  See the to-do
                </Button>
              ) : (
                <span className="text-muted">A to-do will appear after the next check.</span>
              ))}
            {check.fix === "hours" && canEdit && (
              <Button size="sm" onClick={onHours}>
                Set hours
              </Button>
            )}
            {check.fix === "google" && (
              <a
                href="https://business.google.com/"
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 underline underline-offset-2"
              >
                Add it on Google <ExternalLink size={12} aria-hidden />
              </a>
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
  const [editing, setEditing] = useState(false);
  const h = health.data;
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
              <Card pad={false} className="overflow-hidden">
                <div className="flex items-center gap-4 border-b border-line px-4 py-4 sm:px-5">
                  <span className="num text-[28px] leading-none font-medium">{h.score}%</span>
                  <Progress value={h.score} tone={h.score >= 80 ? "good" : h.score >= 50 ? "warn" : "bad"} className="flex-1" />
                </div>
                <ul className="divide-y divide-line">
                  {h.checks.map((c) => (
                    <Row key={c.id} check={c} canEdit={can("publish")} onHours={() => setEditing(true)} />
                  ))}
                </ul>
              </Card>
              <Card>
                <CardHeader title="Opening hours" sub="Read from Google. Saving changes them on your profile at once." />
                <OpeningHours
                  profile={h.profile}
                  canEdit={can("publish")}
                  editing={editing}
                  onEdit={() => setEditing(true)}
                  onClose={() => setEditing(false)}
                  onSaved={async () => {
                    await health.reload();
                    setEditing(false);
                  }}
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
