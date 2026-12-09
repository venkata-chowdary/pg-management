import { redirect } from "next/navigation";
import { Suspense } from "react";
import { BuildingIcon } from "lucide-react";

import { AppHeader } from "@/components/app-header";
import { AppSidebar } from "@/components/app-sidebar";
import { BottomTabBar } from "@/components/bottom-tab-bar";
import { ConnectionBanner } from "@/components/connection-banner";
import { BottomTabBarWithCount, HeaderWithCount, SidebarWithCount } from "@/components/layout-counts";
import { SubmitButton } from "@/components/submit-button";
import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar";
import { signOutAction } from "@/app/(auth)/actions";
import { AutoRefresh } from "@/components/auto-refresh";
import { getWorkspaceContext } from "@/lib/workspace";

export default async function AppLayout({ children }: LayoutProps<"/">) {
  const context = await getWorkspaceContext();
  if (!context) {
    redirect("/login");
  }

  if (!context.workspace) {
    return (
      <main className="mx-auto flex min-h-svh w-full max-w-md flex-col items-center justify-center gap-4 px-4 text-center">
        <div className="flex size-16 items-center justify-center rounded-full bg-accent text-primary">
          <BuildingIcon className="size-7" />
        </div>
        <h1 className="text-[22px] leading-7 font-bold">No PG is linked to this account</h1>
        <form action={signOutAction} className="self-stretch">
          <SubmitButton variant="outline" size="lg" className="w-full">
            Sign out
          </SubmitButton>
        </form>
      </main>
    );
  }

  return (
    <SidebarProvider>
      <AutoRefresh seconds={180} />
      <Suspense fallback={<AppSidebar />}>
        <SidebarWithCount />
      </Suspense>
      <SidebarInset>
        <Suspense
          fallback={
            <AppHeader
              workspaceId={context.workspace.id}
              workspaceName={context.workspace.name}
              userEmail={context.user.email ?? ""}
              unreadCount={0}
            />
          }
        >
          <HeaderWithCount workspaceId={context.workspace.id} workspaceName={context.workspace.name} userEmail={context.user.email ?? ""} />
        </Suspense>
        <Suspense fallback={null}>
          <ConnectionBanner />
        </Suspense>
        <main className="flex-1 p-4 pb-24 md:p-6 md:pb-24 min-[1120px]:pb-6">{children}</main>
        <Suspense fallback={<BottomTabBar notVerifiedCount={0} />}>
          <BottomTabBarWithCount />
        </Suspense>
      </SidebarInset>
    </SidebarProvider>
  );
}
