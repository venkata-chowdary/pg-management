import { IndianRupeeIcon } from "lucide-react";

import { SignInForm } from "./login-form";

export default function SignInPage() {
  return (
    <main className="mx-auto flex min-h-svh w-full max-w-md flex-col gap-8 px-4 pt-14 pb-6">
      <div className="flex flex-col gap-4">
        <div className="flex size-14 items-center justify-center rounded-2xl bg-primary text-primary-foreground">
          <IndianRupeeIcon className="size-7" />
        </div>
        <h1 className="text-[26px] leading-8 font-bold">Sign in</h1>
      </div>
      <SignInForm />
      <div className="flex-1" />
      <p className="text-center text-[13px] leading-[18px] text-muted-foreground">
        Need access? Contact the person who set up your PG.
      </p>
    </main>
  );
}
