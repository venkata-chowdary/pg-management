"use client";

import { useActionState } from "react";
import { AlertTriangleIcon } from "lucide-react";

import { Alert, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { PasswordInput } from "@/components/password-input";
import { resetPasswordAction } from "../actions";

const labelClass = "text-xs font-semibold tracking-wide text-muted-foreground";

export function ResetPasswordForm() {
  const [state, formAction, pending] = useActionState(resetPasswordAction, { passwordError: "", confirmError: "", error: "" });

  return (
    <form action={formAction} className="flex flex-col gap-5 px-4 py-6">
      <h1 className="text-[22px] leading-7 font-bold">Set a new password</h1>
      {state.error ? (
        <Alert variant="destructive">
          <AlertTriangleIcon />
          <AlertTitle className="font-semibold">{state.error}</AlertTitle>
        </Alert>
      ) : null}
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="password" className={labelClass}>
          NEW PASSWORD
        </Label>
        <PasswordInput id="password" name="password" autoComplete="new-password" aria-invalid={Boolean(state.passwordError)} required />
        <p className={`text-[13px] leading-[18px] ${state.passwordError ? "text-destructive" : "text-muted-foreground"}`}>
          {state.passwordError || "8 characters or more"}
        </p>
      </div>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="confirmPassword" className={labelClass}>
          CONFIRM PASSWORD
        </Label>
        <PasswordInput id="confirmPassword" name="confirmPassword" autoComplete="new-password" aria-invalid={Boolean(state.confirmError)} required />
        {state.confirmError ? <p className="text-[13px] leading-[18px] text-destructive">{state.confirmError}</p> : null}
      </div>
      <Button type="submit" size="lg" disabled={pending}>
        {pending ? "Saving" : "Save password"}
      </Button>
    </form>
  );
}
