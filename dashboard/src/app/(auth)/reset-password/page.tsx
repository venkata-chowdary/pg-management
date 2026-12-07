import { ResetPasswordForm } from "./reset-password-form";

export default function ResetPasswordPage() {
  return (
    <main className="mx-auto flex min-h-svh w-full max-w-md flex-col">
      <header className="flex min-h-[60px] items-center border-b bg-card px-4">
        <p className="text-[17px] leading-6 font-semibold">New password</p>
      </header>
      <ResetPasswordForm />
    </main>
  );
}
