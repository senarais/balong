"use client";

// Feature 9: the user's transaction history. Every swap, deposit and withdrawal of the connected
// wallet, newest first, grouped by day.
// Where it reads from:
// - Demo mode: made-up past trades of the sample wallet, then whatever was tried this visit.
// - Live mode: Supabase (balong.transactions) after asking the server to copy new pool events in;
//   straight from the chain when Supabase isn't set up, is still catching up or can't be read.
// Look: design-md/revolut/DESIGN.md from github.com/VoltAgent/awesome-design-md (MIT), as on the landing
// and swap pages: a black band with the title and the totals as a row of big figures split by thin lines,
// then a white band with pill filters and the trades grouped by day as plain rows with thin lines between
// them. No shadows and no gradients; pill buttons.
// Pictures looked at (nothing copied): app.uniswap.org/explore/transactions (one plain row per trade:
// what happened, the amounts, the time) and app.uniswap.org/explore (the row of figures).
// Parts kept from before: Magic UI "Number Ticker" (MIT) for the totals, Kibo UI "Relative Time" (MIT)
// form for the time in two zones, and Kibo UI "Status" (MIT) for the row state.
import {
  ArrowDownLeft,
  ArrowUpRight,
  ChevronDown,
  ExternalLink,
  History as HistoryIcon,
  Minus,
  Plus,
  RefreshCw,
  TriangleAlert,
  Wallet,
} from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { usePool } from "@/components/pool-provider";
import { TokenIcon } from "@/components/token-icon";
import { NumberTicker } from "@/components/ui/number-ticker";
import { Status, StatusIndicator, StatusLabel } from "@/components/ui/status";
import { useWallet } from "@/components/wallet-provider";
import type { DemoStock } from "@/lib/demo-data";
import { sampleHistory } from "@/lib/demo-history";
import {
  filterCounts,
  fmt,
  groupByDay,
  itemDetail,
  itemTitle,
  matchesFilter,
  recordToItem,
  sortHistory,
  summarizeHistory,
  timeAgo,
  type HistoryFilter,
  type HistoryItem,
  type HistoryKind,
  type HistoryRecord,
} from "@/lib/history";
import type { ModeName } from "@/lib/mode";
import { readChainHistory } from "@/lib/read-history";
import type { LiveSettings } from "@/lib/read-pool";
import type { RegistrySettings } from "@/lib/read-registry";
import { USDC_DECIMALS } from "@/lib/quote";
import { readHistoryRows, type SyncResult } from "@/lib/supabase-history";
import { useNow } from "@/lib/use-now";
import { cn } from "@/lib/utils";
import { explorerTxUrl, shortAddress } from "@/lib/wallet";

type Source = "sample" | "supabase" | "chain";

type LiveState =
  | { status: "idle" }
  | { status: "loading" }
  | { status: "ready"; records: HistoryRecord[]; source: Source; note: string | null; readAt: number }
  | { status: "error"; message: string };

const FILTERS: { id: HistoryFilter; label: string }[] = [
  { id: "all", label: "All" },
  { id: "buy", label: "Buys" },
  { id: "sell", label: "Sells" },
  { id: "liquidity", label: "Pool moves" },
];

const KIND_LOOK: Record<HistoryKind, { icon: typeof Plus; dot: string; chip: string; word: string }> = {
  buy: { icon: ArrowDownLeft, dot: "bg-gain", chip: "bg-gain/12 text-gain", word: "Buy" },
  sell: { icon: ArrowUpRight, dot: "bg-koi", chip: "bg-koi-light text-koi-dark", word: "Sell" },
  add: { icon: Plus, dot: "bg-moss", chip: "bg-foam text-moss-dark", word: "Add" },
  remove: { icon: Minus, dot: "bg-ink-soft", chip: "bg-mist text-ink-soft", word: "Withdraw" },
};

