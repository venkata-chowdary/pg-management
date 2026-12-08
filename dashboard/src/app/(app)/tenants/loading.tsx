import { TenantRowsSkeleton } from "@/components/tenants/tenant-row";

export default function TenantsLoading() {
  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-4">
      <div>
        <h2 className="text-[22px] leading-7 font-bold">Tenants</h2>
        <p className="text-[13px] leading-[18px] text-muted-foreground">Loading</p>
      </div>
      <TenantRowsSkeleton />
    </div>
  );
}
