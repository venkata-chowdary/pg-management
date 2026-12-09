"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { AlertTriangleIcon, BellIcon, BellOffIcon, CheckIcon, EyeIcon, PhoneOffIcon, TriangleAlertIcon } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
import { Skeleton } from "@/components/ui/skeleton";
import { useTabletUp } from "@/hooks/use-tablet-up";
import { addDaysToIso, formatRupees, formatShortDate, formatTime, getTodayIso } from "@/lib/format";
import { createSupabaseBrowserClient } from "@/lib/supabase-browser";

type NotificationItem = {
  id: string;
  kind: string;
  body: string;
  created_at: string;
  read_at: string | null;
  related_tenant_id: string | null;
  related_rent_due_id: string | null;
};

const kindTiles: Record<string, { icon: typeof BellIcon; tile: string }> = {
  verification_failed: { icon: EyeIcon, tile: "bg-status-not-verified-soft text-status-not-verified" },
  grace_period_passed: { icon: AlertTriangleIcon, tile: "bg-status-overdue-soft text-status-overdue" },
  payment_confirmed: { icon: CheckIcon, tile: "bg-status-paid-soft text-status-paid" },
  whatsapp_disconnected: { icon: PhoneOffIcon, tile: "bg-status-overdue-soft text-status-overdue" },
  messaging_paused: { icon: PhoneOffIcon, tile: "bg-status-overdue-soft text-status-overdue" },
  workflow_failure: { icon: TriangleAlertIcon, tile: "bg-warning-soft text-warning" },
};

function formatWhen(createdAt: string) {
  const minutes = Math.floor((Date.now() - new Date(createdAt).getTime()) / 60000);
  if (minutes < 1) return "Just now";
  if (minutes < 60) return `${minutes}m ago`;
  const createdDay = getTodayIso(new Date(createdAt));
  const today = getTodayIso();
  if (createdDay === today) return formatTime(createdAt);
  if (createdDay === addDaysToIso(today, -1)) return "Yesterday";
  const daysAgo = Math.round((new Date(`${today}T00:00:00Z`).getTime() - new Date(`${createdDay}T00:00:00Z`).getTime()) / 86400000);
  return daysAgo < 7 ? `${daysAgo} days ago` : formatShortDate(createdAt);
}

