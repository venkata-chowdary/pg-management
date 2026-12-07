import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Card } from "@/components/ui/card";
import { createSupabaseServerClient } from "@/lib/supabase-server";

export async function SupabaseReadCheck() {
  if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY) {
    return (
      <Alert variant="warning">
        <AlertTitle>Supabase is not configured</AlertTitle>
        <AlertDescription>
          Copy .env.example to .env.local and fill in NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY.
        </AlertDescription>
      </Alert>
    );
  }

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.from("subscription_plans").select("id");

  if (error && error.code === "42501") {
    return (
      <Alert variant="warning">
        <AlertTitle>Connected. Plans are hidden from signed-out visitors.</AlertTitle>
        <AlertDescription>
          The database answered, and row-level security refused the read because nobody is signed in. The count appears here after sign in is built in Phase 1.
        </AlertDescription>
      </Alert>
    );
  }

  if (error) {
    return (
      <Alert variant="destructive">
        <AlertTitle>Could not read subscription_plans</AlertTitle>
        <AlertDescription>{error.message || `Request failed with code ${error.code}`}</AlertDescription>
      </Alert>
    );
  }

  return (
    <Card className="p-4">
      <p className="text-[13px] text-muted-foreground">subscription_plans rows</p>
      <p className="text-[26px] leading-8 font-bold">{data.length}</p>
    </Card>
  );
}
