"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { IndianRupeeIcon } from "lucide-react";

import { navItems } from "@/components/nav-items";
import {
  Sidebar,
  SidebarContent,
  SidebarGroup,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
} from "@/components/ui/sidebar";

export function AppSidebar({ notVerifiedCount = 0 }: { notVerifiedCount?: number }) {
  const pathname = usePathname();

  return (
    <Sidebar>
      <SidebarHeader className="flex-row items-center gap-3 h-[61px] shrink-0 border-b border-sidebar-border px-5 py-0">
        <div className="flex size-9 items-center justify-center rounded-xl bg-primary text-primary-foreground">
          <IndianRupeeIcon className="size-5" strokeWidth={2.25} />
        </div>
        <span className="text-base leading-5 font-bold tracking-tight">Rent dashboard</span>
      </SidebarHeader>
      <SidebarContent>
        <SidebarGroup className="px-3 pt-5">
          <SidebarMenu className="gap-1">
            {navItems.map((item) => {
              const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
              return (
                <SidebarMenuItem key={item.href}>
                  <SidebarMenuButton
                    isActive={active}
                    render={<Link href={item.href} aria-current={active ? "page" : undefined} />}
                    className="group/nav relative h-11 gap-3 rounded-xl px-3.5 text-[15px] font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground data-active:bg-accent data-active:font-semibold data-active:text-accent-foreground data-active:before:absolute data-active:before:top-2.5 data-active:before:bottom-2.5 data-active:before:left-0 data-active:before:w-[3px] data-active:before:rounded-r-full data-active:before:bg-primary"
                  >
                    <item.icon strokeWidth={1.75} className="size-5 transition-colors group-data-active/nav:text-primary" />
                    <span>{item.label}</span>
                    {item.href === "/payments" && notVerifiedCount > 0 ? (
                      <span className="ml-auto min-w-[20px] rounded-full bg-status-not-verified px-1.5 text-center text-xs leading-5 font-bold text-white">
                        {notVerifiedCount}
                      </span>
                    ) : null}
                  </SidebarMenuButton>
                </SidebarMenuItem>
              );
            })}
          </SidebarMenu>
        </SidebarGroup>
      </SidebarContent>
    </Sidebar>
  );
}
