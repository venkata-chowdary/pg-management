"use client";

import { useEffect, useRef } from "react";

import { formatRupeesCompact } from "@/lib/format";

export function CountUp({ minor }: { minor: number }) {
  const element = useRef<HTMLSpanElement>(null);
  const shownMinor = useRef(0);

  useEffect(() => {
    const target = element.current;
    if (!target) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      target.textContent = formatRupeesCompact(minor);
      shownMinor.current = minor;
      return;
    }
    const startMinor = shownMinor.current;
    const startedAt = performance.now();
    let frame = 0;
    function step(now: number) {
      const progress = Math.min((now - startedAt) / 600, 1);
      const eased = 1 - Math.pow(1 - progress, 3);
      shownMinor.current = startMinor + (minor - startMinor) * eased;
      if (target) target.textContent = formatRupeesCompact(shownMinor.current);
      if (progress < 1) frame = requestAnimationFrame(step);
    }
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [minor]);

  return <span ref={element}>{formatRupeesCompact(minor)}</span>;
}
