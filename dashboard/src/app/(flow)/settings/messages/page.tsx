import { FlowTopBar } from "@/components/flow-top-bar";
import { Card } from "@/components/ui/card";

const messageTexts = [
  { title: "Before the due date", text: "Hi Neha, a gentle reminder from Shanti PG: your rent of ₹8,000 is due tomorrow (5 Jan 2027) for 5 Jan 2027 to 4 Feb 2027." },
  { title: "On the due date", text: "Hi Neha, your rent of ₹8,000 at Shanti PG is due today (5 Jan 2027) for 5 Jan 2027 to 4 Feb 2027." },
  { title: "After the due date", text: "Hi Neha, your rent of ₹8,000 at Shanti PG was due on 5 Jan 2027 (2 days ago). Please pay at the earliest." },
  { title: "Payment confirmed", text: "Thank you Neha, your payment of ₹8,000 is confirmed." },
];

export default function MessageTextsPage() {
  return (
    <>
      <FlowTopBar title="Message texts" backHref="/settings" />
      <main className="mx-auto flex w-full max-w-xl flex-1 flex-col gap-3 p-4 md:p-6">
        <p className="text-[13px] leading-[18px] text-muted-foreground">Sample messages. Your tenants see their own name, amount and dates.</p>
        {messageTexts.map((message) => (
          <Card key={message.title} className="gap-1.5 p-4">
            <p className="text-[13px] leading-[18px] font-semibold text-muted-foreground">{message.title}</p>
            <p className="text-[15px] leading-[22px]">{message.text}</p>
          </Card>
        ))}
      </main>
    </>
  );
}
