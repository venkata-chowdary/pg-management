"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";

export function AutoRefresh({ seconds }: { seconds: number }) {
  const router = useRouter();

  useEffect(() => {
    let lastRefresh = Date.now();

    const timer = setInterval(() => {
      if (document.visibilityState === "visible") {
        lastRefresh = Date.now();
        router.refresh();
      }
    }, seconds * 1000);

    const refreshWhenBackAfterAWhile = () => {
      if (document.visibilityState === "visible" && Date.now() - lastRefresh > 60 * 1000) {
        lastRefresh = Date.now();
        router.refresh();
      }
    };
    document.addEventListener("visibilitychange", refreshWhenBackAfterAWhile);

    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", refreshWhenBackAfterAWhile);
    };
  }, [router, seconds]);

  return null;
}
