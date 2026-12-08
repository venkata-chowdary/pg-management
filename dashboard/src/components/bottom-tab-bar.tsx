"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

import { navItems } from "@/components/nav-items";

export function BottomTabBar({ notVerifiedCount }: { notVerifiedCount: number }) {
  const pathname = usePathname();

  return (
    <nav
      aria-label="Main"
      className="fixed inset-x-0 bottom-0 z-20 flex border-t bg-card pb-[env(safe-area-inset-bottom)] min-[1120px]:hidden"
    >
      {navItems.map((item) => {
        const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
        return (
          <Link
            key={item.href}
            href={item.href}
            aria-current={active ? "page" : undefined}
            className={`relative flex min-h-14 flex-1 flex-col items-center justify-center gap-0.5 text-[11px] leading-[14px] font-semibold outline-none focus-visible:bg-accent ${
              active ? "text-primary" : "text-muted-foreground"
            }`}
          >
            <item.icon className="size-[22px]" strokeWidth={1.75} />
            {item.shortLabel}
            {item.href === "/payments" && notVerifiedCount > 0 ? (
              <span className="absolute top-1.5 left-1/2 ml-2 min-w-[18px] rounded-full bg-status-not-verified px-1 text-center text-[11px] leading-[18px] font-bold text-white">
                {notVerifiedCount}
              </span>
            ) : null}
          </Link>
        );
      })}
    </nav>
  );
}
