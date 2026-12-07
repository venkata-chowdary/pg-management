import Link from "next/link";
import { ArrowLeftIcon } from "lucide-react";

import { ForgotPasswordForm } from "./forgot-password-form";

export default async function ForgotPasswordPage({ searchParams }: PageProps<"/forgot-password">) {
  const { link } = await searchParams;

  return (
    <main className="mx-auto flex min-h-svh w-full max-w-md flex-col">
      <header className="flex min-h-[60px] items-center gap-1 border-b bg-card px-2">
        <Link href="/login" aria-label="Back to sign in" className="flex size-11 items-center justify-center rounded-lg outline-none focus-visible:ring-3 focus-visible:ring-accent">
          <ArrowLeftIcon className="size-5" />
        </Link>
        <p className="text-[17px] leading-6 font-semibold">Reset password</p>
      </header>
      <ForgotPasswordForm linkExpired={link === "expired"} />
    </main>
  );
}
