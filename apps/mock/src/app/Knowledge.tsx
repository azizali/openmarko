import { useState, type ReactNode } from "react";
import { Link } from "react-router";
import { FileText, Globe, ImagePlus, Star, Store, X } from "lucide-react";
import { Select, Toggle, cn, fieldClass } from "../components/ui";
import { ChipEdit } from "./Business";
import { business } from "./data";
import { fileToImage } from "./images";
import { platforms } from "./pieces";
import { set, useStore, type ContentDefaults, type Knowledge } from "./store";
import { Button, Card, CardTitle } from "./ui";
import { voices } from "./writer";

// Two sections of Settings behind everything that is written. Knowledge: what the company told the app about itself
// (how it sounds, what is true of it, its photos). Content: how a piece goes out unless its author says otherwise.

const Row = ({ children }: { children: ReactNode }) => (
  <li className="flex flex-wrap items-center gap-x-4 gap-y-2 px-5 py-3.5">{children}</li>
);
const Two = ({ a, b }: { a: ReactNode; b?: ReactNode }) => (
  <span className="min-w-0 flex-1 basis-48">
    <span className="block font-medium">{a}</span>
    {b && <span className="block text-[13px] text-muted">{b}</span>}
  </span>
);
const remove = "grid size-8 shrink-0 place-items-center rounded-lg text-subtle hover:bg-hover hover:text-fg";

