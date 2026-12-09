import { redirect } from "next/navigation";
import { Suspense } from "react";

import { AppSidebar } from "@/components/app-sidebar";
import { ConnectionBanner } from "@/components/connection-banner";
import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar";
import { getWorkspaceContext } from "@/lib/workspace";

export default async function FlowLayout({ children }: LayoutProps<"/">) {
  const context = await getWorkspaceContext();
  if (!context?.workspace) {
    redirect("/tenants");
  }

  return (
    <SidebarProvider>
      <AppSidebar />
      <SidebarInset>
        <Suspense fallback={null}>
          <ConnectionBanner />
        </Suspense>
        {children}
      </SidebarInset>
    </SidebarProvider>
  );
}
