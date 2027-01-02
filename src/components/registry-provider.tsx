"use client";

// The official stock list for the page (feature 3). It lines the list up with the shared pool, so the
// directory and the swap card agree on which tokens are tradable.
//
// Live: the list comes from Supabase and the pool from the contract; both must be set up.
// Otherwise the directory shows the sample list against the sample pool ("mode contoh").
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { usePool } from "@/components/pool-provider";
import type { DemoStock } from "@/lib/demo-data";
import { demoPool, type PoolState } from "@/lib/pool";
import { readRegistry, type RegistrySettings } from "@/lib/read-registry";
import { demoRegistry, reconcile, tradableSymbols, type DirectoryRow, type PoolListing, type RegistryEntry } from "@/lib/registry";

export type RegistryValue = {
  /** Where the list comes from. */
  source: "asli" | "contoh";
  status: "loading" | "ready" | "error";
  message?: string;
  rows: DirectoryRow[];
  /** Symbols the swap card may offer; null means no filter (live pool without a live list). */
  tradable: Set<string> | null;
  /** Live pool mode is on but the list's settings are missing. */
  listMissing: boolean;
  reload: () => void;
};

const RegistryContext = createContext<RegistryValue | null>(null);

const listing = (state: PoolState): PoolListing[] =>
  state.tokens.map((t) => ({ address: t.address, symbol: t.symbol, listed: t.listed }));

export function RegistryProvider({
  stocks,
  settings,
  demoEntries,
  children,
}: {
  stocks: DemoStock[];
  /** Set only when the page is in live mode and the Supabase settings exist. */
  settings: RegistrySettings | null;
  /** Demo mode: use these entries instead of the sample list (used by tests). */
  demoEntries?: RegistryEntry[];
  children: React.ReactNode;
}) {
  const shared = usePool();
  const poolIsLive = shared?.mode === "asli";
  const live = settings !== null && poolIsLive;
  const [entries, setEntries] = useState<{ status: "loading" | "ready" | "error"; list: RegistryEntry[]; message?: string }>(
    () => (live ? { status: "loading", list: [] } : { status: "ready", list: demoEntries ?? demoRegistry(stocks) }),
  );
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!live || !settings) return;
    let cancelled = false;
    readRegistry(settings).then(
      (list) => !cancelled && setEntries({ status: "ready", list }),
      (err: unknown) =>
        !cancelled &&
        setEntries({ status: "error", list: [], message: (err instanceof Error ? err.message : String(err)).slice(0, 200) }),
    );
    return () => {
      cancelled = true;
    };
  }, [live, settings, attempt]);

  const reload = useCallback(() => {
    if (!live) return;
    setEntries({ status: "loading", list: [] });
    setAttempt((n) => n + 1);
  }, [live]);

  const value = useMemo<RegistryValue>(() => {
    const listMissing = poolIsLive && settings === null;
    if (!live) {
      // Sample list against the sample pool. In demo mode that is the same pool the swap card books
      // into, so the directory follows demo swaps' listings too.
      const pool = !poolIsLive && shared?.pool.status === "ready" ? shared.pool.state : demoPool(stocks);
      const rows = reconcile(entries.list, listing(pool));
      return { source: "contoh", status: "ready", rows, tradable: poolIsLive ? null : tradableSymbols(rows), listMissing, reload };
    }
    if (entries.status !== "ready" || shared?.pool.status !== "ready") {
      const status = entries.status === "error" || shared?.pool.status === "error" ? "error" : "loading";
      const message =
        entries.message ?? (shared?.pool.status === "error" ? `The pool could not be read: ${shared.pool.message}` : undefined);
      return { source: "asli", status, message, rows: [], tradable: new Set(), listMissing, reload };
    }
    const rows = reconcile(entries.list, listing(shared.pool.state));
    return { source: "asli", status: "ready", rows, tradable: tradableSymbols(rows), listMissing, reload };
  }, [live, poolIsLive, settings, shared, stocks, entries, reload]);

  return <RegistryContext value={value}>{children}</RegistryContext>;
}

export function useRegistry(): RegistryValue | null {
  return useContext(RegistryContext);
}
