"use client";

// The current time in Unix seconds, ticking once a second, shared by every component that shows
// "updated 12s ago". It is null on the server and during hydration, so the page the server sends
// and the first browser render match; the times appear right after.
import { useSyncExternalStore } from "react";

let current = 0;
let timer: ReturnType<typeof setInterval> | undefined;
const listeners = new Set<() => void>();
const read = () => Math.floor(Date.now() / 1000);

function subscribe(listener: () => void) {
  listeners.add(listener);
  if (!timer) {
    current = read();
    timer = setInterval(() => {
      current = read();
      listeners.forEach((l) => l());
    }, 1000);
  }
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0 && timer) {
      clearInterval(timer);
      timer = undefined;
    }
  };
}

export function useNow(): number | null {
  return useSyncExternalStore(
    subscribe,
    () => current || (current = read()),
    () => null,
  );
}