export function HistoryView({
  stocks,
  mode,
  live,
  supabase,
  fromBlock,
}: {
  stocks: DemoStock[];
  mode: ModeName;
  /** Set only in live mode. */
  live: LiveSettings | null;
  /** Supabase settings (live mode with both public keys), or null. */
  supabase: RegistrySettings | null;
  /** NEXT_PUBLIC_POOL_FROM_BLOCK, when set. */
  fromBlock?: number;
}) {
  const wallet = useWallet();
  const shared = usePool();
  const now = useNow();
  const isLive = mode === "live" && live !== null;
  const address = wallet?.status === "connected" ? wallet.address : null;
  const wrongChain = wallet?.wrongChain ?? false;
  const [filter, setFilter] = useState<HistoryFilter>("all");

  // Demo: sample trades stay pinned to when the page opened. Nothing is shown before the browser has
  // a clock (`now`), so the server's own value of this never reaches the screen.
  const [anchor] = useState(() => Math.floor(Date.now() / 1000));

  const live$ = useLiveHistory(isLive ? live : null, supabase, address && !wrongChain ? address : null, fromBlock);

  const poolState = shared?.pool.status === "ready" ? shared.pool.state : null;
  const liveRecords = live$.status === "ready" ? live$.records : null;
  const activity = shared?.activity;
  const items: HistoryItem[] | null = useMemo(() => {
    if (!isLive) {
      if (!address) return null;
      return sortHistory([...sampleHistory(stocks, anchor), ...(activity ?? [])]);
    }
    if (!liveRecords || !live) return null;
    const byAddress = new Map((poolState?.tokens ?? []).map((t) => [t.address.toLowerCase(), { symbol: t.symbol, decimals: t.tokenDecimals }]));
    return sortHistory(
      liveRecords.map((r) =>
        recordToItem(r, live.usdc, (a) => byAddress.get(a.toLowerCase()) ?? null, poolState?.usdcDecimals ?? USDC_DECIMALS),
      ),
    );
  }, [isLive, address, stocks, anchor, activity, liveRecords, live, poolState]);

  const shown = useMemo(() => (items ? items.filter((i) => matchesFilter(i, filter)) : []), [items, filter]);
  const counts = useMemo(() => filterCounts(items ?? []), [items]);
  const source: Source = isLive ? (live$.status === "ready" ? live$.source : "chain") : "sample";

  const connected = wallet !== null && wallet.status === "connected" && !wrongChain;
  const showList = connected && !(isLive && live$.status === "error") && items !== null && now !== null;

  return (
    <div data-landing>
      <section aria-label="Overview of your history" className="bg-black text-white">
        <div className="mx-auto max-w-[1240px] px-5 pt-10 pb-14 md:pt-14 md:pb-20">
          <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_420px] lg:items-end">
            <div className="min-w-0">
              <p className="text-[15px] text-ink-soft">History</p>
              <h1 className="heading-large mt-2">Your history</h1>
            </div>
            <p className="copy text-ink-soft">
              Every swap and pool move from your wallet, newest first, with the fee and the feed price each one used.
            </p>
          </div>
          {address && (
            <div className="mt-8 flex flex-wrap items-center gap-2">
              <span className="label-pill figure items-center gap-2">
                <Wallet className="size-4" aria-hidden="true" />
                <span className="sr-only">Wallet </span>
                {shortAddress(address)}
              </span>
              <SourceStatus source={source} />
              {isLive && (
                <button
                  type="button"
                  onClick={live$.reload}
                  disabled={live$.status === "loading"}
                  className="btn btn-small btn-outline focus-visible:outline-white disabled:cursor-wait"
                >
                  <RefreshCw className={cn("size-4", live$.status === "loading" && "motion-safe:animate-spin")} aria-hidden="true" />
                  Read again
                </button>
              )}
            </div>
          )}
          {!isLive && address && (
            <p className="mt-5 flex max-w-[70ch] items-start gap-2 text-[15px] text-ink-soft">
              <HistoryIcon className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
              <span>
                The sample wallet&apos;s older trades are made up. Swaps and pool moves you try in this visit are added on top,
                marked &ldquo;This visit&rdquo;.
              </span>
            </p>
          )}
          {isLive && live$.status === "ready" && live$.note && (
            <p role="status" className="mt-5 flex max-w-[70ch] items-start gap-3 rounded-[16px] bg-white p-4 text-[15px] text-black">
              <TriangleAlert className="mt-0.5 size-5 shrink-0" aria-hidden="true" />
              <span>{live$.note}</span>
            </p>
          )}
          {showList && <Summary items={items} />}
          {connected && !showList && !(isLive && live$.status === "error") && <SummaryLoading />}
        </div>
      </section>

      <section aria-label="Your trades" className="light bg-white">
        <div className="mx-auto max-w-[1240px] px-5 py-12 md:py-16">
          {wallet === null || wallet.status !== "connected" ? (
            <NotConnected connecting={wallet?.status === "connecting"} onConnect={wallet?.openPicker} />
          ) : wrongChain ? (
            <WrongChain chainName={wallet.chainName} onSwitch={wallet.switchChain} />
          ) : isLive && live$.status === "error" ? (
            <ReadError message={live$.message} onRetry={live$.reload} />
          ) : items === null || now === null ? (
            <Loading />
          ) : (
            <>
              <div role="group" aria-label="Show" className="flex flex-wrap gap-2">
                {FILTERS.map((f) => {
                  const on = filter === f.id;
                  return (
                    <button
                      key={f.id}
                      type="button"
                      aria-pressed={on}
                      onClick={() => setFilter(f.id)}
                      className={cn("btn btn-small gap-2 focus-visible:outline-black", on ? "btn-solid" : "btn-outline")}
                    >
                      {f.label}
                      <span className={cn("figure rounded-full px-1.5 text-[12px]", on ? "bg-white/20" : "bg-foam text-ink-soft")}>
                        {counts[f.id]}
                      </span>
                    </button>
                  );
                })}
              </div>
              {items.length === 0 ? (
                <Empty />
              ) : shown.length === 0 ? (
                <p className="copy mt-10 border-y border-line py-10 text-center text-ink-soft">Nothing of this kind yet.</p>
              ) : (
                <DayList items={shown} now={now} chainId={live?.chainId ?? null} />
              )}
              {isLive && live$.status === "ready" && (
                <p className="mt-8 text-[14px] text-ink-soft">
                  {live$.source === "supabase" ? "From the saved history in Supabase" : "Read straight from the chain"}
                  {fromBlock === undefined ? ", recent blocks only (about the last week)." : `, from block ${fromBlock.toLocaleString("en-US")}.`}
                </p>
              )}
            </>
          )}
        </div>
      </section>
    </div>
  );
}

