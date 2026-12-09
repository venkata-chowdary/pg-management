export const metadata = { title: "Terms" };

const sections = [
  { title: "Using the service", body: "PG Buddy is for PG owners to track rent from their own tenants." },
  { title: "Your tenants' details", body: "You confirm you have the right to store your tenants' details and to send them reminders." },
  { title: "Marking payments", body: "A payment is marked paid from a verified screenshot or by you. You are responsible for the records you confirm." },
  { title: "WhatsApp reminders", body: "Reminders go out from the shared PG Buddy number. We may pause sending if it is misused." },
  { title: "Changes and contact", body: "We may update these terms. Send questions on WhatsApp at +91 84640 62040." },
];

export default function TermsPage() {
  return (
    <article className="mx-auto flex w-full max-w-2xl flex-col gap-8">
      <h1 className="text-[28px] leading-9 font-bold tracking-tight">Terms</h1>
      {sections.map((section) => (
        <section key={section.title} className="flex flex-col gap-2">
          <h2 className="text-[17px] leading-6 font-semibold">{section.title}</h2>
          <p className="text-[15px] leading-6 text-muted-foreground">{section.body}</p>
        </section>
      ))}
    </article>
  );
}
