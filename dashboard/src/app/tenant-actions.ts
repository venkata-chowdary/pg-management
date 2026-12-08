"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { createSupabaseServerClient } from "@/lib/supabase-server";
import { fetchTenantRows } from "@/lib/tenant-list";
import { parseTenantFilter } from "@/lib/tenant-filters";
import { getTodayIso } from "@/lib/format";
import { getWorkspaceContext } from "@/lib/workspace";

const isoDatePattern = /^\d{4}-\d{2}-\d{2}$/;
const fallbackMessage = "Could not save. Check your connection and try again";

function describeDatabaseError(error: { message: string; hint?: string | null; code?: string }) {
  const isPlainSentence = error.code === "P0001" || error.code === "42501";
  return {
    field: error.hint ?? "",
    message: isPlainSentence ? error.message : fallbackMessage,
  };
}

function readDigits(formData: FormData, name: string) {
  return String(formData.get(name) ?? "").replace(/\D/g, "");
}

export async function createTenantAction(previousState: unknown, formData: FormData) {
  const fullName = String(formData.get("full_name") ?? "").trim();
  const phoneDigits = readDigits(formData, "phone");
  const rentRupees = Number(readDigits(formData, "monthly_rent"));
  const moveInDate = String(formData.get("move_in_date") ?? "");
  const note = String(formData.get("note") ?? "").trim();
  const values = { fullName, phoneDigits, rentRupees: rentRupees ? String(rentRupees) : "", moveInDate, note };

  const fieldErrors: Record<string, string> = {};
  if (!fullName) {
    fieldErrors.full_name = "Enter the full name.";
  }
  if (phoneDigits.length !== 10) {
    fieldErrors.phone = `Enter 10 digits. This number has ${phoneDigits.length}.`;
  }
  if (!rentRupees || rentRupees <= 0) {
    fieldErrors.monthly_rent = "Enter a rent above zero.";
  }
  if (!isoDatePattern.test(moveInDate)) {
    fieldErrors.move_in_date = "Pick the move-in date.";
  }
  if (Object.keys(fieldErrors).length > 0) {
    return { fieldErrors, error: "", values };
  }

  const context = await getWorkspaceContext();
  if (!context?.workspace) {
    return { fieldErrors: {}, error: "Sign in again to continue.", values };
  }

  const supabase = await createSupabaseServerClient();
  const { data: newTenantId, error } = await supabase.rpc("create_tenant", {
    target_workspace_id: context.workspace.id,
    tenant_full_name: fullName,
    tenant_phone: phoneDigits,
    tenant_monthly_rent_minor: rentRupees * 100,
    tenant_move_in_date: moveInDate,
    tenant_note: note || null,
  });
  if (error) {
    const failure = describeDatabaseError(error);
    const fieldKnown = ["full_name", "phone", "monthly_rent", "move_in_date"].includes(failure.field);
    return {
      fieldErrors: fieldKnown ? { [failure.field]: failure.message } : {},
      error: fieldKnown ? "" : failure.message,
      values,
    };
  }

  revalidatePath("/tenants");
  redirect(`/tenants/${newTenantId}`);
}

export async function updateTenantAction(previousState: unknown, formData: FormData) {
  const tenantId = String(formData.get("tenant_id") ?? "");
  const fullName = String(formData.get("full_name") ?? "").trim();
  const phoneDigits = readDigits(formData, "phone");
  const note = String(formData.get("note") ?? "").trim();
  const values = { fullName, phoneDigits, rentRupees: "", moveInDate: "", note };

  const fieldErrors: Record<string, string> = {};
  if (!fullName) {
    fieldErrors.full_name = "Enter the full name.";
  }
  if (phoneDigits.length !== 10) {
    fieldErrors.phone = `Enter 10 digits. This number has ${phoneDigits.length}.`;
  }
  if (Object.keys(fieldErrors).length > 0) {
    return { fieldErrors, error: "", values };
  }

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.rpc("update_tenant", {
    target_tenant_id: tenantId,
    tenant_full_name: fullName,
    tenant_phone: phoneDigits,
    tenant_note: note || null,
  });
  if (error) {
    const failure = describeDatabaseError(error);
    const fieldKnown = ["full_name", "phone"].includes(failure.field);
    return {
      fieldErrors: fieldKnown ? { [failure.field]: failure.message } : {},
      error: fieldKnown ? "" : failure.message,
      values,
    };
  }

  revalidatePath("/tenants");
  redirect(`/tenants/${tenantId}`);
}

export async function changeRentAction(previousState: unknown, formData: FormData) {
  const tenantId = String(formData.get("tenant_id") ?? "");
  const rentRupees = Number(readDigits(formData, "monthly_rent"));
  const effectiveFrom = String(formData.get("effective_from") ?? "");

  if (!rentRupees || rentRupees <= 0) {
    return { done: false, fieldErrors: { monthly_rent: "Enter a rent above zero." }, error: "" };
  }
  if (!isoDatePattern.test(effectiveFrom) || effectiveFrom < getTodayIso()) {
    return { done: false, fieldErrors: { effective_from: "Pick a date that is not in the past." }, error: "" };
  }

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.rpc("change_rent", {
    target_tenant_id: tenantId,
    new_amount_minor: rentRupees * 100,
    new_effective_from: effectiveFrom,
  });
  if (error) {
    const failure = describeDatabaseError(error);
    const fieldKnown = ["monthly_rent", "effective_from"].includes(failure.field);
    return {
      done: false,
      fieldErrors: fieldKnown ? { [failure.field]: failure.message } : {},
      error: fieldKnown ? "" : failure.message,
    };
  }

  revalidatePath("/tenants");
  revalidatePath("/overview");
  revalidatePath(`/tenants/${tenantId}`);
  return { done: true, fieldErrors: {}, error: "" };
}

export async function deactivateTenantAction(previousState: unknown, formData: FormData) {
  const tenantId = String(formData.get("tenant_id") ?? "");
  const moveOutDate = String(formData.get("move_out_date") ?? "");

  if (!isoDatePattern.test(moveOutDate)) {
    return { done: false, fieldErrors: { move_out_date: "Pick the move-out date." }, error: "" };
  }

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.rpc("deactivate_tenant", {
    target_tenant_id: tenantId,
    tenant_move_out_date: moveOutDate,
  });
  if (error) {
    const failure = describeDatabaseError(error);
    const fieldKnown = failure.field === "move_out_date";
    return {
      done: false,
      fieldErrors: fieldKnown ? { move_out_date: failure.message } : {},
      error: fieldKnown ? "" : failure.message,
    };
  }

  revalidatePath("/tenants");
  revalidatePath("/overview");
  revalidatePath("/payments");
  revalidatePath(`/tenants/${tenantId}`);
  return { done: true, fieldErrors: {}, error: "" };
}

export async function setRemindersPausedAction(tenantId: string, paused: boolean) {
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.rpc("set_reminders_paused", { target_tenant_id: tenantId, paused });
  if (error) {
    return { error: describeDatabaseError(error).message };
  }

  revalidatePath("/tenants");
  revalidatePath(`/tenants/${tenantId}`);
  return { error: "" };
}

export async function loadMoreTenantsAction(filterValue: string, search: string, offset: number) {
  const context = await getWorkspaceContext();
  if (!context?.workspace) {
    return { rows: [], error: "Sign in again to continue." };
  }

  const { rows, error } = await fetchTenantRows(context.workspace.id, parseTenantFilter(filterValue), search, offset);
  return { rows, error: error ? "Could not load more tenants. Try again" : "" };
}
