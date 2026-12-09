export const metadata = { title: "Privacy" };

const sections = [
  { title: "What we collect", body: "Your account email, your PG name, and the name, phone number and rent of each tenant you add." },
  { title: "Payment screenshots", body: "Screenshots are read to confirm a payment, then deleted. They are never shown in the app." },
  { title: "WhatsApp messages", body: "Reminders are sent to your tenants from the shared PG Buddy number, using the wording you set." },
  { title: "Who sees your data", body: "Only you and the Vency team that runs the service. We do not sell your data." },
  { title: "Your choices", body: "Ask us to export or delete your data at any time on WhatsApp at +91 84640 62040." },
];

export default function PrivacyPage() {
  return (
    <article className="mx-auto flex w-full max-w-2xl flex-col gap-8">
      <h1 className="text-[28px] leading-9 font-bold tracking-tight">Privacy</h1>
      {sections.map((section) => (
        <section key={section.title} className="flex flex-col gap-2">
          <h2 className="text-[17px] leading-6 font-semibold">{section.title}</h2>
          <p className="text-[15px] leading-6 text-muted-foreground">{section.body}</p>
        </section>
      ))}
    </article>
  );
}
