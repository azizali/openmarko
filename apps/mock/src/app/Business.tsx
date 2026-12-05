import { useState, type ReactNode } from "react";
import { Link } from "react-router";
import {
  Camera,
  Check,
  ChevronDown,
  Clock,
  Globe,
  ImagePlus,
  MapPin,
  Phone,
  Plus,
  Star,
  X,
} from "lucide-react";
import {
  Field,
  Input,
  Select,
  Textarea,
  Toggle,
  cn,
  fieldClass,
} from "../components/ui";
import { facts } from "./data";
import {
  categoryChoices,
  clock,
  dayName,
  days,
  details,
  discard,
  edit,
  photoKinds,
  send,
  socials,
  useProfile,
  type PhotoKind,
  type Profile,
} from "./profile";
import { Pick } from "./uploads";
import { Button, Card, CardTitle } from "./ui";

const link =
  "underline decoration-line-strong underline-offset-4 hover:text-fg";
const urlOf = (files: FileList | null) =>
  files?.length ? URL.createObjectURL(files[0]) : null;

/**
 * Settings → Business profile: the Google Business Profile, designed here. Edits change a draft, the preview shows
 * the draft, and Send to Google puts it on the profile. The playbooks read the same facts (services, towns, hours).
 */
export default function BusinessProfile() {
  const { draft } = useProfile();
  const [peek, setPeek] = useState(false);
  return (
    <>
      <Changes />
      <div className="items-start gap-6 xl:grid xl:grid-cols-[minmax(0,1fr)_296px]">
        <div className="space-y-4">
          <button
            onClick={() => setPeek(!peek)}
            aria-expanded={peek}
            className="flex h-10 w-full items-center justify-between rounded-lg border border-line bg-surface px-4 text-[13.5px] font-medium shadow-card xl:hidden"
          >
            See how it looks on Google
            <ChevronDown
              size={16}
              className={cn("text-muted", peek && "rotate-180")}
              aria-hidden
            />
          </button>
          {peek && (
            <div className="xl:hidden">
              <Preview p={draft} />
            </div>
          )}
          <Photos p={draft} />
          <Basics p={draft} />
          <Description p={draft} />
          <Hours p={draft} />
          <Offer p={draft} />
          <Details p={draft} />
          <Links p={draft} />
          <Limits />
          <Watched />
        </div>
        <aside className="hidden xl:sticky xl:top-20 xl:block">
          <Preview p={draft} />
        </aside>
      </div>
    </>
  );
}

// ---------- What is not on Google yet, and the button that sends it ----------

function Changes() {
  const { changed, sent } = useProfile();
  if (!changed.length)
    return (
      <p
        role="status"
        className={cn(
          "flex gap-2 text-[13px]",
          sent ? "text-good" : "text-muted",
        )}
      >
        <Check size={15} className="mt-0.5 shrink-0" aria-hidden />
        {sent ? (
          <span>
            Sent to Google: {sent.labels.join(", ")}. Google checks a change
            before it shows.{" "}
            {sent.slow
              ? "A new name, address or category can take up to 3 days, and Google may ask you to verify the business again."
              : "Most show within minutes."}
          </span>
        ) : (
          "The same as your Google profile, read 2 hours ago."
        )}
      </p>
    );
  return (
    <div
      role="status"
      className="sticky top-14 z-10 flex flex-wrap items-center gap-x-4 gap-y-2 rounded-xl border border-accent bg-surface px-4 py-3 shadow-float lg:top-3"
    >
      <p className="min-w-0 flex-1 basis-56">
        <span className="font-medium">
          {changed.length === 1
            ? "1 change is"
            : `${changed.length} changes are`}{" "}
          not on Google yet.
        </span>{" "}
        <span className="text-[13px] text-muted">{changed.join(", ")}</span>
      </p>
      <div className="flex gap-2">
        <Button size="sm" tone="ghost" onClick={discard}>
          Discard
        </Button>
        <Button size="sm" tone="ink" onClick={send}>
          Send to Google
        </Button>
      </div>
    </div>
  );
}

// ---------- The preview: the draft as a customer finds it ----------

