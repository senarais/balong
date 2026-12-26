"use client";

// Holds the one shared pool for the whole page, so the swap card and the pool view always show
// the same reserves. Demo mode starts from sample reserves and books each simulated swap into
// them. Live mode reads BalongPool.poolSnapshot() and never falls back to made-up numbers.
import { createContext, useCallback, useContext, useEffect, useState } from "react";
import type { DemoStock } from "@/lib/demo-data";
import type { ModeName } from "@/lib/mode";
import { applySwap, demoPool, type PoolState, type PoolSwap } from "@/lib/pool";
import { readPool, type LiveSettings } from "@/lib/read-pool";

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
};

const PoolContext = createContext<PoolContextValue | null>(null);

export function PoolProvider({
  mode,
  stocks,
  live,
  demoState,
  children,
}: {
  mode: ModeName;
  stocks: DemoStock[];
  /** Set only in live mode, when every setting exists. */
  live: LiveSettings | null;
  /** Demo mode: start from these reserves instead of the sample ones (used by tests). */
  demoState?: PoolState;
  children: React.ReactNode;
}) {
  const isLive = mode === "asli" && live !== null;
  const [pool, setPool] = useState<PoolStatus>(() =>
    isLive ? { status: "loading" } : { status: "ready", state: demoState ?? demoPool(stocks) },
  );
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!isLive || !live) return;
    let cancelled = false;
    readPool(live, stocks).then(
      (state) => !cancelled && setPool({ status: "ready", state }),
      (err: unknown) => {
        if (cancelled) return;
        const raw = err instanceof Error ? err.message : String(err);
        setPool({ status: "error", message: raw.split("\n")[0].slice(0, 200) });
      },
    );
    return () => {
      cancelled = true;
    };
  }, [isLive, live, stocks, attempt]);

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

  const reload = useCallback(() => {
    if (!isLive) return;
    setPool({ status: "loading" });
    setAttempt((n) => n + 1);
  }, [isLive]);

  return <PoolContext value={{ mode, pool, recordSwap, reload }}>{children}</PoolContext>;
}

/** The shared pool, or null outside a PoolProvider (the swap card still works without one). */
export function usePool(): PoolContextValue | null {
  return useContext(PoolContext);
}
