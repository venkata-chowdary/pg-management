import { cache } from "react";

import { createSupabaseServerClient } from "@/lib/supabase-server";
import { getWorkspaceContext } from "@/lib/workspace";

export const paymentsPageSize = 30;

export type PaymentQueueRow = {
  key: string;
  tenantId: string;
  rentDueId: string;
  dueDate: string;
  tenantName: string;
  amountMinor: number;
  line: string;
  badge: string;
  href: string;
};

export const countNotVerified = cache(async () => {
  const context = await getWorkspaceContext();
  const supabase = await createSupabaseServerClient();
  const { count } = await supabase
    .from("tenant_list_v")
    .select("tenant_id", { count: "exact", head: true })
    .eq("workspace_id", context!.workspace!.id)
    .eq("active", true)
    .eq("display_label", "not_verified");
  return count ?? 0;
});

export async function loadNotVerified(limit: number) {
  const context = await getWorkspaceContext();
  const supabase = await createSupabaseServerClient();
  const { data: tenants, error } = await supabase
    .from("tenant_list_v")
    .select("tenant_id, full_name, rent_due_id, rent_due_amount_minor, due_date")
    .eq("workspace_id", context!.workspace!.id)
    .eq("active", true)
    .eq("display_label", "not_verified")
    .order("due_date", { ascending: true })
    .limit(limit);
  if (error) {
    return { error: true, rows: [] };
  }

  const rentDueIds = (tenants ?? []).map((tenant) => tenant.rent_due_id).filter((id) => id !== null);
  const { data: failures } = rentDueIds.length
    ? await supabase
        .from("payment_submissions")
        .select("rent_due_id, review_reason, created_at")
        .eq("workspace_id", context!.workspace!.id)
        .in("rent_due_id", rentDueIds)
        .eq("status", "failed")
        .order("created_at", { ascending: false })
    : { data: [] };

  const rows = (tenants ?? []).map((tenant) => {
    const latestFailure = (failures ?? []).find((failure) => failure.rent_due_id === tenant.rent_due_id);
    return {
      key: tenant.rent_due_id ?? tenant.tenant_id ?? "",
      tenantId: tenant.tenant_id ?? "",
      rentDueId: tenant.rent_due_id ?? "",
      dueDate: tenant.due_date ?? "",
      tenantName: tenant.full_name ?? "",
      amountMinor: tenant.rent_due_amount_minor ?? 0,
      line: latestFailure?.review_reason || "No reason recorded",
      badge: "not_verified",
      href: tenant.rent_due_id ? `/payments/${tenant.rent_due_id}` : `/tenants/${tenant.tenant_id}`,
    };
  });
  return { error: false, rows };
}

export async function loadAllScreenshots(limit: number) {
  const context = await getWorkspaceContext();
  const supabase = await createSupabaseServerClient();
  const { data: submissions, error } = await supabase
    .from("payment_submissions")
    .select("id, tenant_id, rent_due_id, status, review_reason, created_at")
    .eq("workspace_id", context!.workspace!.id)
    .order("created_at", { ascending: false })
    .limit(limit);
  if (error) {
    return { error: true, rows: [] };
  }

  const tenantIds = [...new Set((submissions ?? []).map((submission) => submission.tenant_id))];
  const rentDueIds = (submissions ?? []).map((submission) => submission.rent_due_id).filter((id) => id !== null);
  const [tenantResult, dueResult] = await Promise.all([
    tenantIds.length ? supabase.from("tenants").select("id, full_name").eq("workspace_id", context!.workspace!.id).in("id", tenantIds) : { data: [] },
    rentDueIds.length ? supabase.from("rent_dues").select("id, amount_minor").eq("workspace_id", context!.workspace!.id).in("id", rentDueIds) : { data: [] },
  ]);

  const rows = (submissions ?? []).map((submission) => {
    const tenant = (tenantResult.data ?? []).find((item) => item.id === submission.tenant_id);
    const rentDue = (dueResult.data ?? []).find((item) => item.id === submission.rent_due_id);
    let line = "Being checked";
    let badge = "";
    if (submission.status === "verified") {
      line = "Verified from the screenshot";
      badge = "paid";
    }
    if (submission.status === "failed") {
      line = submission.review_reason || "No reason recorded";
      badge = "not_verified";
    }
    return {
      key: submission.id,
      tenantId: submission.tenant_id,
      rentDueId: submission.rent_due_id ?? "",
      dueDate: "",
      tenantName: tenant?.full_name ?? "",
      amountMinor: rentDue?.amount_minor ?? 0,
      line,
      badge,
      href: submission.rent_due_id ? `/payments/${submission.rent_due_id}` : `/tenants/${submission.tenant_id}`,
    };
  });
  return { error: false, rows };
}
