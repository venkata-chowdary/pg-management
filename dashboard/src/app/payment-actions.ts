"use server";

import { revalidatePath } from "next/cache";

import { createSupabaseServerClient } from "@/lib/supabase-server";

export async function markRentDuePaidAction(rentDueId: string, tenantId: string) {
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.rpc("mark_rent_due_paid", { target_rent_due_id: rentDueId });
  if (error) {
    return { done: false, error: "Could not save. Check your connection and try again" };
  }

  revalidatePath("/", "layout");
  revalidatePath(`/payments/${rentDueId}`);
  revalidatePath(`/tenants/${tenantId}`);
  return { done: true, error: "" };
}