function Preview({ p }: { p: Profile }) {
  const today = p.hours[(new Date().getDay() + 6) % 7];
  const shots = p.photos.slice(-3);
  return (
    <div>
      <p className="mb-2 text-[12.5px] font-medium text-muted">
        How it looks on Google
      </p>
      <Card>
        <div className="paper relative aspect-video border-b border-line bg-bg">
          {p.cover ? (
            <img src={p.cover} alt="" className="size-full object-cover" />
          ) : (
            <p className="absolute inset-0 grid place-items-center text-[12.5px] text-subtle">
              No cover photo
            </p>
          )}
        </div>
        <div className="space-y-3 p-4 text-[13px]">
          <div className="flex items-center gap-3">
            <Logo p={p} className="size-11 rounded-full text-[18px]" />
            <div className="min-w-0">
              <p className="text-[15px] leading-tight font-medium text-balance">
                {p.name || "No name"}
              </p>
              <p className="mt-0.5 flex items-center gap-1 text-muted">
                <Star size={12} className="fill-warn text-warn" aria-hidden />
                <span className="num">4.8 (212)</span> · {p.category}
              </p>
            </div>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {["Call", "Directions", "Website", ...(p.booking ? ["Book"] : [])].map(
              (x) => (
                <span
                  key={x}
                  className="rounded-full border border-line px-2.5 py-1 text-[12px] font-medium"
                >
                  {x}
                </span>
              ),
            )}
          </div>
          {p.description && (
            <p className="line-clamp-3 text-muted">{p.description}</p>
          )}
          <ul className="space-y-1.5">
            <Line icon={MapPin}>{p.address}</Line>
            <Line icon={Clock}>
              {today.open
                ? `Open today ${clock(today.from)} to ${clock(today.to)}`
                : "Closed today"}
            </Line>
            <Line icon={Phone}>{p.phone}</Line>
            <Line icon={Globe}>{p.website}</Line>
          </ul>
          {p.services.length > 0 && (
            <p>
              <span className="text-muted">Services: </span>
              {p.services.slice(0, 4).join(", ")}
              {p.services.length > 4 && ` and ${p.services.length - 4} more`}
            </p>
          )}
          {p.areas.length > 0 && (
            <p>
              <span className="text-muted">Serves: </span>
              {p.areas.slice(0, 3).join(", ")}
              {p.areas.length > 3 && ` and ${p.areas.length - 3} more`}
            </p>
          )}
          {p.details.length > 0 && (
            <ul className="flex flex-wrap gap-x-3 gap-y-1 text-muted">
              {p.details.map((d) => (
                <li key={d} className="inline-flex items-center gap-1">
                  <Check size={12} aria-hidden /> {d}
                </li>
              ))}
            </ul>
          )}
          {shots.length > 0 && (
            <ul className="grid grid-cols-3 gap-1.5">
              {shots.map((s) => (
                <li
                  key={s.url}
                  className="aspect-square overflow-hidden rounded-md border border-line"
                >
                  <img src={s.url} alt="" className="size-full object-cover" />
                </li>
              ))}
            </ul>
          )}
        </div>
      </Card>
      <p className="mt-2 text-[12px] text-subtle">
        A drawing of your profile, not Google's own page. Google lays it out its
        own way on phones, computers and Maps.
      </p>
    </div>
  );
}

function Line({ icon: Icon, children }: { icon: typeof MapPin; children: ReactNode }) {
  return (
    <li className="flex gap-2">
      <Icon size={14} className="mt-0.5 shrink-0 text-muted" aria-hidden />
      <span className="num min-w-0 break-words">{children || "Not set"}</span>
    </li>
  );
}

function Logo({ p, className }: { p: Profile; className?: string }) {
  return (
    <span
      className={cn(
        "grid shrink-0 place-items-center overflow-hidden border border-line bg-surface font-serif",
        className,
      )}
    >
      {p.logo ? (
        <img src={p.logo} alt="" className="size-full object-cover" />
      ) : (
        p.name[0]
      )}
    </span>
  );
}

// ---------- Cover, logo and photos ----------

