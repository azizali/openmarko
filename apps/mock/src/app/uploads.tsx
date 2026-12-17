import { useState, type ReactNode } from "react";
import { cn } from "../components/ui";

// Images picked in the mock. They stay on this device until the page is reloaded; nothing is sent anywhere.
const picked: Record<string, string[]> = {};

/** The images picked for a slot, and a way to add to or replace them. */
export function useImages(slot: string) {
  const [list, setList] = useState<string[]>(picked[slot] ?? []);
  const write = (next: string[]) => {
    picked[slot] = next;
    setList(next);
  };
  return {
    list,
    one: list[list.length - 1],
    add: (files: FileList | null) =>
      files?.length &&
      write([...list, ...[...files].map((f) => URL.createObjectURL(f))]),
    remove: (url: string) => write(list.filter((x) => x !== url)),
  };
}

/** A button that opens the file picker for images. */
export function Pick({
  onPick,
  multiple,
  className,
  children,
}: {
  onPick: (files: FileList | null) => void;
  multiple?: boolean;
  className?: string;
  children: ReactNode;
}) {
  return (
    <label
      className={cn(
        "inline-flex h-8 shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-line bg-surface px-3 text-[13px] font-medium whitespace-nowrap shadow-card transition-colors duration-150 focus-within:border-line-strong hover:border-line-strong hover:bg-hover",
        className,
      )}
    >
      <input
        type="file"
        accept="image/*"
        multiple={multiple}
        className="sr-only"
        onChange={(e) => {
          onPick(e.target.files);
          e.target.value = "";
        }}
      />
      {children}
    </label>
  );
}
