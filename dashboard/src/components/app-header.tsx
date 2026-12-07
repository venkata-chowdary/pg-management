"use client";

import { BellIcon, LogOutIcon } from "lucide-react";

import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { signOutAction } from "@/app/(auth)/actions";

export function AppHeader({ workspaceName, userEmail }: { workspaceName: string; userEmail: string }) {
  const initials = workspaceName
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((word) => word[0].toUpperCase())
    .join("");

  return (
    <header className="sticky top-0 z-10 flex min-h-[60px] items-center gap-1 border-b bg-card px-4">
      <h1 className="min-w-0 flex-1 truncate text-[17px] leading-6 font-semibold">{workspaceName}</h1>
      <button
        type="button"
        aria-label="Notifications"
        className="flex size-11 items-center justify-center rounded-xl outline-none hover:bg-accent focus-visible:ring-3 focus-visible:ring-accent"
      >
        <BellIcon className="size-[22px]" strokeWidth={1.75} />
      </button>
      <DropdownMenu>
        <DropdownMenuTrigger
          aria-label="Account menu"
          className="flex size-11 items-center justify-center rounded-full outline-none focus-visible:ring-3 focus-visible:ring-accent"
        >
          <Avatar className="size-10">
            <AvatarFallback className="bg-accent text-sm font-bold text-accent-foreground">{initials}</AvatarFallback>
          </Avatar>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="min-w-56">
          <div className="px-2 py-1.5">
            <p className="text-[13px] leading-[18px] text-muted-foreground">Signed in as</p>
            <p className="truncate text-sm font-semibold">{userEmail}</p>
          </div>
          <DropdownMenuSeparator />
          <DropdownMenuItem onClick={() => signOutAction()} className="min-h-11 gap-2 text-sm font-semibold">
            <LogOutIcon />
            Sign out
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </header>
  );
}