/** Live mode: asks the server to copy new events into Supabase, then reads the wallet's rows. */
function useLiveHistory(
  live: LiveSettings | null,
  supabase: RegistrySettings | null,
  address: string | null,
  fromBlock: number | undefined,
) {
  const [state, setState] = useState<LiveState>({ status: "idle" });
  const [attempt, setAttempt] = useState(0);
  const reload = useCallback(() => setAttempt((n) => n + 1), []);

  useEffect(() => {
    if (!live || !address) return;
    let cancelled = false;
    const done = (next: LiveState) => {
      if (!cancelled) setState(next);
    };
    // Starting a fresh read shows the loading state right away.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setState({ status: "loading" });
    (async () => {
      let note: string | null = null;
      if (supabase) {
        const sync = await fetch("/api/history/sync", { method: "POST" })
          .then((r) => r.json() as Promise<SyncResult>)
          .catch(() => null);
        if (sync?.status === "synced" && sync.caughtUp) {
          try {
            const records = await readHistoryRows(supabase, live.pool, address);
            return done({ status: "ready", records, source: "supabase", note: null, readAt: Date.now() });
          } catch (err) {
            note = `${err instanceof Error ? err.message : "Supabase could not be read."} This list comes straight from the chain.`;
          }
        } else if (sync?.status === "synced") {
          note = "The saved history in Supabase is still catching up, so this list comes straight from the chain.";
        } else if (sync?.status === "error") {
          note = `Saving the history to Supabase failed (${sync.message}). This list comes straight from the chain.`;
        }
        // "skipped": the server has no key to save with; reading the chain is the normal path then.
      }
      try {
        const { records } = await readChainHistory(live, { account: address, fromBlock });
        done({ status: "ready", records, source: "chain", note, readAt: Date.now() });
      } catch (err) {
        const raw = err instanceof Error ? err.message : String(err);
        done({ status: "error", message: raw.split("\n")[0].slice(0, 200) });
      }
    })();
    return () => void (cancelled = true);
  }, [live, supabase, address, fromBlock, attempt]);

  return { ...state, reload } as LiveState & { reload: () => void };
}

