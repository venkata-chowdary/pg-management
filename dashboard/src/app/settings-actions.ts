"use server";

import { revalidatePath } from "next/cache";

import { createSupabaseServerClient } from "@/lib/supabase-server";

export async function saveReminderSettingsAction(settings: {
  offsets: number[];
  windowStart: string;
  windowEnd: string;
  graceDays: number;
}) {
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.rpc("update_reminder_settings", {
    new_offsets: settings.offsets,
    new_window_start: settings.windowStart,
    new_window_end: settings.windowEnd,
    new_grace_days: settings.graceDays,
  });

  if (error) {
    const isPlainSentence = error.code === "22023" || error.code === "42501";
    return { error: isPlainSentence ? error.message : "Could not save. Check your connection and try again" };
  }

  revalidatePath("/settings");
  revalidatePath("/overview");
  return { error: "" };
}
