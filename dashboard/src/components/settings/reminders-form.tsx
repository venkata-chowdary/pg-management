"use client";

import Link from "next/link";
import { useEffect, useState, useTransition } from "react";
import { MinusIcon, PlusIcon, XIcon } from "lucide-react";
import { toast } from "sonner";

import { saveReminderSettingsAction } from "@/app/settings-actions";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { describeOffset, formatClock } from "@/lib/settings-format";

const dayItems = Array.from({ length: 22 }, (_, index) => {
  const day = index - 7;
  return { value: String(day), label: describeOffset(day) };
});

const timeItems = Array.from({ length: 33 }, (_, index) => {
  const totalMinutes = 6 * 60 + index * 30;
  const time = `${String(Math.floor(totalMinutes / 60)).padStart(2, "0")}:${String(totalMinutes % 60).padStart(2, "0")}`;
  return { value: time, label: formatClock(time) };
});

export function RemindersForm({
  initialOffsets,
  initialStart,
  initialEnd,
  initialGraceDays,
}: {
  initialOffsets: number[];
  initialStart: string;
  initialEnd: string;
  initialGraceDays: number;
}) {
  const [savedValues, setSavedValues] = useState(
    JSON.stringify({ offsets: initialOffsets, start: initialStart.slice(0, 5), end: initialEnd.slice(0, 5), graceDays: initialGraceDays })
  );
  const [offsets, setOffsets] = useState(initialOffsets);
  const [windowStart, setWindowStart] = useState(initialStart.slice(0, 5));
  const [windowEnd, setWindowEnd] = useState(initialEnd.slice(0, 5));
  const [graceDays, setGraceDays] = useState(initialGraceDays);
  const [serverError, setServerError] = useState("");
  const [leaveTarget, setLeaveTarget] = useState("");
  const [saving, startSaving] = useTransition();

  const dirty = JSON.stringify({ offsets, start: windowStart, end: windowEnd, graceDays }) !== savedValues;
  const duplicateDay = offsets.find((day, index) => offsets.indexOf(day) !== index);
  const windowError = windowEnd <= windowStart ? "End time must be after start time" : "";
  const daysError = duplicateDay !== undefined ? "Each day can be used once" : "";
  const hasError = Boolean(daysError || windowError);

  useEffect(() => {
    if (!dirty) return;
    function warnOnClose(event: BeforeUnloadEvent) {
      event.preventDefault();
    }
    function askBeforeLeaving(event: MouseEvent) {
      const link = (event.target as HTMLElement).closest("a");
      if (!link || link.target === "_blank" || link.getAttribute("href")?.startsWith("#")) return;
      event.preventDefault();
      event.stopPropagation();
      setLeaveTarget(link.getAttribute("href") ?? "");
    }
    window.addEventListener("beforeunload", warnOnClose);
    document.addEventListener("click", askBeforeLeaving, true);
    return () => {
      window.removeEventListener("beforeunload", warnOnClose);
      document.removeEventListener("click", askBeforeLeaving, true);
    };
  }, [dirty]);

  function save() {
    setServerError("");
    startSaving(async () => {
      const sortedOffsets = [...offsets].sort((a, b) => a - b);
      const result = await saveReminderSettingsAction({ offsets: sortedOffsets, windowStart, windowEnd, graceDays });
      if (result.error) {
        setServerError(result.error);
        return;
      }
      setOffsets(sortedOffsets);
      setSavedValues(JSON.stringify({ offsets: sortedOffsets, start: windowStart, end: windowEnd, graceDays }));
      toast.success("Saved");
    });
  }

  return (
    <div className="flex flex-1 flex-col">
      <div className="flex flex-col gap-6 pb-24">
        <section className="flex flex-col gap-2">
          <h2 className="text-[15px] leading-[22px] font-semibold">Reminder days</h2>
          <div className="flex flex-col gap-2">
            {offsets.map((day, index) => (
              <div key={index} className="flex items-center gap-2">
                <Select
                  value={String(day)}
                  items={dayItems}
                  onValueChange={(value) => setOffsets((current) => current.map((entry, position) => (position === index ? Number(value) : entry)))}
                >
                  <SelectTrigger className="min-w-0 flex-1" aria-invalid={day === duplicateDay && offsets.indexOf(day) !== index} aria-label={`Reminder day ${index + 1}`}>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {dayItems.map((item) => (
                      <SelectItem key={item.value} value={item.value}>
                        {item.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                {offsets.length > 1 ? (
                  <Button variant="ghost" size="icon-lg" aria-label={`Remove ${describeOffset(day)}`} onClick={() => setOffsets((current) => current.filter((_, position) => position !== index))}>
                    <XIcon />
                  </Button>
                ) : null}
              </div>
            ))}
          </div>
          {daysError ? <p className="text-[13px] leading-[18px] text-status-overdue">{daysError}</p> : null}
          {offsets.length < 4 ? (
            <Button variant="outline" size="lg" className="self-start" onClick={() => setOffsets((current) => [...current, current.length ? Math.max(...current) + 1 : 0])}>
              <PlusIcon />
              Add reminder day
            </Button>
          ) : null}
        </section>

        <section className="flex flex-col gap-2">
          <h2 className="text-[15px] leading-[22px] font-semibold">Sending hours</h2>
          <div className="grid grid-cols-2 gap-3">
            <div className="flex flex-col gap-1.5">
              <span className="text-[13px] leading-[18px] text-muted-foreground">From</span>
              <Select value={windowStart} items={timeItems} onValueChange={(value) => setWindowStart(String(value))}>
                <SelectTrigger className="w-full" aria-label="From">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {timeItems.map((item) => (
                    <SelectItem key={item.value} value={item.value}>
                      {item.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="flex flex-col gap-1.5">
              <span className="text-[13px] leading-[18px] text-muted-foreground">To</span>
              <Select value={windowEnd} items={timeItems} onValueChange={(value) => setWindowEnd(String(value))}>
                <SelectTrigger className="w-full" aria-label="To" aria-invalid={Boolean(windowError)}>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {timeItems.map((item) => (
                    <SelectItem key={item.value} value={item.value}>
                      {item.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
          {windowError ? <p className="text-[13px] leading-[18px] text-status-overdue">{windowError}</p> : null}
        </section>

        <section className="flex flex-col gap-2">
          <h2 className="text-[15px] leading-[22px] font-semibold">Grace period</h2>
          <div className="flex items-center gap-3">
            <Button variant="outline" size="icon-lg" aria-label="One day less" disabled={graceDays <= 0} onClick={() => setGraceDays((current) => Math.max(0, current - 1))}>
              <MinusIcon />
            </Button>
            <span className="min-w-20 text-center text-[17px] leading-6 font-semibold tabular-nums">
              {graceDays} {graceDays === 1 ? "day" : "days"}
            </span>
            <Button variant="outline" size="icon-lg" aria-label="One day more" disabled={graceDays >= 30} onClick={() => setGraceDays((current) => Math.min(30, current + 1))}>
              <PlusIcon />
            </Button>
          </div>
        </section>

        {serverError ? <p className="text-sm leading-5 font-semibold text-status-overdue">{serverError}</p> : null}
      </div>

      <div className="fixed inset-x-0 bottom-0 z-10 border-t bg-card p-4 min-[1120px]:left-[var(--sidebar-width)]">
        <Button size="lg" className="mx-auto flex w-full max-w-xl" loading={saving} disabled={!dirty || hasError} onClick={save}>
          {saving ? "Saving" : "Save changes"}
        </Button>
      </div>

      <AlertDialog open={leaveTarget !== ""} onOpenChange={(open) => !open && setLeaveTarget("")}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Leave without saving?</AlertDialogTitle>
            <AlertDialogDescription>Your changes will be lost.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Stay</AlertDialogCancel>
            <AlertDialogAction render={<Link href={leaveTarget || "/settings"} />} nativeButton={false} onClick={() => setSavedValues(JSON.stringify({ offsets, start: windowStart, end: windowEnd, graceDays }))}>
              Leave
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