function SourceStatus({ source }: { source: Source }) {
  const text = source === "sample" ? "Sample wallet" : source === "supabase" ? "Saved history" : "From the chain";
  return (
    <Status tone={source === "sample" ? "wait" : "ok"}>
      <StatusIndicator />
      <StatusLabel>{text}</StatusLabel>
    </Status>
  );
}

const toUsd = (units: bigint) => Number(units) / 10 ** USDC_DECIMALS;

function Summary({ items }: { items: HistoryItem[] }) {
  const s = summarizeHistory(items);
  const cards: { label: string; value: number; decimals: number; prefix?: string; note: string }[] = [
    { label: "Swaps", value: s.trades, decimals: 0, note: "buys and sells" },
    { label: "Swapped", value: toUsd(s.volumeUsdc), decimals: 2, prefix: "$", note: "in USDC" },
    { label: "Fees paid", value: toUsd(s.feesUsdc), decimals: 2, prefix: "$", note: "0.3% on swaps and deposits" },
    { label: "Pool moves", value: s.poolMoves, decimals: 0, note: "deposits and withdrawals" },
  ];
  return (
    <section aria-label="Summary" className="mt-10 grid grid-cols-2 border-t border-line lg:grid-cols-4">
      {cards.map((c, i) => (
        <div
          key={c.label}
          className={cn(
            "min-w-0 border-b border-line py-6 pr-4 lg:border-b-0",
            i % 2 === 1 && "border-l pl-4 sm:pl-6",
            i === 2 && "lg:border-l lg:pl-6",
            i > 0 && "lg:pl-6",
          )}
        >
          <p className="text-[14px] text-ink-soft">{c.label}</p>
          <p className="figure mt-2 text-[clamp(28px,4vw,48px)] leading-none font-medium tracking-[-0.03em]">
            {c.prefix}
            {/* A firmer spring than the Magic UI default, so the total shows exactly within about a second. */}
            <NumberTicker value={c.value} decimalPlaces={c.decimals} stiffness={120} damping={22} />
          </p>
          <p className="mt-2 text-[13px] text-ink-soft">{c.note}</p>
        </div>
      ))}
    </section>
  );
}

function SummaryLoading() {
  return (
    <div aria-hidden="true" className="mt-10 grid grid-cols-2 gap-4 border-t border-line pt-6 lg:grid-cols-4">
      {[0, 1, 2, 3].map((i) => (
        <div key={i} className="h-[92px] rounded-[16px] bg-white/10 motion-safe:animate-pulse" />
      ))}
    </div>
  );
}

function DayList({ items, now, chainId }: { items: HistoryItem[]; now: number; chainId: number | null }) {
  const days = groupByDay(items, now);
  return (
    <section aria-label="Transactions" className="mt-10 space-y-12">
      {days.map((day) => (
        <div key={day.key}>
          <h2 className="heading-small flex items-baseline gap-3 border-b border-ink pb-3">
            {day.label}
            <span className="figure ml-auto text-[14px] font-normal tracking-normal text-ink-soft">
              {day.items.length} {day.items.length === 1 ? "item" : "items"}
            </span>
          </h2>
          <ul>
            {day.items.map((item) => (
              <li key={item.id}>
                <HistoryRow item={item} now={now} chainId={chainId} />
              </li>
            ))}
          </ul>
        </div>
      ))}
    </section>
  );
}

