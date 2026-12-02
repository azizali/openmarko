// The linked Google Business Profile's opening hours: the usual week, and one-off dates (holidays). Read from Google
// each time, so what shows is what customers see; a member who may publish edits both in a drawer, and saving sends
// the whole lists. Hours that run past midnight, or a week with a day Google splits another way, are read here but set
// on Google: the editor only writes what it can show.
import { useState, type FormEvent } from "react";
import { Plus, X } from "lucide-react";
import { Button, Drawer, Field, FormFooter, Input, Select } from "../../components/ui";
import { Feedback, LoadError, useFeedback, useToast } from "../../components/Feedback";
import { messageOf } from "../../lib/api";
import { useLoad } from "../../lib/useLoad";
import { locationApi, type OpenPeriod, type SpecialDay } from "./api";
import { useSeo } from "./Seo";

const DAYS = ["MONDAY", "TUESDAY", "WEDNESDAY", "THURSDAY", "FRIDAY", "SATURDAY", "SUNDAY"] as const;
type Day = (typeof DAYS)[number];
const dayName = (d: Day) => d.charAt(0) + d.slice(1).toLowerCase();

/** "13:30" → "1:30 pm"; "24:00" → "midnight". */
export function clock12(t: string): string {
  if (t === "24:00") return "midnight";
  const [h, m] = t.split(":").map(Number);
  return `${h! % 12 || 12}:${String(m).padStart(2, "0")} ${h! < 12 ? "am" : "pm"}`;
}

/** Every half hour, plus `keep` when Google has a time that isn't one (9:15), and midnight for a closing time. */
export function timeOptions(keep: string | null, closing: boolean): string[] {
  const all = Array.from({ length: 48 }, (_, i) => `${String(Math.floor(i / 2)).padStart(2, "0")}:${i % 2 ? "30" : "00"}`);
  if (closing) all.push("24:00");
  if (keep && !all.includes(keep)) all.push(keep);
  return all.toSorted();
}

/** The editor can show a week when every period is within one day. */
const editable = (hours: OpenPeriod[]) => hours.every((p) => p.closeDay === p.day);

export function OpeningHours({ canEdit }: { canEdit: boolean }) {
  const { orgId, location } = useSeo();
  const profile = useLoad(() => locationApi(orgId, location.id).profile.get(), [orgId, location.id, location.profileName]);
  const [editing, setEditing] = useState(false);
  if (profile.error) return <LoadError what="the opening hours">{profile.error}</LoadError>;
  const p = profile.data?.profile;
  if (!p) return null;
  const byDay = (d: Day) => p.hours.filter((x) => x.day === d);
  return (
    <div className="mt-4 border-t border-line pt-4">
      <div className="flex items-center justify-between gap-3">
        <h3 className="text-[13.5px] font-medium">Opening hours</h3>
        {canEdit && (
          <Button size="sm" onClick={() => setEditing(true)}>
            Edit
          </Button>
        )}
      </div>
      {p.hours.length === 0 ? (
        <p className="mt-2 text-[13.5px] text-muted">
          No opening hours are set. Customers can't see when you're open{canEdit ? ": add them." : "."}
        </p>
      ) : (
        <dl className="mt-2 grid grid-cols-[6.5rem_1fr] gap-x-3 gap-y-1 text-[13.5px]">
          {DAYS.map((d) => (
            <div key={d} className="contents">
              <dt className="text-muted">{dayName(d)}</dt>
              <dd>
                {byDay(d).length
                  ? byDay(d)
                      .map(
                        (x) => `${clock12(x.open)} – ${clock12(x.close)}${x.closeDay !== x.day ? ` (${dayName(x.closeDay as Day)})` : ""}`,
                      )
                      .join(", ")
                  : "Closed"}
              </dd>
            </div>
          ))}
        </dl>
      )}
      {p.specialHours.length > 0 && (
        <div className="mt-3 text-[13.5px]">
          <div className="text-muted">Special dates</div>
          <ul className="mt-1 space-y-0.5">
            {p.specialHours.map((s) => (
              <li key={s.date}>
                {s.date}: {s.closed ? "Closed" : `${clock12(s.open ?? "00:00")} – ${clock12(s.close ?? "00:00")}`}
              </li>
            ))}
          </ul>
        </div>
      )}
      {editing && (
        <HoursDrawer
          hours={p.hours}
          special={p.specialHours}
          onClose={() => setEditing(false)}
          onSaved={async () => {
            await profile.reload();
            setEditing(false);
          }}
        />
      )}
    </div>
  );
}

type Week = Record<Day, { open: string; close: string }[]>;

const toWeek = (hours: OpenPeriod[]): Week =>
  Object.fromEntries(DAYS.map((d) => [d, hours.filter((p) => p.day === d).map((p) => ({ open: p.open, close: p.close }))])) as Week;
const fromWeek = (week: Week): OpenPeriod[] =>
  DAYS.flatMap((day) => week[day].map((p) => ({ day, open: p.open, close: p.close, closeDay: day })));

