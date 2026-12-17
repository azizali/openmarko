import type { ReactNode } from "react";
import { Bookmark, Globe, Heart, ImageIcon, MessageCircle, MoreHorizontal, Send, Share2, ThumbsUp } from "lucide-react";
import { cn } from "../components/ui";
import { business } from "./data";

// A piece as its reader will see it, one drawing per place it goes: a post on the Google profile, on Facebook and on
// Instagram; a page on the website and its result on Google search. Each follows that place's own rules (where the
// text is cut, how the photo is cropped, what sits under it), and is drawn in that place's light colours whatever
// the app's theme.

const handle = business.website.replace(/\..*$/, "");

/** Cut at a word, the way a feed does before "more". */
function cut(text: string, max: number) {
  if (text.length <= max) return { shown: text, more: false };
  const at = text.lastIndexOf(" ", max);
  return {
    shown: text.slice(0, at > max * 0.6 ? at : max).trimEnd(),
    more: true,
  };
}

function Avatar({ size = 36, ring }: { size?: number; ring?: boolean }) {
  return (
    <span
      className={cn(
        "grid shrink-0 place-items-center rounded-full bg-[#1f3a5f] font-semibold text-white",
        ring && "outline-2 outline-offset-2 outline-[#d6249f]",
      )}
      style={{ width: size, height: size, fontSize: size * 0.42 }}
      aria-hidden
    >
      {business.name[0]}
    </span>
  );
}

/** The photo, cropped to the shape the platform shows, or the gap where one would be. */
function Photo({ src, ratio, empty }: { src?: string; ratio: string; empty?: ReactNode }) {
  if (!src && !empty) return null;
  return src ? (
    <img src={src} alt="" className="block w-full object-cover" style={{ aspectRatio: ratio }} />
  ) : (
    <div className="grid w-full place-items-center bg-[#f0f2f5] px-6 text-center text-[13px] text-[#65676b]" style={{ aspectRatio: ratio }}>
      <span>
        <ImageIcon size={22} className="mx-auto mb-2" aria-hidden />
        {empty}
      </span>
    </div>
  );
}

const frame =
  "mx-auto w-full max-w-[400px] overflow-hidden rounded-xl border border-[#dadce0] bg-white text-left text-[#1c1e21] shadow-card";

/** A post in the Updates of the Google Business Profile: photo 4:3, the text, then its button. */
export function GooglePost({ text, image, when, button }: { text: string; image?: string; when: string; button: string }) {
  const { shown, more } = cut(text, 250);
  return (
    <div className={frame}>
      <div className="flex items-center gap-3 px-4 pt-4 pb-3">
        <Avatar />
        <span className="min-w-0">
          <span className="block truncate text-[14px] font-medium text-[#202124]">{business.name}</span>
          <span className="block text-[12px] text-[#70757a]">{when}</span>
        </span>
      </div>
      <Photo src={image} ratio="4 / 3" />
      <p className="px-4 pt-3 text-[14px] leading-[1.45] whitespace-pre-line text-[#3c4043]">
        {shown || "Your post will show here."}
        {more && <span className="text-[#1a73e8]">… More</span>}
      </p>
      <div className="px-4 pt-3 pb-4">
        {button !== "None" && (
          <span className="inline-flex h-9 items-center rounded-full border border-[#dadce0] px-4 text-[14px] font-medium text-[#1a73e8]">
            {button}
          </span>
        )}
      </div>
    </div>
  );
}

/** A post in the Facebook feed: the text first, cut after about 480 characters, then the photo. */
export function FacebookPost({ text, image, when }: { text: string; image?: string; when: string }) {
  const { shown, more } = cut(text, 480);
  const act = "flex flex-1 items-center justify-center gap-1.5 py-2";
  return (
    <div className={cn(frame, "border-[#ced0d4]")}>
      <div className="flex items-center gap-2.5 px-3 pt-3">
        <Avatar size={40} />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[15px] font-semibold">{business.name}</span>
          <span className="flex items-center gap-1 text-[13px] text-[#65676b]">
            {when} · <Globe size={12} aria-hidden />
          </span>
        </span>
        <MoreHorizontal size={20} className="text-[#65676b]" aria-hidden />
      </div>
      <p className="px-3 py-2.5 text-[15px] leading-[1.35] whitespace-pre-line">
        {shown || "Your post will show here."}
        {more && <span className="font-semibold text-[#65676b]">… See more</span>}
      </p>
      <Photo src={image} ratio="1.25 / 1" />
      <div className="mx-3 flex border-t border-[#ced0d4] text-[14px] font-semibold text-[#65676b]">
        <span className={act}>
          <ThumbsUp size={17} aria-hidden /> Like
        </span>
        <span className={act}>
          <MessageCircle size={17} aria-hidden /> Comment
        </span>
        <span className={act}>
          <Share2 size={17} aria-hidden /> Share
        </span>
      </div>
    </div>
  );
}

