
import { BrandLogo } from "@/components/brand-logo";
import { whatsappLink } from "@/lib/support";
import { SignInForm } from "./login-form";

export default function SignInPage() {
  return (
    <main className="mx-auto flex min-h-svh w-full max-w-md flex-col gap-8 px-4 pt-14 pb-6">
      <div className="flex flex-col gap-4">
        <BrandLogo className="size-14" />
        <h1 className="text-[26px] leading-8 font-bold">Sign in</h1>
      </div>
      <SignInForm />
      <div className="flex-1" />
      <p className="text-center text-[13px] leading-[18px] text-muted-foreground">
        Need access?{" "}
        <a
          href={whatsappLink("Hi, I need access to PG Buddy for my PG.")}
          target="_blank"
          rel="noopener noreferrer"
          className="font-semibold text-primary"
        >
          Contact us
        </a>
      </p>
    </main>
  );
}
