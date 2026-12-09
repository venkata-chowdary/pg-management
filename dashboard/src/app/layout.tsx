import { Plus_Jakarta_Sans } from "next/font/google";

import { Toaster } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import "./globals.css";

const plusJakartaSans = Plus_Jakarta_Sans({
  variable: "--font-jakarta",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
});

export const metadata = {
  title: { default: "PG Buddy", template: "%s | PG Buddy" },
  description: "Rent collection for PG owners. Reminders, payments and rent history in one place.",
  openGraph: { title: "PG Buddy", description: "Rent collection for PG owners.", type: "website" },
  appleWebApp: { capable: true, title: "PG Buddy" },
};

export const viewport = { themeColor: "#F5F6F8" };

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${plusJakartaSans.variable} h-full antialiased`}>
      <body className="min-h-full flex flex-col">
        <TooltipProvider>{children}</TooltipProvider>
        <Toaster />
      </body>
    </html>
  );
}