function Photos({ p }: { p: Profile }) {
  const [kind, setKind] = useState<PhotoKind>("work");
  const now = photoKinds.find((k) => k.id === kind)!;
  const mine = p.photos.filter((x) => x.kind === kind);
  const total =
    photoKinds.reduce((n, k) => n + k.onGoogle, 0) + p.photos.length;
  return (
    <Card>
      <div className="paper relative aspect-[3/1] max-h-64 w-full border-b border-line bg-bg">
        {p.cover ? (
          <img src={p.cover} alt="" className="size-full object-cover" />
        ) : (
          <p className="absolute inset-0 grid place-items-center px-4 text-center text-[13px] text-muted">
            No cover photo yet. A wide photo of your work or your van fits best.
          </p>
        )}
        <div className="absolute right-3 bottom-3 flex gap-2">
          {p.cover && (
            <Button size="sm" onClick={() => edit({ cover: null })}>
              Remove
            </Button>
          )}
          <Pick onPick={(f) => f?.length && edit({ cover: urlOf(f) })}>
            <Camera size={14} aria-hidden />
            {p.cover ? "Change cover" : "Upload cover"}
          </Pick>
        </div>
      </div>
      <div className="flex flex-wrap items-end gap-x-4 gap-y-3 px-5 pb-5">
        <Logo
          p={p}
          className="-mt-9 size-20 rounded-2xl text-[30px] shadow-card"
        />
        <div className="min-w-0 flex-1 basis-48 pt-3">
          <p className="truncate text-[17px] font-medium">{p.name}</p>
          <p className="text-[13px] text-muted">
            The logo sits beside your name on Google, and beside your replies to
            reviews.
          </p>
        </div>
        <Pick onPick={(f) => f?.length && edit({ logo: urlOf(f) })}>
          {p.logo ? "Change logo" : "Upload logo"}
        </Pick>
      </div>

      <div className="border-t border-line p-5">
        <p className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
          <span className="text-[14px] font-medium">Photos</span>
          <span className="text-[13px] text-muted">
            <span className="num">{total}</span> on your Google profile.{" "}
            <Link to="/playbooks/photos" className={link}>
              5 are asked for
            </Link>
          </span>
        </p>
        <div
          role="radiogroup"
          aria-label="Kind of photo"
          className="mt-3 flex flex-wrap gap-1.5"
        >
          {photoKinds.map((k) => {
            const n =
              k.onGoogle + p.photos.filter((x) => x.kind === k.id).length;
            return (
              <button
                key={k.id}
                role="radio"
                aria-checked={k.id === kind}
                onClick={() => setKind(k.id)}
                className={cn(
                  "inline-flex h-8 items-center gap-1.5 rounded-full border px-3 text-[13px] transition-colors duration-150",
                  k.id === kind
                    ? "border-ink bg-ink text-on-ink"
                    : "border-line text-muted hover:border-line-strong hover:text-fg",
                )}
              >
                {k.label} <span className="num opacity-70">{n}</span>
              </button>
            );
          })}
        </div>
        <ul className="mt-3 grid grid-cols-3 gap-2 sm:grid-cols-5">
          {mine.map((x) => (
            <li
              key={x.url}
              className="group relative aspect-square overflow-hidden rounded-lg border border-line"
            >
              <img src={x.url} alt="" className="size-full object-cover" />
              <button
                onClick={() =>
                  edit({ photos: p.photos.filter((y) => y.url !== x.url) })
                }
                aria-label="Remove photo"
                className="absolute top-1 right-1 grid size-6 place-items-center rounded-md bg-ink text-on-ink opacity-0 group-hover:opacity-100 focus-visible:opacity-100 pointer-coarse:opacity-100"
              >
                <X size={13} aria-hidden />
              </button>
            </li>
          ))}
          <li>
            <Pick
              multiple
              onPick={(f) =>
                f?.length &&
                edit({
                  photos: [
                    ...p.photos,
                    ...[...f].map((x) => ({
                      url: URL.createObjectURL(x),
                      kind,
                    })),
                  ],
                })
              }
              className="aspect-square h-auto w-full flex-col gap-1 border-dashed text-center whitespace-normal text-muted shadow-none"
            >
              <ImagePlus size={18} aria-hidden />
              Add photos
            </Pick>
          </li>
        </ul>
        <p className="mt-3 text-[13px] text-muted">
          <span className="num">{now.onGoogle}</span> {now.label.toLowerCase()}{" "}
          photos are on Google already. New ones are added to them.
        </p>
      </div>
    </Card>
  );
}

