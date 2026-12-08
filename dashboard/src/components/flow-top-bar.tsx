import Link from "next/link";
import { ReactNode } from "react";
import { ChevronLeftIcon } from "lucide-react";

export function FlowTopBar({ title, backHref, children }: { title: string; backHref: string; children?: ReactNode }) {
  return (
    <header className="sticky top-0 z-10 flex min-h-[60px] items-center gap-1 border-b bg-card px-2">
      <Link
        href={backHref}
        aria-label="Back"
        className="flex size-11 items-center justify-center rounded-xl outline-none hover:bg-accent focus-visible:ring-3 focus-visible:ring-accent"
      >
        <ChevronLeftIcon className="size-[22px]" strokeWidth={1.75} />
      </Link>
      <h1 className="min-w-0 flex-1 truncate text-[17px] leading-6 font-semibold">{title}</h1>
      {children}
    </header>
  );
}
