"use client";

import Link from "next/link";
import { useActionState } from "react";
import { AlertTriangleIcon, MailIcon } from "lucide-react";

import { Alert, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { PasswordInput } from "@/components/password-input";
import { signInAction } from "../actions";

const labelClass = "text-xs font-semibold tracking-wide text-muted-foreground";

export function SignInForm() {
  const [state, formAction, pending] = useActionState(signInAction, { error: "", email: "" });
  const hasError = Boolean(state.error);

  return (
    <form action={formAction} className="flex flex-col gap-4">
      {hasError ? (
        <Alert variant="destructive">
          <AlertTriangleIcon />
          <AlertTitle className="font-semibold">{state.error}</AlertTitle>
        </Alert>
      ) : null}
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="email" className={labelClass}>
          EMAIL
        </Label>
        <div className="relative">
          <Input
            id="email"
            name="email"
            type="email"
            autoComplete="email"
            defaultValue={state.email}
            aria-invalid={hasError}
            className="pr-11"
            required
          />
          <MailIcon className="pointer-events-none absolute top-1/2 right-3.5 size-5 -translate-y-1/2 text-muted-foreground" />
        </div>
      </div>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="password" className={labelClass}>
          PASSWORD
        </Label>
        <PasswordInput id="password" name="password" autoComplete="current-password" aria-invalid={hasError} required />
      </div>
      <div className="-mt-1 flex justify-end">
        <Link
          href="/forgot-password"
          className="-mr-3 flex min-h-11 items-center rounded-lg px-3 text-sm font-semibold text-primary outline-none transition-colors hover:bg-accent focus-visible:bg-accent active:bg-[color-mix(in_oklch,var(--accent),var(--primary)_12%)]"
        >
          Forgot password?
        </Link>
      </div>
      <Button type="submit" size="lg" loading={pending}>
        {pending ? "Signing in" : "Sign in"}
      </Button>
    </form>
  );
}
