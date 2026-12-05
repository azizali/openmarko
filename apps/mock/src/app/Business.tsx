import { useState, type ReactNode } from "react";
import { Link } from "react-router";
import { Camera, Check, ImagePlus, Plus, Star, X } from "lucide-react";
import { business, facts } from "./data";
import { set, useStore } from "./store";
import { Pick, useImages } from "./uploads";
import { Button, Card, CardTitle, Page } from "./ui";

export default function Business() {
  const s = useStore();
  const [adding, setAdding] = useState(false);
  const [text, setText] = useState("");
  const [added, setAdded] = useState<string | null>(null);
  const services = [...facts.services, ...s.services];

  return (
    <Page
      title="Your business"
      sub="Everything that's done for you starts from what is on this page. Change something here and the plays that use it run again."
    >
      <div className="space-y-4">
        <Look />

        <Card>
          <CardTitle
            right={
              <Button tone="ghost" size="sm">
                Edit
              </Button>
            }
          >
            Name, address and phone
          </CardTitle>
          <dl className="divide-y divide-line">
            {[
              ["Name", business.name],
              ["Address", business.address],
              ["Phone", business.phone],
              ["Website", business.website],
              ["Main category", business.category],
            ].map(([k, v]) => (
              <div
                key={k}
                className="flex flex-wrap justify-between gap-x-4 px-5 py-2.5"
              >
                <dt className="text-muted">{k}</dt>
                <dd className="num text-right">{v}</dd>
              </div>
            ))}
          </dl>
          <p className="border-t border-line px-5 py-3 text-[13px] text-muted">
            The same on 14 of the 16 sites that list you.{" "}
            <Link
              to="/plays/nap"
              className="underline decoration-line-strong underline-offset-4 hover:text-fg"
            >
              The other 2
            </Link>
          </p>
        </Card>

        <Card>
          <CardTitle>Services</CardTitle>
          <div className="p-5">
            <Chips
              items={services}
              removable={s.services}
              onRemove={(x) =>
                set({ services: s.services.filter((y) => y !== x) })
              }
            >
              {adding ? (
                <form
                  className="flex gap-2"
                  onSubmit={(e) => {
                    e.preventDefault();
                    const v = text.trim();
                    if (!v) return;
                    set({ services: [...s.services, v] });
                    setAdded(v);
                    setText("");
                    setAdding(false);
                  }}
                >
                  <label htmlFor="service" className="sr-only">
                    Service
                  </label>
                  <input
                    id="service"
                    autoFocus
                    value={text}
                    onChange={(e) => setText(e.target.value)}
                    placeholder="Water heater repair"
                    className="h-8 w-48 rounded-lg border border-line bg-surface px-2.5 text-[13.5px] outline-none placeholder:text-subtle focus:border-line-strong"
                  />
                  <Button size="sm" tone="ink">
                    Add
                  </Button>
                </form>
              ) : (
                <button
                  onClick={() => setAdding(true)}
                  className="inline-flex h-8 items-center gap-1 rounded-full border border-dashed border-line-strong px-3 text-[13px] text-muted hover:border-ink hover:text-fg"
                >
                  <Plus size={14} aria-hidden /> Add a service
                </button>
              )}
            </Chips>
            {added && (
              <p className="mt-3 text-[13px] text-good" role="status">
                Added {added}. Tonight it will be checked for a page on your
                website, a line on your Google profile and searches to track.
              </p>
            )}
          </div>
        </Card>

        <Card>
          <CardTitle>Towns you serve</CardTitle>
          <div className="p-5">
            <Chips items={facts.areas} />
          </div>
        </Card>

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
      </div>
    </Page>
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

// How the business looks on Google: cover photo, logo and photos. New ones go to the Google profile.
function Look() {
  const cover = useImages("cover");
  const logo = useImages("logo");
  const photos = useImages("photos");
  return (
    <Card>
      <div className="paper relative aspect-[3/1] max-h-64 w-full border-b border-line bg-bg sm:aspect-[4/1]">
        {cover.one ? (
          <img src={cover.one} alt="" className="size-full object-cover" />
        ) : (
          <p className="absolute inset-0 grid place-items-center px-4 text-center text-[13px] text-muted">
            No cover photo yet. Profiles with one get more calls.
          </p>
        )}
        <Pick onPick={cover.add} className="absolute right-3 bottom-3">
          <Camera size={14} aria-hidden />
          {cover.one ? "Change cover" : "Upload cover"}
        </Pick>
      </div>
      <div className="flex flex-wrap items-end gap-x-4 gap-y-3 px-5 pb-5">
        <div className="relative -mt-9 size-20 shrink-0 overflow-hidden rounded-2xl border border-line bg-surface shadow-card">
          {logo.one ? (
            <img src={logo.one} alt="" className="size-full object-cover" />
          ) : (
            <span className="grid size-full place-items-center font-serif text-[30px]">
              {business.name[0]}
            </span>
          )}
        </div>
        <div className="min-w-0 flex-1 basis-48 pt-3">
          <p className="truncate text-[17px] font-medium">{business.name}</p>
          <p className="flex flex-wrap items-center gap-x-1.5 text-[13px] text-muted">
            {business.category} ·
            <Star size={13} className="fill-warn text-warn" aria-hidden />
            <span className="num">4.8 from 212 reviews</span>
          </p>
        </div>
        <Pick onPick={logo.add}>
          {logo.one ? "Change logo" : "Upload logo"}
        </Pick>
      </div>

      <div className="border-t border-line p-5">
        <p className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
          <span className="text-[14px] font-medium">Photos</span>
          <span className="text-[13px] text-muted">
            <span className="num">{38 + photos.list.length}</span> on your
            Google profile.{" "}
            <Link
              to="/plays/photos"
              className="underline decoration-line-strong underline-offset-4 hover:text-fg"
            >
              5 are asked for
            </Link>
          </span>
        </p>
        <ul className="mt-3 grid grid-cols-3 gap-2 sm:grid-cols-5 lg:grid-cols-8">
          {photos.list.map((url) => (
            <li
              key={url}
              className="group relative aspect-square overflow-hidden rounded-lg border border-line"
            >
              <img src={url} alt="" className="size-full object-cover" />
              <button
                onClick={() => photos.remove(url)}
                aria-label="Remove photo"
                className="absolute top-1 right-1 grid size-6 place-items-center rounded-md bg-ink text-on-ink opacity-0 group-hover:opacity-100 focus-visible:opacity-100 pointer-coarse:opacity-100"
              >
                <X size={13} aria-hidden />
              </button>
            </li>
          ))}
          <li>
            <Pick
              onPick={photos.add}
              multiple
              className="aspect-square h-auto w-full flex-col gap-1 border-dashed text-muted shadow-none"
            >
              <ImagePlus size={18} aria-hidden />
              Add photos
            </Pick>
          </li>
        </ul>
        {photos.list.length > 0 && (
          <p className="mt-3 text-[13px] text-good" role="status">
            {photos.list.length === 1
              ? "1 photo goes"
              : `${photos.list.length} photos go`}{" "}
            to your Google profile tonight.
          </p>
        )}
      </div>
    </Card>
  );
}
