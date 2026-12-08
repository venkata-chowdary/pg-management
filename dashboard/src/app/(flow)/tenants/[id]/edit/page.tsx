import { notFound } from "next/navigation";

import { FlowTopBar } from "@/components/flow-top-bar";
import { TenantForm } from "@/components/tenants/tenant-form";
import { createSupabaseServerClient } from "@/lib/supabase-server";

export default async function EditTenantPage({ params }: PageProps<"/tenants/[id]/edit">) {
  const { id } = await params;
  const supabase = await createSupabaseServerClient();
  const { data: tenant } = await supabase.from("tenants").select("id, full_name, phone, note").eq("id", id).maybeSingle();
  if (!tenant) {
    notFound();
  }

  return (
    <>
      <FlowTopBar title="Edit tenant" backHref={`/tenants/${tenant.id}`} />
      <main className="mx-auto flex w-full max-w-xl flex-1 flex-col p-4 md:p-6">
        <TenantForm
          mode="edit"
          tenantId={tenant.id}
          initial={{ fullName: tenant.full_name, phoneDigits: tenant.phone.slice(-10), rentRupees: "", moveInDate: "", note: tenant.note ?? "" }}
          activeCount={0}
          tenantLimit={null}
        />
      </main>
    </>
  );
}
