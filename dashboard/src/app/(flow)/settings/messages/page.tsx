import Link from "next/link";

import { FlowTopBar } from "@/components/flow-top-bar";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { createSupabaseServerClient } from "@/lib/supabase-server";

export default async function MessageTextsPage() {
  const supabase = await createSupabaseServerClient();
  const { data: previews, error } = await supabase.rpc("message_previews");

  return (
    <>
      <FlowTopBar title="Message texts" backHref="/settings" />
      <main className="mx-auto flex w-full max-w-xl flex-1 flex-col gap-3 p-4 md:p-6">
        {error || !previews ? (
          <div className="flex flex-col items-center gap-3 py-16 text-center">
            <p className="text-[17px] leading-6 font-semibold">Could not load the messages</p>
            <Button variant="outline" size="lg" render={<Link href="/settings/messages" />} nativeButton={false}>
              Try again
            </Button>
          </div>
        ) : (
          <>
            <p className="text-[13px] leading-[18px] text-muted-foreground">
              Sample messages with your PG name and signature. Your tenants see their own name, amount and dates.
            </p>
            {previews.map((message) => (
              <Card key={message.label} className="gap-1.5 p-4">
                <p className="text-[13px] leading-[18px] font-semibold text-muted-foreground">{message.label}</p>
                <p className="text-[15px] leading-[22px] whitespace-pre-line">{message.preview}</p>
              </Card>
            ))}
          </>
        )}
      </main>
    </>
  );
}
