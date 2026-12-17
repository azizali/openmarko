import { useEffect, useRef, useState, type ReactNode } from "react";
import { Link, Navigate, useNavigate, useParams, useSearchParams } from "react-router";
import { Camera, Check, CircleAlert, ImagePlus, Images, Sparkles, X } from "lucide-react";
import { Segmented, Textarea, cn, fieldClass } from "../components/ui";
import { dayLabel } from "./content";
import { business } from "./data";
import { fileToImage, madeImage } from "./images";
import { TODAY, pieceTypes, platforms } from "./pieces";
import { FacebookPost, GooglePost, InstagramPost, SearchResult, WebsitePage } from "./Previews";
import { set, useStore, type OwnPiece } from "./store";
import { Button } from "./ui";
import { checks, draft, limits, voices, wording } from "./writer";

// Writing, on a page of its own: nothing but the piece on the left, and on the right the piece as each place will
// show it. On a phone the two are one column with a switch. Defaults (where it goes, the time, the button, hashtags)
// come from Settings › Content; what "Write it for me" knows comes from Settings › Knowledge.

type Draft = Omit<OwnPiece, "id">;

const kinds = (["social", "blog", "service", "area"] as const).map((id) => ({
  id,
  label: pieceTypes.find((t) => t.id === id)!.one,
}));

const clock = (time: string) => {
  const [h, m] = time.split(":").map(Number);
  return `${h % 12 || 12}:${String(m).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`;
};

const link = "text-[13px] text-muted underline decoration-line-strong underline-offset-4 hover:text-fg";

