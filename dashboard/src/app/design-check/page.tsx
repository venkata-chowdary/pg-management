import { Suspense } from "react";
import { notFound } from "next/navigation";
import { CheckIcon, SearchIcon } from "lucide-react";

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Progress } from "@/components/ui/progress";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import { formatPeriodLine, formatPhone, formatRupees, formatShortDate, formatTime } from "@/lib/format";
import { SupabaseReadCheck } from "./supabase-read-check";
import { ToastButton } from "./toast-button";

const sectionLabel = "text-xs font-semibold tracking-wide text-primary";
const sectionTitle = "text-2xl leading-[30px] font-bold";
const supportText = "text-[13px] leading-[18px] text-muted-foreground";

export default function DesignCheckPage() {
  if (process.env.NODE_ENV !== "development") {
    notFound();
  }

  const statusBadges = [
    ["pending", "Pending"],
    ["submitted", "Submitted"],
    ["review", "Under review"],
    ["paid", "Paid"],
    ["overdue", "Overdue 6d"],
    ["upcoming", "Upcoming"],
    ["paused", "Paused"],
    ["inactive", "Inactive"],
  ] as const;

  return (
    <main className="mx-auto flex w-full max-w-[1200px] flex-col gap-10 p-4 md:p-8">
      <header className="flex flex-col gap-2">
        <span className={sectionLabel}>PHASE 0 · DESIGN CHECK</span>
        <h1 className="text-4xl leading-11 font-bold">Design check</h1>
        <p className="text-[15px] leading-[22px] text-muted-foreground">
          Hold this next to boards 1 (Foundations) and 2 (Components). Development only.
        </p>
      </header>

      <div className="grid grid-cols-1 gap-10 lg:grid-cols-2">
        <section className="flex flex-col gap-4">
          <div>
            <span className={sectionLabel}>01 · BUTTON</span>
            <h2 className={sectionTitle}>One primary action per screen</h2>
          </div>
          <Card className="gap-4 p-5">
            <div className="flex flex-wrap gap-3">
              <Button size="lg">
                <CheckIcon />
                Mark as Paid
              </Button>
              <Button size="lg" variant="outline">
                Open screenshot
              </Button>
              <Button size="lg" variant="ghost">
                Cancel
              </Button>
              <Button size="lg" variant="destructive">
                Mark inactive
              </Button>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <Button>Add tenant</Button>
              <Button variant="outline">Outline</Button>
              <Button variant="ghost">Ghost</Button>
              <Button variant="destructive">Mark inactive</Button>
              <Button variant="secondary">Secondary</Button>
              <Button disabled>Disabled</Button>
            </div>
            <p className={supportText}>Default size is 40 px. Anything that changes money or tenant state uses lg, 48 px.</p>
          </Card>
        </section>

        <section className="flex flex-col gap-4">
          <div>
            <span className={sectionLabel}>02 · BADGE</span>
            <h2 className={sectionTitle}>Status variants</h2>
          </div>
          <Card className="gap-4 p-5">
            <div className="flex flex-wrap gap-2.5">
              {statusBadges.map(([variant, label]) => (
                <Badge key={variant} variant={variant}>
                  {label}
                </Badge>
              ))}
            </div>
            <p className={supportText}>
              Always an icon plus a word, except Inactive. Overdue is shown beside Pending or Under review, never instead of them.
            </p>
          </Card>
        </section>

        <section className="flex flex-col gap-4">
          <div>
            <span className={sectionLabel}>03 · INPUT AND SELECT</span>
            <h2 className={sectionTitle}>Fields</h2>
          </div>
          <Card className="gap-4 p-5">
            <div className="relative">
              <SearchIcon className="pointer-events-none absolute top-1/2 left-3.5 size-5 -translate-y-1/2 text-muted-foreground" />
              <Input className="pl-11" placeholder="Search name or phone" />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="phone-default" className="text-xs font-semibold tracking-wide text-muted-foreground">
                WHATSAPP NUMBER · DEFAULT
              </Label>
              <Input id="phone-default" defaultValue="98765 43210" />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="phone-error" className="text-xs font-semibold tracking-wide text-muted-foreground">
                WHATSAPP NUMBER · ERROR
              </Label>
              <Input id="phone-error" defaultValue="98765 4321" aria-invalid="true" />
              <p className="text-[13px] text-destructive">Enter 10 digits. This number has 9.</p>
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="phone-focus" className="text-xs font-semibold tracking-wide text-muted-foreground">
                MONTHLY RENT · FOCUS
              </Label>
              <Input id="phone-focus" defaultValue="9,000" className="border-ring ring-3 ring-accent" />
            </div>
          </Card>
        </section>

        <section className="flex flex-col gap-4">
          <div>
            <span className={sectionLabel}>04 · ALERT AND ALERT DIALOG</span>
            <h2 className={sectionTitle}>Warnings are visible without hover</h2>
          </div>
          <Card className="gap-3 p-4">
            <Alert variant="warning">
              <AlertTitle className="font-semibold">Duplicate reference</AlertTitle>
              <AlertDescription>This transaction reference matches a payment from Karthik Nair on 3 Jan.</AlertDescription>
            </Alert>
            <Alert variant="destructive">
              <AlertTitle className="font-semibold">WhatsApp disconnected</AlertTitle>
              <AlertDescription>Reminders are not being sent. Reconnect to resume.</AlertDescription>
            </Alert>
            <div className="flex flex-wrap gap-3">
              <AlertDialog>
                <AlertDialogTrigger render={<Button size="lg" />}>Open Mark as Paid dialog</AlertDialogTrigger>
                <AlertDialogContent>
                  <AlertDialogHeader>
                    <AlertDialogTitle>Mark ₹9,000 from Ananya Singh as Paid?</AlertDialogTitle>
                    <AlertDialogDescription>
                      Rent due 10 Jan. Confirm only after you see this amount in your bank or UPI records. A screenshot does not prove the money arrived.
                    </AlertDialogDescription>
                  </AlertDialogHeader>
                  <AlertDialogFooter>
                    <AlertDialogCancel>Go back</AlertDialogCancel>
                    <AlertDialogAction>Yes, I received it</AlertDialogAction>
                  </AlertDialogFooter>
                </AlertDialogContent>
              </AlertDialog>
              <ToastButton />
            </div>
          </Card>
        </section>

        <section className="flex flex-col gap-4 lg:col-span-2">
          <div>
            <span className={sectionLabel}>05 · CARD</span>
            <h2 className={sectionTitle}>Period totals with their basis stated</h2>
          </div>
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            <Card className="gap-0 p-4">
              <p className={supportText}>Expected</p>
              <p className="text-[26px] leading-8 font-bold">{formatRupees(124000000)}</p>
              <p className={supportText}>148 rent dues</p>
            </Card>
            <Card className="gap-0 p-4">
              <p className="text-[13px] leading-[18px] text-status-paid">Collected</p>
              <p className="text-[26px] leading-8 font-bold text-status-paid">{formatRupees(89550000)}</p>
              <p className={supportText}>108 Paid</p>
            </Card>
            <Card className="gap-0 p-4">
              <p className="text-[13px] leading-[18px] text-status-pending">Pending</p>
              <p className="text-[26px] leading-8 font-bold">{formatRupees(34450000)}</p>
              <p className={supportText}>40 not yet Paid</p>
            </Card>
            <Card className="gap-0 p-4">
              <p className="text-[13px] leading-[18px] text-status-overdue">Overdue</p>
              <p className="text-[26px] leading-8 font-bold text-status-overdue">9</p>
              <p className={supportText}>rent dues past grace</p>
            </Card>
          </div>
          <Card className="gap-2.5 p-4">
            <div className="flex justify-between gap-3 text-sm font-semibold">
              <span>Rent due 1 Jan to 31 Jan 2027</span>
              <span>72% collected</span>
            </div>
            <Progress value={72} className="gap-0 [&_[data-slot=progress-indicator]]:bg-status-paid" />
            <p className={supportText}>
              Counted by due date. Pending is every rent due in this period that has reached its due date and is not yet Paid, including Submitted and Under review. Upcoming rent dues are not counted.
            </p>
          </Card>
        </section>

        <section className="flex flex-col gap-4">
          <div>
            <span className={sectionLabel}>06 · TENANT ROW</span>
            <h2 className={sectionTitle}>Name, rent, due date, status</h2>
          </div>
          <Card className="gap-0 overflow-hidden py-0">
            <div className="flex min-h-[72px] items-center gap-3 border-b px-4 py-3">
              <Avatar className="size-10">
                <AvatarFallback className="bg-accent text-sm font-bold text-accent-foreground">RM</AvatarFallback>
              </Avatar>
              <div className="min-w-0 flex-1">
                <p className="text-[15px] leading-[22px] font-semibold">Rohan Mehta</p>
                <p className={supportText}>{formatPhone("9876543210")}</p>
                <p className={supportText}>{formatRupees(850000)} · due 5th</p>
              </div>
              <div className="flex flex-col items-end gap-1">
                <Badge variant="pending">Pending</Badge>
                <Badge variant="overdue">Overdue 6d</Badge>
              </div>
            </div>
            <div className="flex min-h-[72px] items-center gap-3 border-b px-4 py-3">
              <Avatar className="size-10">
                <AvatarFallback className="bg-accent text-sm font-bold text-accent-foreground">AS</AvatarFallback>
              </Avatar>
              <div className="min-w-0 flex-1">
                <p className="text-[15px] leading-[22px] font-semibold">Ananya Singh</p>
                <p className={supportText}>{formatPhone("+919123456780")}</p>
                <p className={supportText}>{formatRupees(900000)} · due 10th</p>
              </div>
              <Badge variant="submitted">Submitted</Badge>
            </div>
            <div className="flex min-h-[72px] items-center gap-3 border-b px-4 py-3">
              <Avatar className="size-10">
                <AvatarFallback className="bg-accent text-sm font-bold text-accent-foreground">PD</AvatarFallback>
              </Avatar>
              <div className="min-w-0 flex-1">
                <p className="text-[15px] leading-[22px] font-semibold">Priya Deshmukh</p>
                <p className={supportText}>{formatPhone("9820011223")}</p>
                <p className={supportText}>{formatRupees(800000)} · due 12th</p>
              </div>
              <div className="flex flex-col items-end gap-1">
                <Badge variant="pending">Pending</Badge>
                <Badge variant="paused">Paused</Badge>
              </div>
            </div>
            <div className="flex min-h-[72px] items-center gap-3 px-4 py-3 opacity-75">
              <Avatar className="size-10">
                <AvatarFallback className="bg-muted text-sm font-bold text-muted-foreground">VR</AvatarFallback>
              </Avatar>
              <div className="min-w-0 flex-1">
                <p className="text-[15px] leading-[22px] font-semibold">Vikram Rao</p>
                <p className={supportText}>{formatPhone("9700044556")}</p>
                <p className={supportText}>Moved out {formatShortDate("2026-12-31")}</p>
              </div>
              <Badge variant="inactive">Inactive</Badge>
            </div>
          </Card>
        </section>

        <section className="flex flex-col gap-4">
          <div>
            <span className={sectionLabel}>07 · SUBMISSION CARD AND FORMATS</span>
            <h2 className={sectionTitle}>Extracted values stay separate</h2>
          </div>
          <Card className="gap-3.5 p-5">
            <div className="flex flex-col items-start gap-1.5">
              <Badge variant="submitted">Submitted</Badge>
              <p className="text-[15px] leading-[22px] font-semibold">Ananya Singh</p>
              <p className={supportText}>Sent today, {formatTime("2026-12-07T06:12:00Z")}</p>
              <p className={supportText}>For rent due {formatShortDate("2027-01-10")}</p>
              <p className={supportText}>{formatPeriodLine("2027-01-10", "2027-02-10")}</p>
            </div>
            <div className="flex flex-col gap-1.5 rounded-lg bg-background p-3.5">
              <p className="text-xs font-semibold tracking-wide text-muted-foreground">READ FROM SCREENSHOT · NOT VERIFIED</p>
              <div className="flex justify-between text-sm">
                <span className={supportText}>Amount</span>
                <span className="font-bold">{formatRupees(900000)}</span>
              </div>
              <div className="flex justify-between text-sm">
                <span className={supportText}>Amount due</span>
                <span className="font-semibold">{formatRupees(900000)}</span>
              </div>
            </div>
            <div className="flex gap-3">
              <Button size="lg" className="flex-[1.3]">
                <CheckIcon />
                Mark as Paid
              </Button>
              <Button size="lg" variant="outline" className="flex-1">
                Open image
              </Button>
            </div>
          </Card>
        </section>

        <section className="flex flex-col gap-4">
          <div>
            <span className={sectionLabel}>08 · SWITCH</span>
            <h2 className={sectionTitle}>Reminders and pausing</h2>
          </div>
          <Card className="gap-0 overflow-hidden py-0">
            <div className="flex min-h-[72px] items-center gap-3 border-b px-4 py-3">
              <div className="flex-1">
                <p className="text-[15px] leading-[22px] font-semibold">Before due date</p>
                <p className={supportText}>3 days before, 9:00 am</p>
              </div>
              <Switch defaultChecked />
            </div>
            <div className="flex min-h-[72px] items-center gap-3 px-4 py-3">
              <div className="flex-1">
                <p className="text-[15px] leading-[22px] font-semibold">Pause for Priya Deshmukh</p>
                <p className={supportText}>Stops reminders. Rent record is unchanged.</p>
              </div>
              <Switch />
            </div>
          </Card>
        </section>

        <section className="flex flex-col gap-4">
          <div>
            <span className={sectionLabel}>09 · PROGRESS AND SKELETON</span>
            <h2 className={sectionTitle}>Plan usage, loading</h2>
          </div>
          <Card className="gap-2 p-4">
            <div className="flex justify-between text-sm font-semibold">
              <span>Active tenants</span>
              <span>148 of 200</span>
            </div>
            <Progress value={74} className="gap-0" />
            <p className={supportText}>Inactive tenants are not counted.</p>
          </Card>
          <Card className="gap-0 py-0">
            <div className="flex min-h-[72px] items-center gap-3 px-4 py-3">
              <Skeleton className="size-10 rounded-full" />
              <div className="flex flex-1 flex-col gap-2">
                <Skeleton className="h-3.5 w-[55%]" />
                <Skeleton className="h-3 w-[80%]" />
              </div>
              <Skeleton className="h-7 w-[76px] rounded-full" />
            </div>
          </Card>
        </section>

        <section className="flex flex-col gap-4 lg:col-span-2">
          <div>
            <span className={sectionLabel}>10 · SUPABASE READ CHECK</span>
            <h2 className={sectionTitle}>Database connection</h2>
          </div>
          <Suspense fallback={<Skeleton className="h-24 w-full rounded-xl" />}>
            <SupabaseReadCheck />
          </Suspense>
        </section>
      </div>
    </main>
  );
}
