import { AppHeader } from "@/components/app-header";
import { AppSidebar } from "@/components/app-sidebar";
import { BottomTabBar } from "@/components/bottom-tab-bar";
import { countNotVerified } from "@/lib/payments";
import { createSupabaseServerClient } from "@/lib/supabase-server";

export async function SidebarWithCount() {
  const notVerifiedCount = await countNotVerified();
  return <AppSidebar notVerifiedCount={notVerifiedCount} />;
}

export async function BottomTabBarWithCount() {
  const notVerifiedCount = await countNotVerified();
  return <BottomTabBar notVerifiedCount={notVerifiedCount} />;
}

export async function HeaderWithCount({ workspaceId, workspaceName, userEmail }: { workspaceId: string; workspaceName: string; userEmail: string }) {
  const supabase = await createSupabaseServerClient();
  const { count } = await supabase
    .from("notifications")
    .select("id", { count: "exact", head: true })
    .eq("workspace_id", workspaceId)
    .is("read_at", null);
  return <AppHeader workspaceId={workspaceId} workspaceName={workspaceName} userEmail={userEmail} unreadCount={count ?? 0} />;
}