export default function Write() {
  const { id } = useParams();
  const [query] = useSearchParams();
  const nav = useNavigate();
  const s = useStore();
  const own = s.posts.find((p) => p.id === id);
  const can = (pl: string) => pl === "Google profile" || s.connected.fb;

  const [d, setD] = useState<Draft>(() =>
    own
      ? { ...own, time: own.time ?? s.content.time }
      : {
          type: "social",
          title: "",
          text: "",
          on: s.content.platforms.filter(can),
          date: query.get("date") ?? TODAY,
          time: s.content.time,
        },
  );
  const [pane, setPane] = useState<"write" | "preview">("write");
  const [tab, setTab] = useState("");
  const [about, setAbout] = useState("");
  const [from, setFrom] = useState<string[] | null>(null);

  if (id && !own) return <Navigate replace to="/content/all" />;

  const social = d.type === "social";
  const blog = d.type === "blog";
  const list = checks(d, s.knowledge, s.content);
  const must = list.find((c) => c.state === "must");
  const tabs = social ? platforms.filter((pl) => d.on.includes(pl)) : ["Your website", "Google search"];
  const showing = tabs.includes(tab) ? tab : tabs[0];
  const when = d.date === TODAY ? "Just now" : dayLabel(d.date);
  const patch = (next: Partial<Draft>) => setD({ ...d, ...next });

  const save = () => {
    if (must) return;
    const piece: OwnPiece = {
      ...d,
      id: own?.id ?? `own-${Date.now()}`,
      title: social ? "" : d.title.trim(),
      text: d.text.trim(),
      on: social ? d.on : ["Website"],
    };
    set({
      posts: own ? s.posts.map((p) => (p.id === own.id ? piece : p)) : [...s.posts, piece],
    });
    nav("/content/all");
  };

  return (
    <div className="min-h-dvh bg-surface">
      <header className="sticky top-0 z-20 border-b border-line bg-surface">
        <div className="mx-auto flex h-14 max-w-[1180px] items-center gap-3 px-4 sm:px-8">
          <Link
            to="/content/all"
            aria-label="Close without saving"
            className="-ml-2 grid size-9 shrink-0 place-items-center rounded-lg text-muted hover:bg-hover hover:text-fg"
          >
            <X size={18} aria-hidden />
          </Link>
          <p className="min-w-0 flex-1 truncate text-[14px] font-medium">{own ? "Change what you wrote" : "Write something"}</p>
          {must && <p className="hidden text-[13px] text-muted md:block">{must.text}</p>}
          {own && (
            <Button
              tone="ghost"
              size="sm"
              onClick={() => {
                set({ posts: s.posts.filter((p) => p.id !== own.id) });
                nav("/content/all");
              }}
            >
              Delete
            </Button>
          )}
          <Button tone="ink" size="sm" onClick={save} disabled={!!must}>
            {own ? "Save" : d.date === TODAY ? "Publish today" : "Schedule"}
          </Button>
        </div>
        <div className="flex justify-center border-t border-line py-2 lg:hidden">
          <Segmented
            label="Show"
            value={pane}
            onChange={setPane}
            options={[
              { id: "write", label: "Write" },
              { id: "preview", label: "Preview" },
            ]}
          />
        </div>
      </header>

      <div className="mx-auto grid max-w-[1180px] gap-10 px-4 pt-6 pb-24 sm:px-8 lg:grid-cols-2 lg:pt-10">
        {/* ---------- Write ---------- */}
        <div className={cn("min-w-0 space-y-7", pane !== "write" && "hidden lg:block")}>
          <div className="-mx-4 overflow-x-auto px-4 [scrollbar-width:none] sm:mx-0 sm:px-0">
            <Segmented label="What it is" value={d.type} onChange={(type) => patch({ type })} options={kinds} />
          </div>

          <div>
            {!social && (
              <Grow
                aria-label="Title"
                placeholder="Title"
                value={d.title}
                onChange={(title) => patch({ title })}
                className="mb-3 font-serif text-[28px] leading-[1.15] tracking-[-0.01em]"
              />
            )}
            <Grow
              aria-label="What it says"
              placeholder={social ? "What do you want to say?" : "Write the page here"}
              value={d.text}
              onChange={(text) => patch({ text })}
              className="min-h-32 text-[16px] leading-[1.6]"
            />
            <form
              className="mt-3 flex flex-wrap gap-2 border-t border-line pt-3"
              onSubmit={(e) => {
                e.preventDefault();
                const made = draft(d.type, about, s.knowledge);
                patch({ title: social ? "" : made.title, text: made.text });
                setFrom(made.from);
              }}
            >
              <input
                value={about}
                onChange={(e) => setAbout(e.target.value)}
                aria-label="What it should be about"
                placeholder="What should it be about? (you can leave this empty)"
                className={fieldClass("sm", "min-w-0 flex-1 basis-56")}
              />
              <Button size="sm" type="submit">
                <Sparkles size={14} aria-hidden />
                {d.text ? "Write it again" : "Write it for me"}
              </Button>
            </form>
            {from && (
              <p className="mt-2 text-[13px] text-muted">
                Written from {from.slice(0, -1).join(", ")} and {from[from.length - 1]}, in your voice (
                {voices[s.knowledge.voice].label.toLowerCase()}).{" "}
                <Link to="/settings/knowledge" className={link}>
                  Change what it knows
                </Link>
              </p>
            )}
          </div>

          <Part title="Photo">
            <PhotoField
              image={d.image}
              about={d.title || d.text.split(/[.?!\n]/)[0] || "Your business"}
              onChange={(image) => patch({ image })}
            />
          </Part>

          {social ? (
            <Part title="Where it goes">
              <div className="flex flex-wrap gap-x-5 gap-y-2">
                {platforms.map((pl) => (
                  <label key={pl} className={cn("flex items-center gap-2 text-[14px]", !can(pl) && "text-subtle")}>
                    <input
                      type="checkbox"
                      className="size-4 accent-[var(--ink)]"
                      disabled={!can(pl)}
                      checked={d.on.includes(pl)}
                      onChange={(e) =>
                        patch({
                          on: e.target.checked ? [...d.on, pl] : d.on.filter((x) => x !== pl),
                        })
                      }
                    />
                    {pl}
                  </label>
                ))}
              </div>
              {!s.connected.fb && (
                <button onClick={() => set({ connected: { ...s.connected, fb: true } })} className={cn(link, "mt-2")}>
                  Connect Facebook and Instagram
                </button>
              )}
            </Part>
          ) : (
            <Part title="Where it goes">
              <p className="text-[14px]">Your website, {business.website}</p>
            </Part>
          )}

          <Part title="When">
            <div className="flex flex-wrap items-center gap-2">
              <input
                type="date"
                aria-label="Day"
                min={own ? undefined : TODAY}
                value={d.date}
                onChange={(e) => patch({ date: e.target.value || TODAY })}
                className={fieldClass("md", "w-auto")}
              />
              <input
                type="time"
                aria-label="Time"
                value={d.time}
                onChange={(e) => patch({ time: e.target.value || s.content.time })}
                className={fieldClass("md", "w-auto")}
              />
              <span className="text-[13px] text-muted">
                {dayLabel(d.date)} at {clock(d.time)}
              </span>
            </div>
          </Part>

          <Part title="Before it goes out">
            <ul className="space-y-1.5">
              {list.map((c) => (
                <li key={c.text} className="flex items-start gap-2 text-[14px]">
                  {c.state === "ok" ? (
                    <Check size={16} className="mt-0.5 shrink-0 text-good" aria-hidden />
                  ) : (
                    <CircleAlert size={16} className={cn("mt-0.5 shrink-0", c.state === "must" ? "text-bad" : "text-warn")} aria-hidden />
                  )}
                  <span className={cn(c.state === "ok" && "text-muted")}>{c.text}</span>
                </li>
              ))}
            </ul>
          </Part>
        </div>

        {/* ---------- Preview ---------- */}
        <div className={cn("min-w-0", pane !== "preview" && "hidden lg:block")}>
          <div className="rounded-2xl bg-bg p-4 sm:p-6 lg:sticky lg:top-24">
            {tabs.length === 0 ? (
              <p className="py-16 text-center text-muted">Tick where it goes to see it there.</p>
            ) : (
              <>
                <div className="mb-5 flex justify-center">
                  <Segmented label="Preview" value={showing} onChange={setTab} options={tabs.map((t) => ({ id: t, label: t }))} />
                </div>
                {showing === "Google profile" && (
                  <GooglePost text={wording(d, showing, s.content)} image={d.image} when={when} button={s.content.button} />
                )}
                {showing === "Facebook" && <FacebookPost text={wording(d, showing, s.content)} image={d.image} when={when} />}
                {showing === "Instagram" && <InstagramPost text={wording(d, showing, s.content)} image={d.image} />}
                {showing === "Your website" && (
                  <WebsitePage title={d.title} text={d.text} image={d.image} blog={blog} when={dayLabel(d.date)} />
                )}
                {showing === "Google search" && <SearchResult title={d.title} text={d.text} blog={blog} />}
                {social && (
                  <Own platform={showing} d={d} count={wording(d, showing, s.content).length} onChange={(per) => patch({ per })} />
                )}
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

function Part({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section>
      <h2 className="mb-2.5 text-[13px] font-medium text-muted">{title}</h2>
      {children}
    </section>
  );
}

/** A text box with no frame that grows with what is typed. */
function Grow({
  value,
  onChange,
  className,
  ...rest
}: {
  value: string;
  onChange: (v: string) => void;
  className?: string;
  placeholder?: string;
  "aria-label": string;
}) {
  const ref = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${el.scrollHeight}px`;
  }, [value]);
  return (
    <textarea
      {...rest}
      ref={ref}
      rows={1}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      className={cn("block w-full resize-none bg-transparent outline-none placeholder:text-subtle", className)}
    />
  );
}

/** Under a post's preview: how long it is there, and wording for that place alone. */
function Own({
  platform,
  d,
  count,
  onChange,
}: {
  platform: string;
  d: Draft;
  count: number;
  onChange: (per: Record<string, string> | undefined) => void;
}) {
  const mine = d.per?.[platform];
  const without = () => {
    const { [platform]: _, ...rest } = d.per ?? {};
    return Object.keys(rest).length ? rest : undefined;
  };
  return (
    <div className="mx-auto mt-4 max-w-[400px] text-[13px] text-muted">
      <p className="num">
        {count.toLocaleString("en-US")} of {limits[platform].toLocaleString("en-US")} characters
      </p>
      {mine === undefined ? (
        <button onClick={() => onChange({ ...d.per, [platform]: d.text })} className={cn(link, "mt-1.5")}>
          Change the wording for {platform} only
        </button>
      ) : (
        <>
          <Textarea
            rows={4}
            aria-label={`Wording for ${platform}`}
            value={mine}
            onChange={(e) => onChange({ ...d.per, [platform]: e.target.value })}
            className="mt-2"
          />
          <button onClick={() => onChange(without())} className={cn(link, "mt-1.5")}>
            Use the same wording as everywhere else
          </button>
        </>
      )}
    </div>
  );
}

// ---------- Photo ----------

function PhotoField({ image, about, onChange }: { image?: string; about: string; onChange: (image: string | undefined) => void }) {
  const s = useStore();
  const [open, setOpen] = useState<"make" | "mine" | null>(null);
  const [prompt, setPrompt] = useState("");
  const [n, setN] = useState(0);

  // A photo from the device is used, and kept with the company's photos for next time.
  const take = async (files: FileList | null) => {
    if (!files?.[0]) return;
    const url = await fileToImage(files[0]);
    onChange(url);
    set((st) => ({
      knowledge: {
        ...st.knowledge,
        photos: [url, ...st.knowledge.photos].slice(0, 12),
      },
    }));
    setOpen(null);
  };
  const btn =
    "inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg border border-line bg-surface px-3 text-[13.5px] font-medium shadow-card transition-colors duration-150 focus-within:border-line-strong hover:border-line-strong hover:bg-hover";
  const file = (capture?: boolean) => (
    <input
      type="file"
      accept="image/*"
      capture={capture ? "environment" : undefined}
      className="sr-only"
      onChange={(e) => {
        take(e.target.files);
        e.target.value = "";
      }}
    />
  );

  return (
    <div>
      {image && (
        <div className="relative mb-3 w-fit">
          <img
            src={image}
            alt="The photo that goes with it"
            className="block h-48 w-auto max-w-full rounded-xl border border-line object-cover"
          />
          <button
            onClick={() => onChange(undefined)}
            aria-label="Remove the photo"
            className="absolute top-2 right-2 grid size-8 place-items-center rounded-full bg-ink text-on-ink shadow-float hover:opacity-85"
          >
            <X size={15} aria-hidden />
          </button>
        </div>
      )}
      <div className="flex flex-wrap gap-2">
        <label className={btn}>
          {file()}
          <ImagePlus size={15} aria-hidden />
          {image ? "Choose another" : "Add a photo"}
        </label>
        <label className={btn}>
          {file(true)}
          <Camera size={15} aria-hidden />
          Take a photo
        </label>
        <button
          className={cn(btn, open === "make" && "border-ink")}
          aria-expanded={open === "make"}
          onClick={() => {
            setOpen(open === "make" ? null : "make");
            if (!prompt) setPrompt(about.trim());
          }}
        >
          <Sparkles size={15} aria-hidden />
          Make one
        </button>
        {s.knowledge.photos.length > 0 && (
          <button
            className={cn(btn, open === "mine" && "border-ink")}
            aria-expanded={open === "mine"}
            onClick={() => setOpen(open === "mine" ? null : "mine")}
          >
            <Images size={15} aria-hidden />
            Your photos
          </button>
        )}
      </div>

      {open === "make" && (
        <form
          className="mt-3 flex flex-wrap gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            onChange(madeImage(prompt || about, n));
            setN(n + 1);
          }}
        >
          <input
            autoFocus
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            aria-label="What the picture shows"
            placeholder="What should the picture show?"
            className={fieldClass("md", "min-w-0 flex-1 basis-56")}
          />
          <Button type="submit">{n ? "Try another" : "Make it"}</Button>
          <p className="basis-full text-[12.5px] text-subtle">In this mock the picture is a stand-in drawing.</p>
        </form>
      )}

      {open === "mine" && (
        <ul className="mt-3 grid grid-cols-4 gap-2 sm:grid-cols-6">
          {s.knowledge.photos.map((url) => (
            <li key={url}>
              <button
                onClick={() => {
                  onChange(url);
                  setOpen(null);
                }}
                aria-label="Use this photo"
                className="block overflow-hidden rounded-lg border border-line hover:border-ink"
              >
                <img src={url} alt="" className="aspect-square w-full object-cover" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
