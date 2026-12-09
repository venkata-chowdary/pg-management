import { MessageCircleIcon, ShieldCheckIcon, WalletIcon } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { whatsappLink } from "@/lib/support";

export const metadata = { title: "About Vency" };

const points = [
  { icon: WalletIcon, title: "Made for PG owners", line: "Rent tracking that fits how PGs actually collect." },
  { icon: MessageCircleIcon, title: "One shared WhatsApp number", line: "PG Buddy sends reminders for you, with your PG name at the top." },
  { icon: ShieldCheckIcon, title: "Your data stays yours", line: "Screenshots are deleted after reading and never shown." },
];

export default function AboutPage() {
  return (
    <div className="flex flex-col gap-10">
      <div className="flex flex-col gap-3">
        <h1 className="text-[28px] leading-9 font-bold tracking-tight">About Vency</h1>
        <p className="max-w-xl text-[17px] leading-6 text-muted-foreground">
          Vency builds and runs PG Buddy for PG owners.
        </p>
      </div>
      <div className="stagger grid gap-4 sm:grid-cols-3">
        {points.map((point) => (
          <Card key={point.title} className="rounded-2xl [--card-spacing:--spacing(5)]">
            <CardContent className="flex flex-col gap-3">
              <div className="flex size-10 items-center justify-center rounded-xl bg-accent text-accent-foreground">
                <point.icon className="size-5" strokeWidth={1.75} />
              </div>
              <h2 className="text-[17px] leading-6 font-semibold">{point.title}</h2>
              <p className="text-[15px] leading-5 text-muted-foreground">{point.line}</p>
            </CardContent>
          </Card>
        ))}
      </div>
      <div>
        <Button
          render={<a href={whatsappLink("Hi, I want to know about PG Buddy for my PG.")} target="_blank" rel="noopener noreferrer" />}
          nativeButton={false}
          size="lg"
        >
          Contact us
        </Button>
      </div>
    </div>
  );
}