// ---------- Name, categories and how to reach you ----------

const slow = "Google may ask you to verify the business again.";

function Basics({ p }: { p: Profile }) {
  return (
    <Card>
      <CardTitle>Name, category and contact</CardTitle>
      <div className="grid gap-4 p-5 sm:grid-cols-2">
        <Field label="Name" hint={`Your real name, as on your sign. ${slow}`}>
          <Input
            value={p.name}
            onChange={(e) => edit({ name: e.target.value })}
          />
        </Field>
        <Field
          label="Main category"
          hint="Decides which searches you show for."
        >
          <Select
            value={p.category}
            onChange={(e) =>
              edit({
                category: e.target.value,
                categories: p.categories.filter((c) => c !== e.target.value),
              })
            }
          >
            {categoryChoices.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </Select>
        </Field>
        <Field label="Phone">
          <Input
            type="tel"
            value={p.phone}
            onChange={(e) => edit({ phone: e.target.value })}
          />
        </Field>
        <Field label="Website">
          <Input
            value={p.website}
            onChange={(e) => edit({ website: e.target.value })}
          />
        </Field>
        <Field label="Address" hint={slow}>
          <Input
            value={p.address}
            onChange={(e) => edit({ address: e.target.value })}
          />
        </Field>
        <Field label="Opened">
          <Input
            type="month"
            value={p.opened}
            onChange={(e) => edit({ opened: e.target.value })}
          />
        </Field>
      </div>
      <div className="border-t border-line p-5">
        <p className="mb-2 text-[12.5px] font-medium text-muted">
          More categories{" "}
          <span className="num font-normal">({p.categories.length} of 9)</span>
        </p>
        <Chips
          items={p.categories}
          removable={p.categories}
          onRemove={(x) =>
            edit({ categories: p.categories.filter((y) => y !== x) })
          }
        >
          {p.categories.length < 9 && (
            <Select
              size="sm"
              aria-label="Add a category"
              value=""
              onChange={(e) =>
                e.target.value &&
                edit({ categories: [...p.categories, e.target.value] })
              }
              className="w-auto rounded-full border-dashed text-muted"
            >
              <option value="">Add a category</option>
              {categoryChoices
                .filter((c) => c !== p.category && !p.categories.includes(c))
                .map((c) => (
                  <option key={c}>{c}</option>
                ))}
            </Select>
          )}
        </Chips>
        <p className="mt-3 text-[13px] text-muted">
          The same name, address and phone are on 14 of the 16 sites that list
          you.{" "}
          <Link to="/playbooks/nap" className={link}>
            The other 2
          </Link>
        </p>
      </div>
    </Card>
  );
}

function Description({ p }: { p: Profile }) {
  const over = p.description.length > 750;
  return (
    <Card>
      <CardTitle
        right={
          <Link to="/playbooks/description" className={cn(link, "text-[13px] text-muted")}>
            Have one written
          </Link>
        }
      >
        Description
      </CardTitle>
      <div className="p-5">
        <label htmlFor="about" className="sr-only">
          Description
        </label>
        <Textarea
          id="about"
          rows={5}
          value={p.description}
          onChange={(e) => edit({ description: e.target.value })}
        />
        <p
          className={cn(
            "num mt-1.5 text-[12.5px]",
            over ? "text-bad" : "text-muted",
          )}
        >
          {p.description.length} of 750 characters. Google shows about the first
          250 before “More”.
        </p>
      </div>
    </Card>
  );
}

// ---------- Hours and days off ----------

function Hours({ p }: { p: Profile }) {
  const [date, setDate] = useState("");
  const setDay = (i: number, patch: Partial<Profile["hours"][number]>) =>
    edit({ hours: p.hours.map((h, j) => (j === i ? { ...h, ...patch } : h)) });
  return (
    <Card>
      <CardTitle>Hours</CardTitle>
      <ul className="divide-y divide-line">
        {days.map((d, i) => {
          const h = p.hours[i];
          return (
            <li
              key={d}
              className="flex min-h-13 flex-wrap items-center gap-x-4 gap-y-2 px-5 py-2"
            >
              <span className="w-24 font-medium">{d}</span>
              <Toggle
                checked={h.open}
                onChange={(open) => setDay(i, { open })}
                label={`Open on ${d}`}
              />
              {h.open ? (
                <span className="flex items-center gap-2">
                  <input
                    type="time"
                    aria-label={`${d} opens`}
                    value={h.from}
                    onChange={(e) => setDay(i, { from: e.target.value })}
                    className={fieldClass("sm", "num w-auto")}
                  />
                  <span className="text-muted">to</span>
                  <input
                    type="time"
                    aria-label={`${d} closes`}
                    value={h.to}
                    onChange={(e) => setDay(i, { to: e.target.value })}
                    className={fieldClass("sm", "num w-auto")}
                  />
                </span>
              ) : (
                <span className="text-muted">Closed</span>
              )}
            </li>
          );
        })}
      </ul>
      <div className="border-t border-line p-5">
        <p className="mb-2 text-[12.5px] font-medium text-muted">
          Days off (holidays and other days you're closed)
        </p>
        <Chips
          items={p.daysOff.map(dayName)}
          removable={p.daysOff.map(dayName)}
          onRemove={(x) =>
            edit({ daysOff: p.daysOff.filter((y) => dayName(y) !== x) })
          }
        >
          <form
            className="flex gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              if (!date || p.daysOff.includes(date)) return;
              edit({ daysOff: [...p.daysOff, date].sort() });
              setDate("");
            }}
          >
            <input
              type="date"
              aria-label="A day off"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className={fieldClass("sm", "num w-auto")}
            />
            <Button size="sm" disabled={!date}>
              Add
            </Button>
          </form>
        </Chips>
      </div>
    </Card>
  );
}

