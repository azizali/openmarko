import type { ReactNode } from "react";
import { Link } from "react-router";
import { ChevronLeft } from "lucide-react";

export function Page({
  title,
  back,
  aside,
  children,
}: {
  title: string;
  back?: { to: string; label: string };
  aside?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="mx-auto w-full max-w-3xl px-4 py-6 sm:px-6 lg:py-8">
      {back && (
        <Link to={back.to} className="mb-3 inline-flex items-center gap-1 text-[13px] text-muted hover:text-fg">
          <ChevronLeft size={15} aria-hidden />
          {back.label}
        </Link>
      )}
      <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
        <h1 className="font-serif text-[26px] leading-tight sm:text-[30px]">{title}</h1>
        {aside}
      </div>
      {children}
    </div>
  );
}
