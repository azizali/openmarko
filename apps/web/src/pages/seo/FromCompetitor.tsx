// What you can take from one competitor, on its pages (the Maps business page and the Competitors page): the categories
// it lists that you don't, as a list to tick and send to Google in place, with Undo; and the services its customers
// mention in reviews, drafted on request into the same card the To-do list shows, to tick and send. Both go through the
// To-do list's to-dos (`POST …/places/:placeId/suggest`, then apply with what was ticked), so what's done here shows
// there with what can be confirmed of it and Undo, and nothing waits twice (ADR 0044).
import { useState } from "react";
import { Link } from "react-router";
import { Button, Card, Checkbox, cn } from "../../components/ui";
import { Feedback, useFeedback, useToast } from "../../components/Feedback";
import { messageOf } from "../../lib/api";
import { locationApi, seoApi, type PlaceInsight, type Todo } from "./api";
import { ActionList, CATEGORIES_MAX, categoryRoom, list } from "./actions";
import { announceCountsChanged } from "./navCounts";
import { useSeo, useSeoHref } from "./Seo";

export function FromCompetitor({ p, onChanged }: { p: PlaceInsight; onChanged: () => Promise<void> }) {
  const mine = new Set(p.yourCategories.map((c) => c.toLowerCase()));
  const missing = p.categories.filter((c) => !mine.has(c.toLowerCase()));
  const shared = p.categories.filter((c) => mine.has(c.toLowerCase()));
  return (
    <section aria-labelledby="take-from" className="space-y-2">
      <h2 id="take-from" className="text-[15px] font-medium">
        What you can take from {p.name}
      </h2>
      <Card pad={false} className="divide-y divide-line">
        <Categories p={p} missing={missing} shared={shared} onChanged={onChanged} />
        <Services p={p} />
      </Card>
    </section>
  );
}

// ---------- Categories: tick, send ----------

function Categories({
  p,
  missing,
  shared,
  onChanged,
}: {
  p: PlaceInsight;
  missing: string[];
  shared: string[];
  onChanged: () => Promise<void>;
}) {
  const { orgId, location, can } = useSeo();
  const href = useSeoHref();
  const toast = useToast();
  const fb = useFeedback();
  const [keep, setKeep] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const mayPublish = can("publish");
  const flip = (c: string, on: boolean) => setKeep((k) => (on ? [...k, c] : k.filter((x) => x !== c)));
  // Google allows a main category and 9 more: once the profile's room is ticked, the rest can't be.
  const room = Math.max(0, CATEGORIES_MAX - p.yourCategories.length);
  const full = keep.length >= room;
  const limit = categoryRoom(room, missing.length);

  const add = async () => {
    setBusy(true);
    fb.clear();
    const made = await locationApi(orgId, location.id).places({ placeId: p.id }).suggest.post();
    if (made.error || !made.data.categories) {
      setBusy(false);
      return fb.fail(made.error ? messageOf(made.error) : "Your profile already lists these.", "Could not add them");
    }
    const id = made.data.categories;
    if (!mayPublish) {
      setBusy(false);
      announceCountsChanged();
      return fb.succeed("On your To-do list", "Someone who may change the Google profile ticks and sends them there.");
    }
    const one = seoApi(orgId).todos({ todoId: id });
    const sent = await one.apply.post({ keep });
    setBusy(false);
    if (sent.error) return fb.fail(messageOf(sent.error), "Could not add them");
    const what = keep.length === 1 ? `“${keep[0]}”` : `${keep.length} categories`;
    setKeep([]);
    announceCountsChanged();
    toast.success(`Added ${what} to your Google profile`, "Google can take a day to show it.", {
      label: "Undo",
      run: () =>
        void one.undo.post().then(async (r) => {
          if (r.error) return toast.error(messageOf(r.error), "Could not undo");
          announceCountsChanged();
          await onChanged();
        }),
    });
    await onChanged();
  };

  return (
    <div className="p-4 sm:p-5">
      <h3 className="text-[14px] font-medium">Categories</h3>
      {missing.length === 0 ? (
        <p className="mt-1 text-[13.5px] text-muted">
          Your profile already lists every category {p.name} does{shared.length ? `: ${list(shared)}` : ""}.
        </p>
      ) : (
        <>
          <p className="mt-1 max-w-[62ch] text-[13.5px] text-muted">
            Google shows a business for searches that match its categories. {p.name} lists{" "}
            {missing.length === 1 ? "one you don't" : `${missing.length} you don't`}. Tick the ones that describe your business.
          </p>
          <ul className="mt-3 space-y-1">
            {missing.map((c) => (
              <li key={c}>
                <label
                  className={cn(
                    "flex cursor-pointer items-center gap-2.5 rounded-lg px-2 py-1.5 text-[13.5px] hover:bg-hover",
                    keep.includes(c) && "bg-hover",
                  )}
                >
                  <Checkbox checked={keep.includes(c)} onChange={(v) => flip(c, v)} label={c} disabled={!keep.includes(c) && full} />
                  {c}
                </label>
              </li>
            ))}
          </ul>
          {shared.length > 0 && <p className="mt-2 px-2 text-[12.5px] text-muted">You both list {list(shared)}.</p>}
          {limit && <p className="mt-2 px-2 text-[12.5px] text-warn">{limit}</p>}
          <div className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-2">
            {!p.profileLinked ? (
              <p className="text-[13px] text-muted">
                <Link to={href("/seo/settings")} className="text-fg underline underline-offset-2">
                  Link your Google Business Profile
                </Link>{" "}
                to add categories to it.
              </p>
            ) : (
              <>
                <Button size="sm" onClick={() => void add()} disabled={busy || keep.length === 0}>
                  {busy
                    ? "Adding…"
                    : keep.length === 0
                      ? "Tick a category to add"
                      : mayPublish
                        ? `Add ${keep.length === 1 ? "it" : keep.length} to your Google profile`
                        : "Put on the To-do list"}
                </Button>
                <span className="text-[12.5px] text-muted">
                  {mayPublish ? "Goes to Google straight away. You can undo it." : "Someone who may change the profile sends it."}
                </span>
              </>
            )}
            <Feedback {...fb.props} />
          </div>
        </>
      )}
    </div>
  );
}