// ---------- Services and towns ----------

function Offer({ p }: { p: Profile }) {
  return (
    <Card>
      <CardTitle>Services and towns</CardTitle>
      <div className="p-5">
        <p className="mb-2 text-[12.5px] font-medium text-muted">Services</p>
        <ChipEdit
          items={p.services}
          onChange={(services) => edit({ services })}
          add="Add a service"
          placeholder="Water heater repair"
        />
        <p className="mt-3 text-[13px] text-muted">
          A new service is also checked for a page on your website and searches
          to track.
        </p>
      </div>
      <div className="border-t border-line p-5">
        <p className="mb-2 text-[12.5px] font-medium text-muted">
          Towns you serve{" "}
          <span className="num font-normal">({p.areas.length} of 20)</span>
        </p>
        <ChipEdit
          items={p.areas}
          onChange={(areas) => edit({ areas })}
          add="Add a town"
          placeholder="Gig Harbor"
          max={20}
        />
      </div>
    </Card>
  );
}

function Details({ p }: { p: Profile }) {
  return (
    <Card>
      <CardTitle>Details</CardTitle>
      <ul className="grid gap-x-6 p-5 sm:grid-cols-2">
        {details.map((d) => {
          const on = p.details.includes(d);
          return (
            <li key={d}>
              <label className="flex min-h-9 cursor-pointer items-center gap-2.5">
                <input
                  type="checkbox"
                  checked={on}
                  onChange={() =>
                    edit({
                      details: on
                        ? p.details.filter((x) => x !== d)
                        : details.filter(
                            (x) => x === d || p.details.includes(x),
                          ),
                    })
                  }
                  className="size-4 accent-(--ink)"
                />
                {d}
              </label>
            </li>
          );
        })}
      </ul>
      <p className="border-t border-line px-5 py-3 text-[13px] text-muted">
        Google offers a different list to each kind of business. These go with
        your main category, {p.category}.
      </p>
    </Card>
  );
}