/** A post in the Instagram feed: the photo first and square, the caption cut after 125 characters. */
export function InstagramPost({ text, image }: { text: string; image?: string }) {
  const { shown, more } = cut(text.replace(/\n+/g, " "), 125);
  return (
    <div className={cn(frame, "border-[#dbdbdb] text-[#262626]")}>
      <div className="flex items-center gap-2.5 px-3 py-2.5">
        <Avatar size={30} ring />
        <span className="flex-1 truncate text-[14px] font-semibold">{handle}</span>
        <MoreHorizontal size={20} aria-hidden />
      </div>
      <Photo src={image} ratio="1 / 1" empty="Instagram needs a photo. Add one and it will show here." />
      <div className="flex items-center gap-4 px-3 pt-2.5">
        <Heart size={23} aria-hidden />
        <MessageCircle size={23} aria-hidden />
        <Send size={22} aria-hidden />
        <Bookmark size={23} className="ml-auto" aria-hidden />
      </div>
      <p className="px-3 pt-2 pb-3.5 text-[14px] leading-[1.4]">
        <span className="font-semibold">{handle}</span> {shown || "Your caption will show here."}
        {more && <span className="text-[#737373]">… more</span>}
      </p>
    </div>
  );
}

const slug = (title: string) =>
  title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 48) || "new-page";

export const pathOf = (blog: boolean, title: string) => `${blog ? "/blog" : ""}/${slug(title)}`;

/** The page on the company's website, in a browser. */
export function WebsitePage({
  title,
  text,
  image,
  blog,
  when,
}: {
  title: string;
  text: string;
  image?: string;
  blog: boolean;
  when: string;
}) {
  return (
    <div className={cn(frame, "max-w-[560px]")}>
      <div className="flex items-center gap-2 border-b border-[#e4e4e7] bg-[#f4f4f5] px-3 py-2">
        <span className="flex gap-1.5" aria-hidden>
          {[0, 1, 2].map((i) => (
            <i key={i} className="size-2.5 rounded-full bg-[#d4d4d8]" />
          ))}
        </span>
        <span className="min-w-0 flex-1 truncate rounded-md bg-white px-2.5 py-1 text-[12px] text-[#52525b]">
          {business.website}
          {pathOf(blog, title)}
        </span>
      </div>
      <div className="flex items-center justify-between border-b border-[#f0f0f0] px-5 py-3 text-[13px]">
        <span className="font-semibold">{business.name}</span>
        <span className="rounded-md bg-[#1f3a5f] px-2.5 py-1 text-[12px] font-medium text-white">{business.phone}</span>
      </div>
      <article className="px-5 pt-5 pb-6">
        {blog && <p className="mb-1.5 text-[12px] text-[#71717a]">{when}</p>}
        <h3 className="font-serif text-[24px] leading-[1.15] tracking-[-0.01em] text-balance">{title || "Your title"}</h3>
        {image && <img src={image} alt="" className="mt-4 block aspect-[16/9] w-full rounded-lg object-cover" />}
        <div className="mt-4 space-y-3 text-[14.5px] leading-[1.6] text-[#3f3f46]">
          {(text || "What you write will show here.").split(/\n{2,}/).map((para, i) => (
            <p key={i} className="whitespace-pre-line">
              {para}
            </p>
          ))}
        </div>
      </article>
    </div>
  );
}

/** The page as a result on Google search: the title cut near 60 characters, the lines under it near 155. */
export function SearchResult({ title, text, blog }: { title: string; text: string; blog: boolean }) {
  const full = `${title || "Your title"} | ${business.name}`;
  const t = cut(full, 60);
  const d = cut(text.replace(/\s+/g, " ").trim(), 155);
  return (
    <div className={cn(frame, "max-w-[560px] px-5 py-4")}>
      <div className="flex items-center gap-3">
        <Avatar size={28} />
        <span className="min-w-0">
          <span className="block truncate text-[14px] text-[#202124]">{business.name}</span>
          <span className="block truncate text-[12px] text-[#4d5156]">
            https://{business.website}
            {pathOf(blog, title).replaceAll("/", " › ")}
          </span>
        </span>
      </div>
      <p className="mt-2 text-[20px] leading-[1.3] text-[#1a0dab]">
        {t.shown}
        {t.more && " ..."}
      </p>
      <p className="mt-1 text-[14px] leading-[1.58] text-[#4d5156]">
        {d.shown || "The first lines of the page show here."}
        {d.more && " ..."}
      </p>
    </div>
  );
}
