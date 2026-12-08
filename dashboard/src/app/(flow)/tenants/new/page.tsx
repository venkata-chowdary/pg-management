import Link from "next/link";
import { AlertTriangleIcon } from "lucide-react";

import { FlowTopBar } from "@/components/flow-top-bar";
import { TenantForm } from "@/components/tenants/tenant-form";
import { Button } from "@/components/ui/button";
import { createSupabaseServerClient } from "@/lib/supabase-server";
import { getWorkspaceContext } from "@/lib/workspace";

export default async function NewTenantPage() {
  const context = await getWorkspaceContext();
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase.rpc("tenant_counts", { target_workspace_id: context!.workspace!.id });
  const counts = data?.[0];
  const limit = counts?.active_tenant_limit ?? null;
  const limitReached = counts !== undefined && limit !== null && counts.all_active >= limit;

  return (
    <>
      <FlowTopBar title="Add tenant" backHref="/tenants" />
      <main className="mx-auto flex w-full max-w-xl flex-1 flex-col p-4 md:p-6">
        {limitReached ? (
          <div className="flex flex-col gap-4">
            <div className="flex gap-3 rounded-xl bg-warning-soft p-3.5 text-warning">
              <AlertTriangleIcon className="mt-px size-[22px] shrink-0" strokeWidth={1.75} />
              <div>
                <p className="text-sm leading-5 font-semibold">
                  {counts.all_active} of {limit} tenants used
                </p>
                <p className="text-[13px] leading-[18px]">Mark a moved-out tenant inactive to add more.</p>
              </div>
            </div>
            <Button variant="outline" size="lg" render={<Link href="/tenants" />} nativeButton={false}>
              Back to tenants
            </Button>
          </div>
        ) : (
          <TenantForm
            mode="create"
            initial={{ fullName: "", phoneDigits: "", rentRupees: "", moveInDate: "", note: "" }}
            activeCount={counts?.all_active ?? 0}
            tenantLimit={limit}
          />
        )}
      </main>
    </>
  );
}