function Links({ p }: { p: Profile }) {
  return (
    <Card>
      <CardTitle>Links</CardTitle>
      <div className="grid gap-4 p-5 sm:grid-cols-2">
        <Field
          label="Booking link"
          hint="Adds a Book button to your profile."
          className="sm:col-span-2"
        >
          <Input
            value={p.booking}
            placeholder="harborheating.com/book"
            onChange={(e) => edit({ booking: e.target.value })}
          />
        </Field>
        {socials.map((s) => (
          <Field key={s} label={s}>
            <Input
              value={p.social[s]}
              placeholder={`${s.toLowerCase()}.com/…`}
              onChange={(e) =>
                edit({ social: { ...p.social, [s]: e.target.value } })
              }
            />
          </Field>
        ))}
      </div>
    </Card>
  );
}

// What Google gives no app a way to change.
function Limits() {
  return (
    <Card className="p-5">
      <h2 className="text-[14px] font-medium">What Google keeps to itself</h2>
      <ul className="mt-2 list-disc space-y-1 pl-5 text-[13px] text-muted">
        <li>
          Which photo leads. Your cover is a request; Google can show another
          photo first.
        </li>
        <li>Photos your customers added. You can report one, not remove it.</li>
        <li>
          Products and the questions people ask. Those are changed on Google
          itself.
        </li>
        <li>
          When a change shows. Google checks each one, and can turn one down.
        </li>
      </ul>
    </Card>
  );
}

function Watched() {
  return (
    <Card>
      <CardTitle>What is watched</CardTitle>
      <dl className="divide-y divide-line">
        <Row
          k="Searches on Google"
          v={`${facts.keywords}, checked every week from 49 spots around you`}
        />
        <Row
          k="Questions to AI assistants"
          v={`${facts.questions}, asked every week`}
        />
        <Row
          k="Competitors"
          v={facts.competitors.map((c) => c.name).join(", ")}
        />
      </dl>
    </Card>
  );
}

function Row({ k, v }: { k: string; v: string }) {
  return (
    <div className="flex flex-col gap-x-6 gap-y-0.5 px-5 py-2.5 sm:flex-row sm:justify-between">
      <dt className="shrink-0 text-muted">{k}</dt>
      <dd className="sm:text-right">{v}</dd>
    </div>
  );
}

// ---------- Chips ----------

/** A list of chips that can be added to and removed from. */
function ChipEdit({
  items,
  onChange,
  add,
  placeholder,
  max = Infinity,
}: {
  items: string[];
  onChange: (next: string[]) => void;
  add: string;
  placeholder: string;
  max?: number;
}) {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  return (
    <Chips
      items={items}
      removable={items}
      onRemove={(x) => onChange(items.filter((y) => y !== x))}
    >
      {items.length >= max ? null : open ? (
        <form
          className="flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            const v = text.trim();
            if (v && !items.includes(v)) onChange([...items, v]);
            setText("");
            setOpen(false);
          }}
        >
          <input
            autoFocus
            aria-label={add}
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder={placeholder}
            className={fieldClass("sm", "w-48")}
          />
          <Button size="sm" tone="ink">
            Add
          </Button>
        </form>
      ) : (
        <button
          onClick={() => setOpen(true)}
          className="inline-flex h-8 items-center gap-1 rounded-full border border-dashed border-line-strong px-3 text-[13px] text-muted hover:border-ink hover:text-fg"
        >
          <Plus size={14} aria-hidden /> {add}
        </button>
      )}
    </Chips>
  );
}

export function Chips({
  items,
  removable = [],
  onRemove,
  children,
}: {
  items: string[];
  removable?: string[];
  onRemove?: (x: string) => void;
  children?: ReactNode;
}) {
  return (
    <ul className="flex flex-wrap items-center gap-2">
      {items.map((x) => (
        <li
          key={x}
          className="inline-flex h-8 items-center gap-1 rounded-full border border-line bg-bg px-3 text-[13.5px]"
        >
          {x}
          {removable.includes(x) && onRemove && (
            <button
              onClick={() => onRemove(x)}
              aria-label={`Remove ${x}`}
              className="-mr-1.5 grid size-6 place-items-center rounded-full text-muted hover:bg-hover hover:text-fg"
            >
              <X size={13} aria-hidden />
            </button>
          )}
        </li>
      ))}
      {children && <li>{children}</li>}
    </ul>
  );
}
