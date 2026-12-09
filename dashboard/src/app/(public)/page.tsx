import Image from "next/image";
import {
  BellRingIcon,
  BookOpenIcon,
  CalendarClockIcon,
  ChevronDownIcon,
  HistoryIcon,
  ImagesIcon,
  IndianRupeeIcon,
  MessageCircleIcon,
  PhoneMissedIcon,
  PlayIcon,
  SmartphoneIcon,
  UsersIcon,
} from "lucide-react";

import { PhoneFrame } from "@/components/public/phone-frame";
import { TenantChat } from "@/components/public/tenant-chat";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { whatsappLink } from "@/lib/support";

export const metadata = {
  title: { absolute: "PG rent collection with WhatsApp reminders | PG Buddy" },
  description:
    "For PG and hostel owners. Tenants get rent reminders on WhatsApp, send a payment screenshot, and you see who has paid.",
};

const problems = [
  { icon: PhoneMissedIcon, title: "Calls nobody picks up", line: "You ring tenant after tenant, month after month." },
  { icon: BookOpenIcon, title: "Rent written in a book", line: "Finding who still owes means turning pages." },
  { icon: ImagesIcon, title: "Screenshots lost in chats", line: "Payment proofs sit between hundreds of messages." },
];

const steps = [
  {
    title: "Add your tenants",
    line: "Name, phone number and monthly rent. You see every tenant and what they owe in one list.",
    image: "/landing/tenants.webp",
    alt: "Tenant list with names, rent amounts and days late",
  },
  {
    title: "Reminders go out on WhatsApp",
    line: "Before the due date, on it and after. Every message carries your PG's name. Tenants reply with a payment screenshot.",
    image: null,
    alt: "",
  },
  {
    title: "Rent is marked Paid",
    line: "The screenshot is read and checked for you, and you get an alert.",
    note: "If a screenshot can't be read, it waits for you and you mark it paid yourself.",
    image: "/landing/payments.webp",
    alt: "Alerts showing payments confirmed from screenshots",
  },
];

const features = [
  { icon: IndianRupeeIcon, title: "Who paid, who is late", line: "This month's money at a glance." },
  { icon: UsersIcon, title: "One tenant list", line: "Search by name or phone." },
  { icon: HistoryIcon, title: "Month by month history", line: "Look back at any rent." },
  { icon: BellRingIcon, title: "Alerts", line: "Know when rent arrives or is overdue." },
  { icon: CalendarClockIcon, title: "Your reminder times", line: "You choose the days and hours." },
  { icon: SmartphoneIcon, title: "Works on your phone", line: "Open it in the browser. Nothing to install." },
];

const questions = [
  { question: "Do my tenants need to install an app?", answer: "No. They get a WhatsApp message and reply in the same chat." },
  {
    question: "Which number do the messages come from?",
    answer: "One shared PG Buddy number. Your PG's name is at the top and bottom of every message.",
  },
  { question: "What if a screenshot cannot be read?", answer: "It is shown to you as Not verified. Check it and mark it paid yourself." },
  { question: "Does the rent money pass through you?", answer: "No. Tenants pay you directly, the same way they do now." },
  { question: "Can I choose when reminders are sent?", answer: "Yes. You pick the reminder days and the sending hours." },
];

const headingClass = "text-2xl leading-8 font-bold tracking-tight sm:text-[28px] sm:leading-9";

