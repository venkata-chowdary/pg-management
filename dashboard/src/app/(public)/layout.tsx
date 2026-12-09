import Link from "next/link";

import { BrandLogo } from "@/components/brand-logo";
import { Button } from "@/components/ui/button";

const footerLinks = [
  { href: "/about", label: "About Vency" },
  { href: "/privacy", label: "Privacy" },
  { href: "/terms", label: "Terms" },
];

const linkClass =
  "flex min-h-11 items-center rounded-lg px-3 text-[15px] font-semibold text-muted-foreground outline-none hover-control hover:text-foreground focus-visible:bg-accent";

export default function PublicLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-svh flex-col">
      <header className="sticky top-0 z-10 border-b border-border bg-background">
        <div className="mx-auto flex h-16 w-full max-w-5xl items-center gap-2 px-4">
          <Link href="/" className="-ml-1 flex min-h-11 items-center gap-3 rounded-xl px-1 outline-none focus-visible:bg-accent">
            <BrandLogo />
            <span className="flex flex-col">
              <span className="text-base leading-5 font-bold tracking-tight">PG Buddy</span>
              <span className="text-xs leading-4 text-muted-foreground">by Vency</span>
            </span>
          </Link>
          <nav className="ml-auto hidden items-center gap-1 sm:flex">
            <Link href="/#how-it-works" className={linkClass}>
              How it works
            </Link>
            <Link href="/#demo" className={linkClass}>
              Demo
            </Link>
            <Link href="/about" className={linkClass}>
              About
            </Link>
          </nav>
          <Button render={<Link href="/login" />} nativeButton={false} className="ml-auto sm:ml-2">
            Sign in
          </Button>
        </div>
      </header>
      <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-6 sm:py-14">{children}</main>
      <footer className="border-t border-border">
        <div className="mx-auto flex w-full max-w-5xl flex-col gap-4 px-4 py-6 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-[13px] leading-[18px] text-muted-foreground">PG Buddy by Vency</p>
          <nav className="-mx-3 flex flex-wrap">
            {footerLinks.map((link) => (
              <Link key={link.href} href={link.href} className={`${linkClass} text-[13px]`}>
                {link.label}
              </Link>
            ))}
          </nav>
        </div>
      </footer>
    </div>
  );
}