function HoursDrawer({
  hours,
  special,
  onClose,
  onSaved,
}: {
  hours: OpenPeriod[];
  special: SpecialDay[];
  onClose: () => void;
  onSaved: () => Promise<void>;
}) {
  const { orgId, location } = useSeo();
  const toast = useToast();
  const fb = useFeedback(true);
  const [week, setWeek] = useState<Week>(() => toWeek(hours));
  const [dates, setDates] = useState<SpecialDay[]>(special);
  const [busy, setBusy] = useState(false);
  const [today] = useState(() => new Date().toISOString().slice(0, 10));

  const setPeriod = (d: Day, i: number, patch: Partial<{ open: string; close: string }>) =>
    setWeek({ ...week, [d]: week[d].map((p, j) => (j === i ? { ...p, ...patch } : p)) });
  const setDate = (i: number, patch: Partial<SpecialDay>) => setDates(dates.map((s, j) => (j === i ? { ...s, ...patch } : s)));

  const save = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    const r = await locationApi(orgId, location.id).profile.hours.put({ hours: fromWeek(week), specialHours: dates });
    setBusy(false);
    if (r.error) return fb.fail(messageOf(r.error), "Could not save");
    toast.success("Opening hours saved");
    await onSaved();
  };

  return (
    <Drawer
      open
      onClose={onClose}
      title="Opening hours"
      width={560}
      onSubmit={save}
      feedback={<Feedback {...fb.props} />}
      footer={<FormFooter action={busy ? "Saving…" : "Save"} onCancel={onClose} disabled={busy || !editable(hours)} />}
    >
      {!editable(hours) ? (
        <p className="text-[13.5px] text-muted">
          Some of your hours run past midnight. Set those on Google; this editor would otherwise drop them.
        </p>
      ) : (
        <div className="space-y-6">
          <section aria-label="The usual week" className="space-y-3">
            {DAYS.map((d) => (
              <div key={d} className="grid grid-cols-[6rem_1fr] items-start gap-3">
                <span className="pt-1.5 text-[13.5px]">{dayName(d)}</span>
                <div className="space-y-2">
                  {week[d].length === 0 && <span className="inline-block pt-1.5 text-[13.5px] text-muted">Closed</span>}
                  {week[d].map((p, i) => (
                    <div key={i} className="flex items-center gap-2">
                      <TimeSelect label={`${dayName(d)} opens`} value={p.open} onChange={(open) => setPeriod(d, i, { open })} />
                      <span className="text-muted">to</span>
                      <TimeSelect label={`${dayName(d)} closes`} value={p.close} closing onChange={(close) => setPeriod(d, i, { close })} />
                      <button
                        type="button"
                        aria-label={`Remove this period on ${dayName(d)}`}
                        onClick={() => setWeek({ ...week, [d]: week[d].filter((_, j) => j !== i) })}
                        className="grid size-7 place-items-center rounded-md text-muted hover:bg-hover hover:text-fg"
                      >
                        <X size={14} />
                      </button>
                    </div>
                  ))}
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    icon={<Plus size={13} />}
                    onClick={() =>
                      setWeek({
                        ...week,
                        [d]: [...week[d], week[d].length ? { open: "13:00", close: "17:00" } : { open: "09:00", close: "17:00" }],
                      })
                    }
                  >
                    {week[d].length ? "Add a period" : "Open"}
                  </Button>
                </div>
              </div>
            ))}
          </section>

          <section aria-label="Special dates" className="space-y-3">
            <Field
              label="Special dates"
              hint="Holidays and other days that differ from the week. They replace the usual hours on that date."
            >
              <div className="space-y-2">
                {dates.map((s, i) => (
                  <div key={i} className="flex flex-wrap items-center gap-2">
                    <Input
                      type="date"
                      aria-label="Date"
                      required
                      min={today}
                      value={s.date}
                      onChange={(e) => setDate(i, { date: e.target.value })}
                      className="w-40"
                    />
                    <Select
                      aria-label="Closed or open"
                      value={s.closed ? "closed" : "open"}
                      onChange={(e) =>
                        setDate(
                          i,
                          e.target.value === "closed"
                            ? { closed: true, open: null, close: null }
                            : { closed: false, open: "09:00", close: "17:00" },
                        )
                      }
                      className="w-28"
                    >
                      <option value="closed">Closed</option>
                      <option value="open">Open</option>
                    </Select>
                    {!s.closed && (
                      <>
                        <TimeSelect label="Opens" value={s.open ?? "09:00"} onChange={(open) => setDate(i, { open })} />
                        <span className="text-muted">to</span>
                        <TimeSelect label="Closes" value={s.close ?? "17:00"} closing onChange={(close) => setDate(i, { close })} />
                      </>
                    )}
                    <button
                      type="button"
                      aria-label="Remove this date"
                      onClick={() => setDates(dates.filter((_, j) => j !== i))}
                      className="grid size-7 place-items-center rounded-md text-muted hover:bg-hover hover:text-fg"
                    >
                      <X size={14} />
                    </button>
                  </div>
                ))}
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  icon={<Plus size={13} />}
                  onClick={() => setDates([...dates, { date: "", closed: true, open: null, close: null }])}
                >
                  Add a date
                </Button>
              </div>
            </Field>
          </section>
          <p className="text-[12.5px] text-muted">Saving puts these hours on your Google Business Profile at once.</p>
        </div>
      )}
    </Drawer>
  );
}

function TimeSelect({
  label,
  value,
  onChange,
  closing = false,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  closing?: boolean;
}) {
  return (
    <Select aria-label={label} size="sm" value={value} onChange={(e) => onChange(e.target.value)} className="w-28">
      {timeOptions(value, closing).map((t) => (
        <option key={t} value={t}>
          {clock12(t)}
        </option>
      ))}
    </Select>
  );
}