export default function HomePage() {
  const talkButton = (
    <Button
      render={<a href={whatsappLink("Hi, I want to know about PG Buddy for my PG.")} target="_blank" rel="noopener noreferrer" />}
      nativeButton={false}
      size="lg"
    >
      <MessageCircleIcon data-icon="inline-start" />
      Chat on WhatsApp
    </Button>
  );

  return (
    <div className="flex flex-col gap-14 sm:gap-28">
      <section className="grid items-center gap-8 lg:grid-cols-[1fr_auto] lg:gap-16">
        <div className="flex flex-col items-start gap-4 sm:gap-6">
          <p className="rounded-full bg-accent px-3 py-1 text-[13px] font-semibold text-accent-foreground">For PG and hostel owners</p>
          <h1 className="text-[30px] leading-9 font-bold tracking-tight text-balance sm:text-5xl sm:leading-[56px]">
            Collect PG rent without chasing anyone
          </h1>
          <p className="max-w-xl text-[17px] leading-7 text-muted-foreground">
            Your tenants get reminders on WhatsApp, send a payment screenshot, and you see who has paid.
          </p>
          <div className="flex w-full flex-col gap-3 sm:w-auto sm:flex-row">
            <div className="hidden sm:contents">{talkButton}</div>
            <Button render={<a href="#demo" />} nativeButton={false} variant="outline" size="lg">
              <PlayIcon data-icon="inline-start" />
              Watch the demo
            </Button>
          </div>
        </div>
        <PhoneFrame className="justify-self-center">
          <Image src="/landing/overview.webp" alt="Overview screen with received, pending and late rent" width={780} height={1688} priority />
        </PhoneFrame>
      </section>

      <section className="flex flex-col gap-6">
        <h2 className={headingClass}>Sound familiar?</h2>
        <div className="grid gap-4 sm:grid-cols-3">
          {problems.map((problem) => (
            <Card key={problem.title} className="rounded-2xl [--card-spacing:--spacing(4)] sm:[--card-spacing:--spacing(5)]">
              <CardContent className="flex gap-3 sm:flex-col">
                <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-status-overdue-soft text-status-overdue">
                  <problem.icon className="size-5" strokeWidth={1.75} />
                </div>
                <div className="flex flex-col gap-1 sm:gap-3">
                  <h3 className="text-[17px] leading-6 font-semibold">{problem.title}</h3>
                  <p className="text-[15px] leading-6 text-muted-foreground">{problem.line}</p>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      </section>

      <section id="how-it-works" className="flex scroll-mt-20 flex-col gap-10 sm:gap-16">
        <h2 className={headingClass}>How it works</h2>
        {steps.map((step, index) => (
          <div key={step.title} className="grid items-center gap-5 sm:grid-cols-2 sm:gap-12">
            <div className="flex flex-col items-start gap-3">
              <span className="flex size-9 items-center justify-center rounded-full bg-primary text-[15px] font-bold text-primary-foreground">
                {index + 1}
              </span>
              <h3 className="text-xl leading-7 font-bold">{step.title}</h3>
              <p className="text-[15px] leading-6 text-muted-foreground sm:text-[17px] sm:leading-7">{step.line}</p>
              {step.note ? <p className="text-[13px] leading-5 text-muted-foreground">{step.note}</p> : null}
            </div>
            <PhoneFrame className={index % 2 === 0 ? "justify-self-center" : "justify-self-center sm:order-first"}>
              {step.image ? <Image src={step.image} alt={step.alt} width={780} height={1688} /> : <TenantChat />}
            </PhoneFrame>
          </div>
        ))}
      </section>

      <section className="flex flex-col gap-6">
        <h2 className={headingClass}>Everything in one place</h2>
        <ul className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-3">
          {features.map((feature) => (
            <li key={feature.title} className="flex flex-col gap-3 rounded-2xl border border-border bg-card p-4 sm:flex-row sm:p-5">
              <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-accent text-accent-foreground">
                <feature.icon className="size-5" strokeWidth={1.75} />
              </div>
              <div className="flex flex-col gap-1">
                <h3 className="text-[15px] leading-5 font-semibold">{feature.title}</h3>
                <p className="text-[15px] leading-5 text-muted-foreground">{feature.line}</p>
              </div>
            </li>
          ))}
        </ul>
      </section>

      <section id="demo" className="flex scroll-mt-20 flex-col gap-6">
        <h2 className={headingClass}>See it in 40 seconds</h2>
        <video
          controls
          playsInline
          preload="none"
          poster="/landing/demo-poster.jpg"
          src="/landing/demo.mp4"
          className="aspect-[5/4] w-full max-w-3xl self-center rounded-2xl border border-border bg-foreground"
        />
      </section>

      <section className="flex flex-col gap-4">
        <h2 className={headingClass}>Questions owners ask</h2>
        <div className="flex flex-col divide-y divide-border overflow-hidden rounded-2xl border border-border bg-card">
          {questions.map((item) => (
            <details key={item.question} className="group">
              <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-4 px-5 py-3 text-[15px] font-semibold outline-none hover-row [&::-webkit-details-marker]:hidden">
                {item.question}
                <ChevronDownIcon className="size-5 shrink-0 text-muted-foreground transition-transform group-open:rotate-180" />
              </summary>
              <p className="px-5 pb-4 text-[15px] leading-6 text-muted-foreground">{item.answer}</p>
            </details>
          ))}
        </div>
      </section>

      <section className="flex flex-col items-center gap-5 rounded-3xl bg-accent px-4 py-8 text-center sm:px-6 sm:py-12">
        <h2 className={headingClass}>Stop chasing. Start collecting.</h2>
        <p className="max-w-md text-[17px] leading-7 text-muted-foreground">Tell us about your PG and we will set it up with you.</p>
        <div className="flex w-full flex-col gap-3 sm:w-auto sm:flex-row">
          {talkButton}
          <Button
            render={<a href={whatsappLink("Hi, I want to know the price of PG Buddy for my PG.")} target="_blank" rel="noopener noreferrer" />}
            nativeButton={false}
            variant="outline"
            size="lg"
          >
            Ask us for pricing
          </Button>
        </div>
      </section>

      <div className="sticky bottom-0 z-10 -mx-4 -mt-8 border-t border-border bg-background px-4 pt-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] sm:hidden [&>*]:w-full">
        {talkButton}
      </div>
    </div>
  );
}
