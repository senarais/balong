"use client";

// Holds the one shared pool for the whole page, so the swap card and the pool view always show
// the same reserves. Demo mode starts from sample reserves and books each simulated swap into
// them. Live mode reads BalongPool.poolSnapshot() and never falls back to made-up numbers.
// Feature 5: prices stay current. Live mode reads the pool and its feeds again every
// LIVE_REFRESH_MS while the tab is visible (keeping the last good read if one fails); demo mode
// gives every sample feed a new round every `demoTickMs`.
import { createContext, useCallback, useContext, useEffect, useRef, useState, useSyncExternalStore } from "react";
import type { DemoStock } from "@/lib/demo-data";
import type { ModeName } from "@/lib/mode";
import { applySwap, demoPool, type PoolState, type PoolSwap } from "@/lib/pool";
import { ageDemoFeed, seeded, tickDemo } from "@/lib/prices";
import { readPool, type LiveSettings } from "@/lib/read-pool";

export const LIVE_REFRESH_MS = 30_000;

const nowSeconds = () => Math.floor(Date.now() / 1000);
const noSubscribe = () => () => {};

export type PoolStatus =
  | { status: "loading" }
  | { status: "ready"; state: PoolState }
  | { status: "error"; message: string };

type PoolContextValue = {
  mode: ModeName;
  pool: PoolStatus;
  /** Demo mode only: books a simulated swap into the shared pool. */
  recordSwap: (swap: PoolSwap) => void;
  reload: () => void;
  /** Unix seconds of the last successful read (live) or price round (demo); null before the first. */
  refreshedAt: number | null;
  /** Live mode: a background re-read failed; the numbers shown are from `refreshedAt`. */
  refreshError: string | null;
  /** Whether prices update on their own right now. */
  autoUpdate: boolean;
  setAutoUpdate: (on: boolean) => void;
  /** Demo mode only: a new round on every sample feed right away. */
  nextRound: () => void;
  /** Demo mode only: makes one feed's price too old, so the stale path can be tried. */
  ageFeed: (feed: string) => void;
};

const PoolContext = createContext<PoolContextValue | null>(null);

export function PoolProvider({
  mode,
  stocks,
  live,
  demoState,
  demoTickMs = 0,
  children,
}: {
  mode: ModeName;
  stocks: DemoStock[];
  /** Set only in live mode, when every setting exists. */
  live: LiveSettings | null;
  /** Demo mode: start from these reserves instead of the sample ones (used by tests). */
  demoState?: PoolState;
  /** Demo mode: milliseconds between sample price rounds; 0 keeps demo prices still (tests). */
  demoTickMs?: number;
  children: React.ReactNode;
}) {
  const isLive = mode === "asli" && live !== null;
  const [pool, setPool] = useState<PoolStatus>(() =>
    isLive ? { status: "loading" } : { status: "ready", state: demoState ?? demoPool(stocks) },
  );
  const [attempt, setAttempt] = useState(0);
  const [refreshedAt, setRefreshedAt] = useState<number | null>(null);
  const [refreshError, setRefreshError] = useState<string | null>(null);
  // "?prices=paused" starts with automatic price updates off (handy for screenshots and checks).
  const pausedByUrl = useSyncExternalStore(
    noSubscribe,
    () => new URLSearchParams(window.location.search).get("prices") === "paused",
    () => false,
  );
  const [autoChoice, setAutoUpdate] = useState<boolean | null>(null);
  const autoUpdate = autoChoice ?? ((isLive || demoTickMs > 0) && !pausedByUrl);
  const rand = useRef(seeded(7));
  /** Live: whether a read has ever worked, so a failed re-read keeps the numbers on screen. */
  const hasData = useRef(false);

  // Live: first read, then a quiet re-read every LIVE_REFRESH_MS while the tab is visible.
  useEffect(() => {
    if (!isLive || !live) return;
    let cancelled = false;
    const read = () =>
      readPool(live, stocks).then(
        (state) => {
          if (cancelled) return;
          hasData.current = true;
          setPool({ status: "ready", state });
          setRefreshedAt(nowSeconds());
          setRefreshError(null);
        },
        (err: unknown) => {
          if (cancelled) return;
          const raw = err instanceof Error ? err.message : String(err);
          const message = raw.split("\n")[0].slice(0, 200);
          // After a good read, keep showing it and say the refresh failed.
          if (hasData.current) setRefreshError(message);
          else setPool({ status: "error", message });
        },
      );
    read();
    if (!autoUpdate) return () => void (cancelled = true);
    const id = window.setInterval(() => {
      if (document.visibilityState === "visible") read();
    }, LIVE_REFRESH_MS);
    return () => {
      cancelled = true;
      window.clearInterval(id);
    };
  }, [isLive, live, stocks, attempt, autoUpdate]);

  const nextRound = useCallback(() => {
    if (isLive) return;
    const now = nowSeconds();
    setPool((prev) => (prev.status === "ready" ? { status: "ready", state: tickDemo(prev.state, now, rand.current) } : prev));
    setRefreshedAt(now);
  }, [isLive]);

  // Demo: a new sample round on every feed every demoTickMs while the tab is visible.
  useEffect(() => {
    if (isLive || demoTickMs <= 0 || !autoUpdate) return;
    const id = window.setInterval(() => {
      if (document.visibilityState === "visible") nextRound();
    }, demoTickMs);
    return () => window.clearInterval(id);
  }, [isLive, demoTickMs, autoUpdate, nextRound]);

  const ageFeed = useCallback(
    (feed: string) => {
      if (isLive) return;
      setAutoUpdate(false); // otherwise the next round would make it fresh again right away
      setPool((prev) => (prev.status === "ready" ? { status: "ready", state: ageDemoFeed(prev.state, feed, nowSeconds()) } : prev));
    },
    [isLive],
  );

  const recordSwap = useCallback(
    (swap: PoolSwap) => {
      if (isLive) return;
      setPool((prev) => {
        if (prev.status !== "ready") return prev;
        try {
          return { status: "ready", state: applySwap(prev.state, swap) };
        } catch {
          return prev; // the swap card already refuses swaps the pool can't pay
        }
      });
    },
    [isLive],
  );

  /** Live: reads again. Before the first good read it shows "loading"; after it, the numbers stay. */
  const reload = useCallback(() => {
    if (!isLive) return;
    if (!hasData.current) setPool({ status: "loading" });
    setAttempt((n) => n + 1);
  }, [isLive]);

  return (
    <PoolContext
      value={{ mode, pool, recordSwap, reload, refreshedAt, refreshError, autoUpdate, setAutoUpdate, nextRound, ageFeed }}
    >
      {children}
    </PoolContext>
  );
}

/** The shared pool, or null outside a PoolProvider (the swap card still works without one). */
export function usePool(): PoolContextValue | null {
  return useContext(PoolContext);
}
