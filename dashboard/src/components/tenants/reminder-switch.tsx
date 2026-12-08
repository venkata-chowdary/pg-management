"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";

import { setRemindersPausedAction } from "@/app/tenant-actions";
import { Switch } from "@/components/ui/switch";

export function ReminderSwitch({ tenantId, paused, nextText }: { tenantId: string; paused: boolean; nextText: string }) {
  const [isPaused, setIsPaused] = useState(paused);
  const [saving, startSaving] = useTransition();

  function toggle(remindersOn: boolean) {
    const previous = isPaused;
    setIsPaused(!remindersOn);
    startSaving(async () => {
      const result = await setRemindersPausedAction(tenantId, !remindersOn);
      if (result.error) {
        setIsPaused(previous);
        toast.error(result.error);
      }
    });
  }

  return (
    <label className="flex min-h-11 cursor-pointer items-center gap-3">
      <div className="min-w-0 flex-1">
        <p className="text-[15px] leading-[22px] font-semibold">{isPaused ? "Reminders paused" : "Reminders on"}</p>
        {!isPaused && nextText ? <p className="text-[13px] leading-[18px] text-muted-foreground">{nextText}</p> : null}
      </div>
      <Switch checked={!isPaused} onCheckedChange={toggle} disabled={saving} aria-label="Send reminders" />
    </label>
  );
}