// ---------- Services: draft on request, then the To-do card ----------

function Services({ p }: { p: PlaceInsight }) {
  const { orgId, location, can } = useSeo();
  const fb = useFeedback();
  const [busy, setBusy] = useState(false);
  const [todo, setTodo] = useState<Todo | null>(null);
  if (!p.topics.length) return null;
  const load = async (id: string) => {
    const r = await locationApi(orgId, location.id).todos.get();
    setTodo(r.data?.open.find((t) => t.id === id) ?? null);
  };
  const suggest = async () => {
    setBusy(true);
    fb.clear();
    const r = await locationApi(orgId, location.id).places({ placeId: p.id }).suggest.post();
    setBusy(false);
    if (r.error) return fb.fail(messageOf(r.error), "Could not draft them");
    if (!r.data.services) return fb.fail("They're already on your profile, or none of them is a service.", "Nothing to add");
    announceCountsChanged();
    await load(r.data.services);
  };
  return (
    <div className="p-4 sm:p-5">
      <h3 className="text-[14px] font-medium">Services</h3>
      <p className="mt-1 max-w-[62ch] text-[13.5px] text-muted">
        Its customers mention {list(p.topics.slice(0, 8))} in its Google reviews. The services among them that your profile doesn't list can
        go on it, each with a description that names the service and your city.
      </p>
      {todo ? (
        <div className="mt-3">
          <ActionList variant="list" open={[todo]} openId={todo.id} onChange={() => load(todo.id)} empty={null} />
        </div>
      ) : (
        can("track") &&
        p.profileLinked && (
          <div className="mt-3 flex flex-wrap items-center gap-3">
            <Button size="sm" variant="secondary" onClick={() => void suggest()} disabled={busy}>
              {busy ? "Drafting…" : "Draft services from these"}
            </Button>
            <Feedback {...fb.props} />
          </div>
        )
      )}
    </div>
  );
}
