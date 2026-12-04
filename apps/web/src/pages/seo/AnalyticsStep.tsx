// The analytics-link play: the clicks that link a Google Business Profile to Google Analytics, so the profile's calls,
// website clicks and directions show in Analytics beside the site's visitors. Google offers no way for the app to make
// that link or to see it, so the owner makes it and says so here ("I've linked it", or "I don't use Analytics"), and the
// step closes (`analyticsLinked` on the Location). The Dashboard shows it as a row once the profile is linked; the
// Plays page opens the same steps under the play.
import { useState } from "react";
import { ChevronDown, ExternalLink } from "lucide-react";
import { Button, cn } from "../../components/ui";
import { Feedback, useFeedback } from "../../components/Feedback";
import { GoogleIcon } from "../../components/GoogleMarks";
import { messageOf } from "../../lib/api";
import { locationApi } from "./api";
import { useSeo } from "./Seo";

const ANALYTICS = "https://analytics.google.com/analytics/web/";
const HELP = "https://support.google.com/analytics/answer/16930347";

/** The steps in Google Analytics, then the two ways to close them. */
export function AnalyticsSteps({ onClosed }: { onClosed?: () => Promise<void> | void }) {
  const { orgId, location, reload } = useSeo();
  const [busy, setBusy] = useState(false);
  const fb = useFeedback();
  const close = async () => {
    setBusy(true);
    const r = await locationApi(orgId, location.id).patch({ analyticsLinked: true });
    setBusy(false);
    if (r.error) return fb.fail(messageOf(r.error));
    await Promise.all([reload(), onClosed?.()]);
  };
  return (
    <div className="space-y-3 text-[13.5px]">
      <ol className="list-decimal space-y-1.5 pl-5 marker:text-muted">
        <li>
          Open{" "}
          <a href={ANALYTICS} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 underline underline-offset-2">
            Google Analytics
            <ExternalLink size={12} aria-hidden />
          </a>{" "}
          and choose your website's property.
        </li>
        <li>Click Admin at the bottom left.</li>
        <li>Under Product links, click Google Business Profile links.</li>
        <li>Click Link, choose {location.name}'s profile, and submit.</li>
        <li>In Reports, a Business Profile section appears with its calls, website clicks and directions.</li>
      </ol>
      <p className="text-[12.5px] text-muted">
        You need to be an Editor or Administrator of the Analytics property and an Owner or Manager of the profile. Google is still adding
        this to every account, so Product links may not list it yet.{" "}
        <a href={HELP} target="_blank" rel="noreferrer" className="underline underline-offset-2">
          Google's help
        </a>
      </p>
      <div className="flex flex-wrap items-center gap-2">
        <Button size="sm" variant="primary" disabled={busy} onClick={() => void close()}>
          I've linked it
        </Button>
        <Button size="sm" variant="ghost" disabled={busy} onClick={() => void close()}>
          I don't use Analytics
        </Button>
        <Feedback {...fb.props} />
      </div>
    </div>
  );
}

/** The Dashboard's row: one line, opening the steps under it. */
export function AnalyticsStepRow() {
  const [open, setOpen] = useState(false);
  return (
    <div className="rounded-xl border border-line bg-surface px-4 py-3">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <p className="flex min-w-0 flex-1 basis-60 items-center gap-2 text-[13.5px]">
          <GoogleIcon product="analytics" size={15} />
          See your profile's calls and clicks in Google Analytics too.
        </p>
        <Button size="sm" variant="ghost" aria-expanded={open} aria-controls="analytics-steps" onClick={() => setOpen((o) => !o)}>
          {open ? "Hide" : "Show me how"}
          <ChevronDown size={14} className={cn("transition-transform", open && "rotate-180")} aria-hidden />
        </Button>
      </div>
      {open && (
        <div id="analytics-steps" className="anim-fade mt-3 border-t border-line pt-3">
          <AnalyticsSteps />
        </div>
      )}
    </div>
  );
}