function HistoryRow({ item, now, chainId }: { item: HistoryItem; now: number; chainId: number | null }) {
  const look = KIND_LOOK[item.kind];
  const Icon = look.icon;
  const iconSymbol = item.symbol ?? (item.kind === "remove" ? "BLP" : "USDC");
  const explorer = item.txHash && chainId !== null ? explorerTxUrl(chainId, item.txHash) : null;
  return (
    <details className="group border-b border-line">
      <summary className="flex cursor-pointer list-none items-center gap-4 rounded-[12px] px-1 py-4 hover:bg-mist focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink md:px-3 [&::-webkit-details-marker]:hidden">
        <span className="relative shrink-0">
          <TokenIcon symbol={iconSymbol} className="size-10 text-[10px]" />
          <span
            aria-hidden="true"
            className={cn("absolute -right-1 -bottom-1 flex size-5 items-center justify-center rounded-full ring-2 ring-surface", look.chip)}
          >
            <Icon className="size-3" />
          </span>
        </span>
        <span className="min-w-0 flex-1">
          <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <span className="text-[16px] font-medium">{itemTitle(item)}</span>
            <OriginStatus origin={item.origin} />
          </span>
          <span className="figure mt-0.5 block text-[14px] text-ink-soft">{itemDetail(item)}</span>
        </span>
        <span className="flex shrink-0 flex-col items-end gap-1 text-right">
          <span className="text-[14px] text-ink-soft">{timeAgo(item.time, now)}</span>
          <ChevronDown className="size-4 text-ink-soft transition group-open:rotate-180" aria-hidden="true" />
        </span>
      </summary>
      <div className="grid gap-5 px-1 pt-1 pb-6 text-[15px] md:grid-cols-[auto_minmax(0,1fr)] md:px-3 md:pl-[70px]">
        <TimeZones time={item.time} />
        <dl className="grid min-w-0 grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-1.5">
          <dt className="text-ink-soft">Kind</dt>
          <dd>{look.word}</dd>
          <dt className="text-ink-soft">Sent</dt>
          <dd className="figure">{item.paid.map((p) => fmt(p, 6)).join(" + ")}</dd>
          <dt className="text-ink-soft">Received</dt>
          <dd className="figure">{item.got.map((p) => fmt(p, 6)).join(" + ") || "Nothing"}</dd>
          {item.block !== null && (
            <>
              <dt className="text-ink-soft">Block</dt>
              <dd className="figure">{item.block.toLocaleString("en-US")}</dd>
            </>
          )}
          {item.recipient !== item.account && (
            <>
              <dt className="text-ink-soft">Sent by</dt>
              <dd className="figure">{shortAddress(item.account)}</dd>
              <dt className="text-ink-soft">Paid to</dt>
              <dd className="figure">{shortAddress(item.recipient)}</dd>
            </>
          )}
          <dt className="text-ink-soft">Transaction</dt>
          <dd className="figure min-w-0">
            {item.txHash === null ? (
              <span className="text-ink-soft">None, demo mode books it without a chain</span>
            ) : explorer ? (
              <a href={explorer} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 font-medium text-ink underline decoration-line underline-offset-4 hover:decoration-ink">
                {shortAddress(item.txHash)} on Etherscan
                <ExternalLink className="size-3.5" aria-hidden="true" />
              </a>
            ) : (
              <span title={item.txHash} className="break-all">
                {shortAddress(item.txHash)} (local test chain, no explorer)
              </span>
            )}
          </dd>
        </dl>
      </div>
    </details>
  );
}

function OriginStatus({ origin }: { origin: HistoryItem["origin"] }) {
  if (origin === "chain") {
    return (
      <Status tone="ok" className="px-2 py-0.5 text-[12px]">
        <StatusIndicator />
        <StatusLabel>Confirmed</StatusLabel>
      </Status>
    );
  }
  return (
    <Status tone={origin === "visit" ? "wait" : "off"} className="px-2 py-0.5 text-[12px]">
      <StatusIndicator />
      <StatusLabel>{origin === "visit" ? "This visit" : "Sample"}</StatusLabel>
    </Status>
  );
}

