import { cache } from "react";

import { createSupabaseServerClient } from "@/lib/supabase-server";

export const getWorkspaceContext = cache(async () => {
  const supabase = await createSupabaseServerClient();

  const { data: claimsData } = await supabase.auth.getClaims();
  const claims = claimsData?.claims;
  if (!claims) {
    return null;
  }
  const user = { id: claims.sub, email: claims.email };

  const { data: membership } = await supabase
    .from("memberships")
    .select("workspaces(id, name)")
    .eq("user_id", user.id)
    .order("created_at", { ascending: true })
    .limit(1)
    .maybeSingle();

  return {
    user,
    workspace: membership?.workspaces ?? null,
  };
});