export function NotificationsBell({ workspaceId, unreadCount }: { workspaceId: string; unreadCount: number }) {
  const router = useRouter();
  const tabletUp = useTabletUp();
  const [open, setOpen] = useState(false);
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");
  const [items, setItems] = useState<NotificationItem[]>([]);
  const [rents, setRents] = useState<Record<string, { amount: number; daysLate: number }>>({});
  const [reloadKey, setReloadKey] = useState(0);
  const [markingAll, setMarkingAll] = useState(false);

  useEffect(() => {
    if (!open) {
      return;
    }
    let cancelled = false;
    async function load() {
      const supabase = createSupabaseBrowserClient();
      const { data, error } = await supabase
        .from("notifications")
        .select("id, kind, body, created_at, read_at, related_tenant_id, related_rent_due_id")
        .eq("workspace_id", workspaceId)
        .order("created_at", { ascending: false })
        .limit(50);
      if (cancelled) return;
      if (error) {
        setState("error");
        return;
      }

      const rentDueIds = (data ?? []).filter((item) => item.kind === "grace_period_passed" && item.related_rent_due_id).map((item) => item.related_rent_due_id as string);
      const { data: dues } = rentDueIds.length
        ? await supabase.from("rent_dues_v").select("id, amount_minor, status, overdue_days").in("id", rentDueIds)
        : { data: [] };
      if (cancelled) return;
      setRents(
        Object.fromEntries(
          (dues ?? []).map((due) => [due.id, { amount: due.amount_minor ?? 0, daysLate: due.status === "paid" ? 0 : (due.overdue_days ?? 0) }])
        )
      );
      setItems(data ?? []);
      setState("ready");
    }
    load();
    return () => {
      cancelled = true;
    };
  }, [open, workspaceId, reloadKey]);

  function openSheet() {
    setState("loading");
    setOpen(true);
  }

  async function openNotification(item: NotificationItem) {
    const supabase = createSupabaseBrowserClient();
    if (!item.read_at) {
      setItems((current) => current.map((entry) => (entry.id === item.id ? { ...entry, read_at: new Date().toISOString() } : entry)));
      const { error } = await supabase.rpc("mark_notifications_read", { notification_ids: [item.id] });
      if (error) {
        setItems((current) => current.map((entry) => (entry.id === item.id ? { ...entry, read_at: null } : entry)));
        toast.error("Could not mark this as read. Try again.");
      }
      router.refresh();
    }
    const target =
      item.kind === "verification_failed" && item.related_rent_due_id
        ? `/payments/${item.related_rent_due_id}`
        : item.related_tenant_id
          ? `/tenants/${item.related_tenant_id}`
          : "";
    if (target) {
      setOpen(false);
      router.push(target);
    }
  }

  async function markAllRead() {
    setMarkingAll(true);
    const supabase = createSupabaseBrowserClient();
    setItems((current) => current.map((entry) => ({ ...entry, read_at: entry.read_at ?? new Date().toISOString() })));
    const previousItems = items;
    const { error } = await supabase.rpc("mark_all_notifications_read");
    if (error) {
      setItems(previousItems);
      toast.error("Could not mark all as read. Try again.");
    }
    router.refresh();
    setMarkingAll(false);
  }

  const today = getTodayIso();
  const groups = [
    { title: "Today", items: items.filter((item) => getTodayIso(new Date(item.created_at)) === today) },
    { title: "Earlier", items: items.filter((item) => getTodayIso(new Date(item.created_at)) !== today) },
  ].filter((group) => group.items.length > 0);
  const hasUnread = items.some((item) => !item.read_at);

  return (
    <>
      <button
        type="button"
        aria-label={unreadCount > 0 ? `Notifications, ${unreadCount} unread` : "Notifications"}
        onClick={openSheet}
        className="relative flex size-11 items-center justify-center rounded-xl outline-none hover-control focus-visible:ring-3 focus-visible:ring-accent"
      >
        <BellIcon className="size-[22px]" strokeWidth={1.75} />
        {unreadCount > 0 ? (
          <span className="absolute top-1 right-1 min-w-[18px] rounded-full bg-status-overdue px-1 text-center text-[11px] leading-[18px] font-bold text-white tabular-nums">
            {unreadCount > 99 ? "99+" : unreadCount}
          </span>
        ) : null}
      </button>

      <Sheet open={open} onOpenChange={setOpen}>
        <SheetContent
          side={tabletUp ? "right" : "bottom"}
          showCloseButton={false}
          className="max-h-[85svh] gap-0 rounded-t-3xl bg-background p-0 sm:max-h-none sm:rounded-none"
        >
          <div className="mx-auto mt-2 h-1 w-10 shrink-0 rounded-full bg-border sm:hidden" />
          <div className="flex items-center gap-3 px-4 pt-4 pb-3">
            <SheetTitle className="min-w-0 flex-1 text-[17px] leading-6 font-semibold">Notifications</SheetTitle>
            {hasUnread ? (
              <Button variant="ghost" loading={markingAll} onClick={markAllRead}>
                Mark all read
              </Button>
            ) : null}
          </div>

          <div className="flex-1 overflow-y-auto pb-6" aria-live="polite">
            {state === "loading" ? (
              <div className="flex flex-col" aria-busy="true" aria-label="Loading notifications">
                {Array.from({ length: 4 }, (item, index) => (
                  <div key={index} className="flex min-h-[68px] items-center gap-3 px-4 py-3">
                    <Skeleton className="size-11 shrink-0 rounded-xl" />
                    <div className="flex flex-1 flex-col gap-2">
                      <Skeleton className="h-3.5 w-2/3" />
                      <Skeleton className="h-3 w-1/3" />
                    </div>
                  </div>
                ))}
              </div>
            ) : state === "error" ? (
              <div className="flex flex-col items-center gap-3 px-6 py-12 text-center">
                <TriangleAlertIcon className="size-8 text-muted-foreground" strokeWidth={1.75} />
                <p className="text-[17px] font-semibold">Could not load notifications</p>
                <p className="text-[13px] text-muted-foreground">Check your connection.</p>
                <Button
                  onClick={() => {
                    setState("loading");
                    setReloadKey((key) => key + 1);
                  }}
                >
                  Try again
                </Button>
              </div>
            ) : items.length === 0 ? (
              <div className="flex flex-col items-center gap-3 px-6 py-12 text-center">
                <div className="flex size-12 items-center justify-center rounded-full bg-accent text-primary">
                  <BellOffIcon className="size-[22px]" strokeWidth={1.75} />
                </div>
                <p className="text-[17px] font-semibold">No notifications yet</p>
                <p className="text-[13px] text-muted-foreground">Overdue rent and failed checks show up here.</p>
              </div>
            ) : (
              groups.map((group) => (
                <section key={group.title} className="px-4 pb-3">
                  <h3 className="px-1 pt-2 pb-1.5 text-[13px] leading-[18px] font-semibold text-muted-foreground">{group.title}</h3>
                  <div className="stagger divide-y overflow-hidden rounded-2xl border bg-card">
                  {group.items.map((item) => {
                    const tile = kindTiles[item.kind] ?? kindTiles.workflow_failure;
                    const rent = item.related_rent_due_id ? rents[item.related_rent_due_id] : undefined;
                    const amount = rent?.amount;
                    const title =
                      item.kind === "grace_period_passed" && rent && rent.daysLate > 0
                        ? `${item.body.replace(/ is overdue$/, "")} is ${rent.daysLate} ${rent.daysLate === 1 ? "day" : "days"} late`
                        : item.body;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => openNotification(item)}
                        className="flex min-h-[68px] w-full items-center gap-3 px-4 py-3 text-left outline-none hover-row"
                      >
                        <span className={`flex size-11 shrink-0 items-center justify-center rounded-xl ${tile.tile}`}>
                          <tile.icon className="size-[22px]" strokeWidth={1.75} />
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className={`line-clamp-2 block text-[15px] leading-[22px] ${item.read_at ? "font-medium" : "font-semibold"}`}>{title}</span>
                          <span className="block truncate text-[13px] leading-[18px] text-muted-foreground tabular-nums">
                            {amount ? `${formatRupees(amount)} · ` : ""}
                            {formatWhen(item.created_at)}
                          </span>
                        </span>
                        {item.read_at ? null : <span className="size-2.5 shrink-0 rounded-full bg-primary" aria-label="Unread" />}
                      </button>
                    );
                  })}
                  </div>
                </section>
              ))
            )}
          </div>
        </SheetContent>
      </Sheet>
    </>
  );
}
