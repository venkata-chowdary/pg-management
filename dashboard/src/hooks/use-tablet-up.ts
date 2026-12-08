import { useSyncExternalStore } from "react";

const tabletQuery = "(min-width: 768px)";

function subscribe(onChange: () => void) {
  const mediaQuery = window.matchMedia(tabletQuery);
  mediaQuery.addEventListener("change", onChange);
  return () => mediaQuery.removeEventListener("change", onChange);
}

export function useTabletUp() {
  return useSyncExternalStore(
    subscribe,
    () => window.matchMedia(tabletQuery).matches,
    () => false
  );
}
