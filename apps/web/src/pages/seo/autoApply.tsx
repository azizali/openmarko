// What Marko may do on its own for Search, per action. The levels belong to Automation (one Organization setting,
// `GET/PUT /auto-apply`); Search shows its own actions: at setup's Approvals step, and in Search settings. Two are the
// actions its to-dos use; the third, `seo.reply`, is replying to Google reviews (ADR 0043). Ones done by hand
// (listings, website fixes, links) are never applied on their own.
import { useState } from "react";
import { Segmented } from "../../components/ui";
import { LoadError, useToast } from "../../components/Feedback";
import { api, messageOf } from "../../lib/api";
import { useLoad } from "../../lib/useLoad";
import { useOrg, useSession } from "../../lib/session";
import { modules } from "../../lib/modules";

export type Level = "off" | "ask" | "on";
export type SeoAction = "seo.track" | "seo.publish" | "seo.reply";
export type Levels = Record<SeoAction, Level>;

/**
 * Search's actions, with their defaults: tracking a suggested keyword or question stays within the Plan, so it's on;
 * a change to the Google Business Profile is public, so it waits for approval, and so does a reply to a review.
 */
export const autoApplyRows: { action: SeoAction; label: string; short: string; byDefault: Level; note?: string }[] = [
  { action: "seo.track", label: "Track new keywords and questions", short: "new keywords", byDefault: "on" },
  { action: "seo.publish", label: "Change your Google Business Profile and post", short: "profile changes", byDefault: "ask" },
  {
    action: "seo.reply",
    label: "Reply to new Google reviews",
    short: "review replies",
    byDefault: "ask",
    note: "Once a day, new reviews get a drafted reply. Auto-apply also posts the ones to 4 and 5 star reviews; lower ratings always wait for you to read. Ask me first only drafts.",
  },
];

export const levelOptions: { id: Level; label: string }[] = [
  { id: "on", label: "Auto-apply" },
  { id: "ask", label: "Ask me first" },
  { id: "off", label: "Off" },
];

/** What's stored, with Search's defaults for an action never set. */
export const withDefaults = (stored: Record<string, string>): Levels =>
  Object.fromEntries(autoApplyRows.map((r) => [r.action, (stored[r.action] as Level | undefined) ?? r.byDefault])) as Levels;

/** The levels as stored (an action left out was never set), and who may see and change them. */
export function useAutoApply() {
  const org = useOrg();
  const { can } = useSession();
  const canSee = modules.automation && can("autopilot", "view");
  const canEdit = modules.automation && can("autopilot", "edit");
  const stored = useLoad(
    () =>
      canSee
        ? api.api.v1.organizations({ orgId: org.id })["auto-apply"].get()
        : Promise.resolve({ data: {} as Record<string, string>, error: null }),
    [org.id, canSee],
  );
  const save = (action: SeoAction, level: Level) => api.api.v1.organizations({ orgId: org.id })["auto-apply"].put({ action, level });
  return { stored, canSee, canEdit, save };
}

/** Search's actions, a choice each. Shown without letting it change for someone who can't change it. */
export function AutoApplyRows({ value, onChange, disabled }: { value: Levels; onChange: (v: Levels) => void; disabled?: boolean }) {
  return (
    <div className="divide-y divide-line">
      {autoApplyRows.map((r) => (
        <div key={r.action} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 py-3 first:pt-0 last:pb-0">
          <span className="min-w-0 flex-1 basis-64 text-[14px]">
            {r.label}
            {r.note && <span className="mt-0.5 block max-w-[52ch] text-[12.5px] text-muted">{r.note}</span>}
          </span>
          <Segmented
            label={r.label}
            options={levelOptions}
            value={value[r.action]}
            onChange={(v) => onChange({ ...value, [r.action]: v })}
            disabled={disabled}
          />
        </div>
      ))}
    </div>
  );
}

/** Search settings' Auto-apply: each change is saved as it's made. */
export function AutoApplySetting() {
  const { stored, canSee, canEdit, save } = useAutoApply();
  const toast = useToast();
  const [levels, setLevels] = useState<Levels | null>(null);
  if (!canSee) return <p className="text-[13.5px] text-muted">To-dos wait for your approval. An admin can change that.</p>;
  if (stored.error) return <LoadError what="Auto-apply">{stored.error}</LoadError>;
  if (!stored.data) return null;
  const shown = levels ?? withDefaults(stored.data as Record<string, string>);
  const change = async (next: Levels) => {
    const action = autoApplyRows.find((r) => next[r.action] !== shown[r.action])?.action;
    if (!action) return;
    setLevels(next);
    const r = await save(action, next[action]);
    if (r.error) {
      setLevels(shown);
      return toast.error(messageOf(r.error), "Could not change Auto-apply");
    }
    toast.success("Auto-apply updated");
  };
  return <AutoApplyRows value={shown} onChange={(v) => void change(v)} disabled={!canEdit} />;
}