/** Kibo UI "Relative Time" form: one row per zone with a zone chip, the date and the time. */
function TimeZones({ time }: { time: number }) {
  const zones: { label: string; zone?: string }[] = [{ label: "Your time" }, { label: "UTC", zone: "UTC" }];
  return (
    <div className="rounded-[16px] bg-mist p-3" aria-label="When">
      {zones.map((z) => {
        const date = new Intl.DateTimeFormat("en-US", { timeZone: z.zone, month: "long", day: "numeric", year: "numeric" }).format(time * 1000);
        const clock = new Intl.DateTimeFormat("en-US", {
          timeZone: z.zone,
          hour: "2-digit",
          minute: "2-digit",
          second: "2-digit",
        }).format(time * 1000);
        return (
          <div key={z.label} className="flex items-center gap-3 py-0.5 text-[13px]">
            <span className="w-[74px] shrink-0 rounded-md bg-surface px-1.5 py-0.5 text-center font-mono text-[11px] text-ink-soft">
              {z.label}
            </span>
            <span className="whitespace-nowrap">{date}</span>
            <span className="figure ml-auto whitespace-nowrap pl-3 text-ink-soft">{clock}</span>
          </div>
        );
      })}
    </div>
  );
}

function Panel({ children, label }: { children: React.ReactNode; label: string }) {
  return (
    <section aria-label={label} className="rounded-[20px] bg-mist px-6 py-12 text-center md:rounded-[28px] md:py-16">
      {children}
    </section>
  );
}

function NotConnected({ connecting, onConnect }: { connecting: boolean; onConnect?: () => void }) {
  return (
    <Panel label="Connect a wallet">
      <Wallet className="mx-auto size-8" aria-hidden="true" />
      <h2 className="heading-small mt-4">Connect a wallet to see its history</h2>
      <p className="copy mx-auto mt-2 max-w-[44ch] text-ink-soft">
        The list only shows what one wallet did in the pool. Nothing is signed just to look.
      </p>
      <button
        type="button"
        onClick={onConnect}
        disabled={connecting || !onConnect}
        className="btn btn-solid mt-6 focus-visible:outline-ink disabled:cursor-wait"
      >
        {connecting ? "Connecting…" : "Connect wallet"}
      </button>
    </Panel>
  );
}

function WrongChain({ chainName, onSwitch }: { chainName: string; onSwitch: () => Promise<void> }) {
  return (
    <Panel label="Wrong network">
      <TriangleAlert className="mx-auto size-8 text-koi" aria-hidden="true" />
      <h2 className="heading-small mt-4">Your wallet is on another network</h2>
      <p className="copy mx-auto mt-2 max-w-[44ch] text-ink-soft">The pool lives on {chainName}. Switch to read its history.</p>
      <button
        type="button"
        onClick={() => void onSwitch()}
        className="btn btn-solid mt-6 focus-visible:outline-ink"
      >
        Switch to {chainName}
      </button>
    </Panel>
  );
}

function ReadError({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <Panel label="History could not be read">
      <TriangleAlert className="mx-auto size-8 text-loss" aria-hidden="true" />
      <h2 className="heading-small mt-4">The history could not be read</h2>
      <p className="copy mx-auto mt-2 max-w-[52ch] break-words text-ink-soft">{message}</p>
      <button
        type="button"
        onClick={onRetry}
        className="btn btn-outline mt-6 focus-visible:outline-ink"
      >
        <RefreshCw className="size-4" aria-hidden="true" />
        Try again
      </button>
    </Panel>
  );
}

function Empty() {
  return (
    <div className="mt-10 rounded-[20px] bg-mist px-6 py-12 text-center md:rounded-[28px]">
      <HistoryIcon className="mx-auto size-8" aria-hidden="true" />
      <h2 className="heading-small mt-4">No swaps or pool moves yet</h2>
      <p className="copy mx-auto mt-2 max-w-[44ch] text-ink-soft">Your first swap shows up here as soon as the network confirms it.</p>
      <Link
        href="/swap"
        className="btn btn-solid mt-6 focus-visible:outline-ink"
      >
        Make a swap
      </Link>
    </div>
  );
}

function Loading() {
  return (
    <div aria-busy="true" aria-live="polite">
      <p className="sr-only">Reading your history…</p>
      <div className="space-y-2">
        {[0, 1, 2].map((i) => (
          <div key={i} className="h-[68px] rounded-[16px] bg-line/40 motion-safe:animate-pulse" />
        ))}
      </div>
      <p className="mt-4 text-[14px] text-ink-soft" aria-hidden="true">
        Reading your history…
      </p>
    </div>
  );
}
