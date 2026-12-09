import Image from "next/image";

import { cn } from "@/lib/utils";

export function BrandLogo({ className }: { className?: string }) {
  return <Image src="/icons/icon-192.png" alt="" width={192} height={192} unoptimized className={cn("size-9", className)} />;
}
