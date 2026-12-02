// What a term means, behind a small (i) beside it: a column header, a figure's label. It opens on hover after a short
// pause, at once on keyboard focus, and on a tap (phones have no hover); Escape, a tap elsewhere or leaving closes it.
// The note goes to the body, so a card that scrolls sideways (a wide table) doesn't clip it, and the button names it
// for a screen reader through aria-describedby.
import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { Info } from "lucide-react";
import { cn } from "./ui";

const delay = 150;
const width = 288; // w-72
const margin = 12;

export function InfoTip({ label, children, className }: { label: string; children: ReactNode; className?: string }) {
  const id = useId();
  const button = useRef<HTMLButtonElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const [at, setAt] = useState<{ top: number; left: number } | null>(null);

  const open = () => {
    const r = button.current?.getBoundingClientRect();
    if (!r) return;
    const left = Math.min(Math.max(margin, r.left + r.width / 2 - width / 2), window.innerWidth - width - margin);
    setAt({ top: r.bottom + 6, left });
  };
  const close = () => {
    clearTimeout(timer.current);
    setAt(null);
  };

  const shown = at !== null;
  useEffect(() => {
    if (!shown) return;
    const hide = () => setAt(null);
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && hide();
    const onDown = (e: PointerEvent) => !button.current?.contains(e.target as Node) && hide();
    window.addEventListener("keydown", onKey);
    window.addEventListener("pointerdown", onDown);
    window.addEventListener("scroll", hide, true);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("pointerdown", onDown);
      window.removeEventListener("scroll", hide, true);
    };
  }, [shown]);
  useEffect(() => () => clearTimeout(timer.current), []);

  return (
    <>
      <button
        ref={button}
        type="button"
        aria-label={`What "${label}" means`}
        aria-describedby={at ? id : undefined}
        onPointerEnter={(e) => {
          if (e.pointerType === "mouse") timer.current = setTimeout(open, delay);
        }}
        onPointerLeave={(e) => e.pointerType === "mouse" && close()}
        onFocus={open}
        onBlur={close}
        onClick={(e) => {
          e.stopPropagation();
          if (at) close();
          else open();
        }}
        className={cn(
          "inline-flex size-4 shrink-0 items-center justify-center rounded-full text-subtle hover:text-fg focus-visible:text-fg",
          className,
        )}
      >
        <Info size={13} aria-hidden />
      </button>
      {at &&
        createPortal(
          <div
            id={id}
            role="tooltip"
            className="anim-tip fixed z-50 w-72 rounded-md bg-ink px-3 py-2 text-left text-[12.5px] leading-normal font-normal text-on-ink shadow-float"
            style={{ top: at.top, left: at.left }}
          >
            {children}
          </div>,
          document.body,
        )}
    </>
  );
}