export function KnowledgeSettings() {
  const s = useStore();
  const k = s.knowledge;
  const put = (next: Partial<Knowledge>) => set({ knowledge: { ...k, ...next } });
  const [note, setNote] = useState("");

  return (
    <>
      <Card>
        <CardTitle>How you sound</CardTitle>
        <div className="space-y-5 p-5">
          <div role="radiogroup" aria-label="Voice" className="grid gap-2 sm:grid-cols-3">
            {(Object.keys(voices) as Knowledge["voice"][]).map((v) => (
              <button
                key={v}
                role="radio"
                aria-checked={k.voice === v}
                onClick={() => put({ voice: v })}
                className={cn(
                  "rounded-xl border p-3.5 text-left transition-colors duration-150",
                  k.voice === v ? "border-ink bg-hover" : "border-line hover:border-line-strong",
                )}
              >
                <span className="block font-medium">{voices[v].label}</span>
                <span className="mt-1 block text-[13px] text-muted">“{voices[v].sample}”</span>
              </button>
            ))}
          </div>
          <div>
            <p className="mb-2 text-[13px] text-muted">Words that never go out</p>
            <ChipEdit items={k.avoid} onChange={(avoid) => put({ avoid })} add="Add a word" placeholder="A word or phrase" />
          </div>
        </div>
      </Card>

      <Card>
        <CardTitle>What is known about {business.name}</CardTitle>
        <ul className="divide-y divide-line">
          <Row>
            <Globe size={16} className="shrink-0 text-muted" aria-hidden />
            <Two a="Your website" b={`14 pages of ${business.website}, read again every week`} />
          </Row>
          <Row>
            <Store size={16} className="shrink-0 text-muted" aria-hidden />
            <Two a="Your Google profile" b="Services, hours, towns served" />
            <Link
              to="/settings/business"
              className="text-[13px] text-muted underline decoration-line-strong underline-offset-4 hover:text-fg"
            >
              Open
            </Link>
          </Row>
          <Row>
            <Star size={16} className="shrink-0 text-muted" aria-hidden />
            <Two a="Your reviews" b="What customers say you do well, in their words" />
          </Row>
          {k.files.map((f) => (
            <Row key={f}>
              <FileText size={16} className="shrink-0 text-muted" aria-hidden />
              <Two a={f} b="A file you added" />
              <button onClick={() => put({ files: k.files.filter((x) => x !== f) })} aria-label={`Remove ${f}`} className={remove}>
                <X size={15} aria-hidden />
              </button>
            </Row>
          ))}
        </ul>
        <div className="border-t border-line px-5 py-3.5">
          <label className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg border border-line bg-surface px-3 text-[13px] font-medium shadow-card focus-within:border-line-strong hover:border-line-strong hover:bg-hover">
            <input
              type="file"
              multiple
              accept=".pdf,.doc,.docx,.txt,.md"
              className="sr-only"
              onChange={(e) => {
                const names = [...(e.target.files ?? [])].map((f) => f.name);
                put({ files: [...new Set([...k.files, ...names])] });
                e.target.value = "";
              }}
            />
            <FileText size={14} aria-hidden />
            Add a file
          </label>
          <span className="ml-3 text-[13px] text-muted">A price list, a brochure, your warranty.</span>
        </div>
      </Card>

      <Card>
        <CardTitle>Things to know</CardTitle>
        <ul className="divide-y divide-line">
          {k.notes.map((n) => (
            <Row key={n}>
              <span className="min-w-0 flex-1">{n}</span>
              <button onClick={() => put({ notes: k.notes.filter((x) => x !== n) })} aria-label={`Remove “${n}”`} className={remove}>
                <X size={15} aria-hidden />
              </button>
            </Row>
          ))}
        </ul>
        <form
          className="flex flex-wrap gap-2 border-t border-line p-5"
          onSubmit={(e) => {
            e.preventDefault();
            const v = note.trim();
            if (v && !k.notes.includes(v)) put({ notes: [...k.notes, v] });
            setNote("");
          }}
        >
          <input
            value={note}
            onChange={(e) => setNote(e.target.value)}
            aria-label="Something to know"
            placeholder="A price, a promise, something you always say"
            className={fieldClass("sm", "min-w-0 flex-1 basis-56")}
          />
          <Button tone="ink" size="sm" type="submit" disabled={!note.trim()}>
            Add
          </Button>
        </form>
      </Card>

      <Card>
        <CardTitle
          right={
            <label className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg border border-line bg-surface px-3 text-[13px] font-medium shadow-card focus-within:border-line-strong hover:border-line-strong hover:bg-hover">
              <input
                type="file"
                multiple
                accept="image/*"
                className="sr-only"
                onChange={async (e) => {
                  const urls = await Promise.all([...(e.target.files ?? [])].map((f) => fileToImage(f)));
                  put({ photos: [...urls, ...k.photos].slice(0, 12) });
                  e.target.value = "";
                }}
              />
              <ImagePlus size={14} aria-hidden />
              Add photos
            </label>
          }
        >
          Your photos
        </CardTitle>
        {k.photos.length ? (
          <ul className="grid grid-cols-3 gap-2 p-5 sm:grid-cols-6">
            {k.photos.map((url) => (
              <li key={url} className="relative">
                <img src={url} alt="" className="aspect-square w-full rounded-lg border border-line object-cover" />
                <button
                  onClick={() => put({ photos: k.photos.filter((x) => x !== url) })}
                  aria-label="Remove this photo"
                  className="absolute top-1 right-1 grid size-6 place-items-center rounded-full bg-ink text-on-ink hover:opacity-85"
                >
                  <X size={12} aria-hidden />
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="p-5 text-muted">Your van, your team, finished jobs. A post uses one of these before a picture is made for it.</p>
        )}
      </Card>
    </>
  );
}

export function ContentSettings() {
  const s = useStore();
  const c = s.content;
  const put = (next: Partial<ContentDefaults>) => set({ content: { ...c, ...next } });
  return (
    <>
      <Card>
        <ul className="divide-y divide-line">
          <Row>
            <Two a="Where a post goes" b="Ticked to begin with on a new post" />
            <span className="flex flex-wrap gap-x-4 gap-y-1.5">
              {platforms.map((pl) => {
                const off = pl !== "Google profile" && !s.connected.fb;
                return (
                  <label key={pl} className={cn("flex items-center gap-2 text-[13.5px]", off && "text-subtle")}>
                    <input
                      type="checkbox"
                      className="size-4 accent-[var(--ink)]"
                      disabled={off}
                      checked={c.platforms.includes(pl)}
                      onChange={(e) =>
                        put({
                          platforms: e.target.checked ? [...c.platforms, pl] : c.platforms.filter((x) => x !== pl),
                        })
                      }
                    />
                    {pl}
                  </label>
                );
              })}
            </span>
          </Row>
          <Row>
            <Two a="Time it goes out" b="On the day it is set for" />
            <input
              type="time"
              aria-label="Time it goes out"
              value={c.time}
              onChange={(e) => put({ time: e.target.value || "09:00" })}
              className={fieldClass("sm", "w-auto")}
            />
          </Row>
          <Row>
            <Two a="Button on a Google post" b="Under every post on your Google profile" />
            <Select
              size="sm"
              aria-label="Button on a Google post"
              value={c.button}
              onChange={(e) => put({ button: e.target.value as ContentDefaults["button"] })}
              className="w-36"
            >
              {["Call now", "Book", "Learn more", "None"].map((b) => (
                <option key={b}>{b}</option>
              ))}
            </Select>
          </Row>
          <Row>
            <Two a="Hashtags on Instagram" b="Three that fit, added under the caption" />
            <Toggle checked={c.hashtags} onChange={(hashtags) => put({ hashtags })} label="Hashtags on Instagram" />
          </Row>
          <Row>
            <Two a="When a post has no photo" b="For posts the playbooks write. Yours keep what you give them." />
            <Select
              size="sm"
              aria-label="When a post has no photo"
              value={c.picture}
              onChange={(e) => put({ picture: e.target.value as ContentDefaults["picture"] })}
              className="w-52"
            >
              <option value="mine">Use one of my photos</option>
              <option value="make">Make a picture for it</option>
              <option value="none">Leave it without</option>
            </Select>
          </Row>
        </ul>
      </Card>
      <p className="text-[13px] text-muted">
        How it is written comes from{" "}
        <Link to="/settings/knowledge" className="underline decoration-line-strong underline-offset-4 hover:text-fg">
          Knowledge
        </Link>
        .
      </p>
    </>
  );
}
