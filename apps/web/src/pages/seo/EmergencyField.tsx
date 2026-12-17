// The question that gates the emergency play, asked in Setup and again in Settings: does the business take emergency
// or same-day work? Only its owner knows, so there is no default: nothing is suggested about it until it's answered.

import { Segmented } from "../../components/ui";

export type Emergency = boolean | null;

export const emergencyLabel = (v: Emergency) => (v === true ? "Yes" : v === false ? "No" : null);

export function EmergencyField({ value, onChange }: { value: Emergency; onChange: (v: boolean) => void }) {
  return (
    <div className="space-y-2">
      <p className="text-[13.5px]">Do you take emergency or same-day work?</p>
      <Segmented<"yes" | "no">
        label="Emergency or same-day work"
        options={[
          { id: "yes", label: "Yes" },
          { id: "no", label: "No" },
        ]}
        // Unanswered shows neither chosen; the arrow keys still start from the first.
        value={value === null ? ("" as "yes") : value ? "yes" : "no"}
        onChange={(v) => onChange(v === "yes")}
      />
      <p className="max-w-[60ch] text-[12.5px] text-muted">
        {value === true
          ? "We'll track emergency searches and offer to say on your profile that you take that work."
          : value === false
            ? "We won't track emergency searches or suggest emergency services."
            : "Pick one. Until you do, nothing about emergency work is suggested."}
      </p>
    </div>
  );
}
