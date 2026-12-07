"use client";

import Link from "next/link";
import { useActionState } from "react";
import { AlertTriangleIcon, MailIcon } from "lucide-react";

import { Alert, AlertTitle } from "@/components/ui/alert";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { forgotPasswordAction } from "../actions";

export function ForgotPasswordForm({ linkExpired }: { linkExpired: boolean }) {
  const [state, formAction, pending] = useActionState(forgotPasswordAction, { error: "", email: "", sent: false });
  const errorMessage = state.error || (linkExpired ? "That reset link has expired. Request a new one" : "");

  if (state.sent) {
    return (
      <div className="flex flex-col items-center gap-6 px-4 py-6 text-center">
        <div className="mt-6 flex size-16 items-center justify-center rounded-full bg-accent text-primary">
          <MailIcon className="size-[30px]" />
        </div>
        <div className="flex flex-col gap-2">
          <h1 className="text-[22px] leading-7 font-bold">Check your email</h1>
          <p className="text-[15px] leading-[22px] text-muted-foreground">We sent a reset link to {state.email}.</p>
        </div>
        <Link href="/login" className={`${buttonVariants({ variant: "outline", size: "lg" })} self-stretch`}>
          Back to sign in
        </Link>
      </div>
    );
  }

  return (
    <form action={formAction} className="flex flex-col gap-6 px-4 py-6">
      <div className="flex flex-col gap-1.5">
        <h1 className="text-[22px] leading-7 font-bold">Forgot password?</h1>
        <p className="text-[15px] leading-[22px] text-muted-foreground">We email you a link to set a new one.</p>
      </div>
      {errorMessage ? (
        <Alert variant="destructive">
          <AlertTriangleIcon />
          <AlertTitle className="font-semibold">{errorMessage}</AlertTitle>
        </Alert>
      ) : null}
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="email" className="text-xs font-semibold tracking-wide text-muted-foreground">
          EMAIL
        </Label>
        <div className="relative">
          <Input id="email" name="email" type="email" autoComplete="email" defaultValue={state.email} className="pr-11" required />
          <MailIcon className="pointer-events-none absolute top-1/2 right-3.5 size-5 -translate-y-1/2 text-muted-foreground" />
        </div>
      </div>
      <Button type="submit" size="lg" disabled={pending}>
        {pending ? "Sending" : "Send reset link"}
      </Button>
      <Link href="/login" className={buttonVariants({ variant: "ghost", size: "lg" })}>
        Back to sign in
      </Link>
    </form>
  );
}
