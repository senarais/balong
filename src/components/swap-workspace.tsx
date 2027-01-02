"use client";

// Feature 8: the swap page. One stock in focus (its price, chart and facts), the swap card beside
// it, and every tradable token below to switch to. The choice lives in the address
// (/swap?token=TSLAx&side=sell), so a link from the overview opens the right stock and side.
// Look: design-md/revolut/DESIGN.md from github.com/VoltAgent/awesome-design-md (MIT), as on the landing
// page: a black band with the stock's colour panel holding the working swap card, a white band with the
// chart and the facts, and a black band with the token list. No shadows and no gradients; pill buttons.
// Pictures looked at (nothing copied): app.uniswap.org (the swap as the main object on the page) and
// app.uniswap.org/explore (a row of figures split by thin lines, and a plain token table).
import { ArrowDown, ArrowUp, ArrowUpDown, TriangleAlert } from "lucide-react";
import { useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { usePool } from "@/components/pool-provider";
import { FRESHNESS_TEXT } from "@/components/price-board";
import { PriceChart } from "@/components/price-chart";
import { useRegistry } from "@/components/registry-provider";
import { STATE_TEXT } from "@/components/stock-directory";
import { SwapCard } from "@/components/swap-card";
import { TokenIcon } from "@/components/token-icon";
import { NumberTicker } from "@/components/ui/number-ticker";
import { Status, StatusIndicator, StatusLabel } from "@/components/ui/status";
import { TickerPriceChange } from "@/components/ui/ticker";
import type { DemoStock } from "@/lib/demo-data";
import type { ModeName } from "@/lib/mode";
import { valueInUsdc, type PoolToken } from "@/lib/pool";
import { chainNow, changeOf, feedsFromPool, formatAge, formatSpan, freshness, toDollars, type FeedPrice } from "@/lib/prices";
import { formatAmount } from "@/lib/quote";
import { stockColor } from "@/lib/stock-colors";
import { swapHref, type SwapPick } from "@/lib/swap-url";
import { useNow } from "@/lib/use-now";
import { cn } from "@/lib/utils";

const usd = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });

type Token = { symbol: string; issuer: string; ticker: string; name: string; samplePrice: number };

export function SwapWorkspace({
  stocks,
  mode,
  initial,
}: {
  stocks: DemoStock[];
  mode: ModeName;
  initial: { symbol: string | null; buying: boolean };
}) {
  const registry = useRegistry();
  const allowed = registry?.tradable ?? null;
  const tokens: Token[] = useMemo(
    () =>
      stocks
        .flatMap((s) => s.tokens.map((t) => ({ symbol: t.symbol, issuer: t.issuer, ticker: s.ticker, name: s.name, samplePrice: s.price })))
        // The same rule as the swap card: only tokens the official list confirms (feature 3).
        .filter((t) => !allowed || allowed.has(t.symbol)),
    [stocks, allowed],
  );
  const [pick, setPick] = useState<SwapPick>({ symbol: initial.symbol ?? tokens[0]?.symbol ?? "", buying: initial.buying });
  const cardRef = useRef<HTMLDivElement>(null);
  // A token the list no longer allows falls back to the first one that it does.
  const token = tokens.find((t) => t.symbol === pick.symbol) ?? tokens[0] ?? null;
  const effective: SwapPick | undefined = token ? { symbol: token.symbol, buying: pick.buying } : undefined;

  const shared = usePool();
  const state = shared?.pool.status === "ready" ? shared.pool.state : null;
  const feeds = useMemo(() => (state ? feedsFromPool(state, stocks) : []), [state, stocks]);
  const now = useNow();
  const clock = now === null ? null : state ? chainNow(state, now) : now;

  function choose(next: SwapPick, fromList = false) {
    setPick(next);
    // Keep the address in step without a new history entry or a reload. Other settings in the
    // address (like ?prices=paused) stay.
    const url = new URL(window.location.href);
    const wanted = new URL(swapHref(next.symbol, next.buying), url.origin);
    wanted.searchParams.forEach((value, key) => url.searchParams.set(key, value));
    window.history.replaceState(window.history.state, "", `${wanted.pathname}${url.search}${url.hash}`);
    if (fromList) {
      const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
      cardRef.current?.scrollIntoView?.({ behavior: reduce ? "auto" : "smooth", block: "start" });
    }
  }

  const poolToken = token && state ? (state.tokens.find((t) => t.symbol === token.symbol) ?? null) : null;
  const feed = token ? (feeds.find((f) => f.tokens.includes(token.symbol)) ?? null) : null;
  // One quick switch per stock that still has a tradable token.
  const stockChoices = stocks
    .map((s) => ({ stock: s, first: tokens.find((t) => t.ticker === s.ticker) ?? null }))
    .filter((c): c is { stock: DemoStock; first: Token } => c.first !== null);

  return (
    <div data-landing>
      <section aria-label="Swap" className="bg-black text-white">
        <div className="mx-auto max-w-[1240px] px-5 pt-10 pb-14 md:pt-14 md:pb-20">
          <div className="flex flex-wrap items-end justify-between gap-x-10 gap-y-5">
            <div>
              <p className="text-[15px] text-ink-soft">Swap</p>
              <h1 className="heading-large mt-2">{token ? token.name : "Swap"}</h1>
            </div>
            {stockChoices.length > 1 && (
              <div role="group" aria-label="Stock in focus" className="flex flex-wrap gap-2">
                {stockChoices.map(({ stock, first }) => {
                  const current = token?.ticker === stock.ticker;
                  return (
                    <button
                      key={stock.ticker}
                      type="button"
                      aria-pressed={current}
                      onClick={() => choose({ symbol: first.symbol, buying: pick.buying })}
                      className={cn("btn btn-small focus-visible:outline-white", current ? "btn-solid" : "btn-outline")}
                    >
                      {stock.ticker}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {token === null ? (
            <div className="light card-swap mt-10 text-ink">
              <SwapCard stocks={stocks} mode={mode} />
            </div>
          ) : (
            <div
              className="stock-panel mt-8 grid gap-8 rounded-[20px] p-5 sm:p-8 md:mt-10 md:rounded-[28px] lg:grid-cols-[minmax(0,1fr)_440px] lg:gap-12 lg:p-12"
              style={{ "--panel": stockColor(token.ticker) } as CSSProperties}
            >
              <StockHeader token={token} feed={feed} clock={clock} />
              <div ref={cardRef} className="light card-swap scroll-mt-24 text-ink">
                <SwapCard stocks={stocks} mode={mode} pick={effective} onPick={(next) => choose(next)} />
              </div>
            </div>
          )}
        </div>
      </section>

      {token !== null && (
        <section aria-label={`${token.ticker} price and facts`} className="light bg-white">
          <div className="mx-auto max-w-[1240px] px-5 py-14 md:py-20">
            <section aria-label={`${token.ticker} price chart`} className="min-w-0">
              <h2 className="heading">{token.ticker} price, round by round</h2>
              {feed ? (
                <PriceChart
                  key={feed.feed}
                  flat
                  className="mt-6"
                  history={feed.history}
                  decimals={feed.decimals}
                  ticker={token.ticker}
                  stopped={!feed.usable}
                />
              ) : (
                <p role="status" className="copy mt-4 text-ink-soft">
                  {shared?.pool.status === "error" ? "The pool could not be read, so there is no chart." : "Reading the price feed…"}
                </p>
              )}
            </section>
            <Facts token={token} poolToken={poolToken} feed={feed} clock={clock} usdcDecimals={state?.usdcDecimals ?? 6} isDemo={mode !== "live"} />
          </div>
        </section>
      )}

      {tokens.length > 0 && (
        <section aria-labelledby="market-title" className="bg-black text-white">
          <div className="mx-auto max-w-[1240px] px-5 py-14 md:py-20">
            <MarketTable
              tokens={tokens}
              feeds={feeds}
              poolTokens={state?.tokens ?? []}
              usdcDecimals={state?.usdcDecimals ?? 6}
              selected={token?.symbol ?? null}
              buying={pick.buying}
              onChoose={(next) => choose(next, true)}
            />
          </div>
        </section>
      )}
    </div>
  );
}

function StockHeader({ token, feed, clock }: { token: Token; feed: FeedPrice | null; clock: number | null }) {
  const price = feed ? (feed.answer > 0n ? toDollars(feed.answer, feed.decimals) : null) : token.samplePrice;
  const [start] = useState(price ?? 0);
  const change = feed ? changeOf(feed.history, feed.decimals) : null;
  const fresh = feed && clock !== null ? freshness(feed.updatedAt, feed.answer, feed.maxPriceAge, clock) : null;
  const label = fresh ? FRESHNESS_TEXT[fresh.state] : null;
  const stopped = fresh !== null && (fresh.state === "stale" || fresh.state === "unreadable");
  return (
    <section aria-label={`${token.symbol} in focus`} className="flex min-w-0 flex-col justify-between gap-8 text-black">
      <div className="flex items-center gap-3">
        <span className="grid size-14 shrink-0 place-items-center rounded-full bg-white">
          <TokenIcon symbol={token.symbol} className="size-11 text-[13px]" />
        </span>
        <div className="min-w-0">
          <p className="heading-small">{token.symbol}</p>
          <p className="text-[15px]">by {token.issuer}</p>
        </div>
      </div>
      <div>
        <p
          className={cn(
            "figure figure-large text-[clamp(56px,8vw,112px)] leading-none tracking-[-0.05em]",
            stopped && "line-through decoration-4",
          )}
        >
          {price === null ? (
            "–"
          ) : (
            <>
              $<NumberTicker value={price} startValue={start} decimalPlaces={2} />
            </>
          )}
        </p>
        <div className="mt-5 flex flex-wrap items-center gap-2">
          {change && (
            <span className="label-pill" title="Change across the feed's recent rounds">
              {change.pct >= 0 ? "+" : "−"}
              {Math.abs(change.pct).toFixed(2)}%
            </span>
          )}
          {label && (
            <span className="label-pill items-center gap-2">
              <span aria-hidden="true" className={cn("size-2 rounded-full bg-black", stopped && "bg-transparent ring-2 ring-black")} />
              {label.label}
            </span>
          )}
        </div>
        {stopped && feed && (
          <p role="alert" className="mt-6 flex items-start gap-3 rounded-[16px] bg-black p-4 text-[15px] text-white">
            <TriangleAlert aria-hidden="true" className="mt-0.5 size-5 shrink-0" />
            <span>
              {fresh?.state === "unreadable"
                ? `No usable ${token.ticker} price, so ${feed.tokens.join(" and ")} can't be swapped.`
                : `The ${token.ticker} price is older than ${formatSpan(feed.maxPriceAge)}, so swaps of ${feed.tokens.join(" and ")} are paused until the feed sends a new one.`}
            </span>
          </p>
        )}
        <p className="mt-6 max-w-[44ch] text-[16px] leading-normal">
          Swaps with USDC at the feed price. The pool takes a flat 0.3% fee, and you always see the least you can receive.
        </p>
      </div>
    </section>
  );
}

function short(address: string): string {
  return address.length > 12 ? `${address.slice(0, 6)}…${address.slice(-4)}` : address;
}

function Facts({
  token,
  poolToken,
  feed,
  clock,
  usdcDecimals,
  isDemo,
}: {
  token: Token;
  poolToken: PoolToken | null;
  feed: FeedPrice | null;
  clock: number | null;
  usdcDecimals: number;
  isDemo: boolean;
}) {
  const registry = useRegistry();
  const row = registry?.rows.find((r) => r.symbol === token.symbol) ?? null;
  const state = row ? STATE_TEXT[row.state] : null;
  const fresh = feed && clock !== null ? freshness(feed.updatedAt, feed.answer, feed.maxPriceAge, clock) : null;
  const held = poolToken
    ? `${formatAmount(poolToken.reserve, poolToken.tokenDecimals, 2)} ${token.symbol}` +
      (poolToken.price > 0n
        ? ` (${usd.format(toDollars(valueInUsdc(poolToken.reserve, poolToken.price, poolToken.tokenDecimals, poolToken.feedDecimals, usdcDecimals), usdcDecimals))})`
        : "")
    : "…";
  return (
    <section aria-label={`${token.symbol} facts`} className="mt-14 min-w-0 md:mt-20">
      <h2 className="heading-small">About {token.symbol}</h2>
      <dl className="mt-6 grid border-t border-line sm:grid-cols-2 lg:grid-cols-4">
        <Fact term="Price feed" value={feed ? feed.description : "…"} />
        <Fact term="Latest round" value={feed && feed.round > 0n ? `#${feed.round.toString()}` : "–"} />
        <Fact term="Updated" value={fresh === null ? "…" : fresh.age === null ? "Never" : formatAge(fresh.age)} />
        <Fact term="Swaps stop after" value={feed ? formatSpan(feed.maxPriceAge) : "…"} />
        <Fact term="In the pool" value={held} />
        <Fact
          term={isDemo ? "Token contract (sample)" : "Token contract"}
          value={poolToken ? <span title={poolToken.address}>{short(poolToken.address)}</span> : "…"}
        />
        <Fact term="Issuer" value={token.issuer} />
        <Fact
          term="Official list"
          value={
            state ? (
              <Status tone={state.tone} title={state.help}>
                <StatusIndicator />
                <StatusLabel>{state.label}</StatusLabel>
              </Status>
            ) : (
              "…"
            )
          }
        />
      </dl>
    </section>
  );
}

// One figure of the strip: a thin line under every cell, and between cells on wide screens.
function Fact({ term, value }: { term: string; value: ReactNode }) {
  return (
    <div className="min-w-0 border-b border-line py-5 sm:pr-6 sm:[&:nth-child(2n)]:border-l sm:[&:nth-child(2n)]:pl-6 lg:[&:not(:nth-child(4n+1))]:border-l lg:[&:not(:nth-child(4n+1))]:pl-6 lg:[&:nth-child(4n+1)]:pl-0">
      <dt className="text-[14px] text-ink-soft">{term}</dt>
      <dd className="figure mt-1.5 text-[18px] font-medium break-words">{value}</dd>
    </div>
  );
}

type SortKey = "name" | "price" | "change" | "held";
type Row = {
  token: Token;
  price: number | null;
  change: number | null;
  held: number | null;
  heldText: string;
  usable: boolean;
};

function MarketTable({
  tokens,
  feeds,
  poolTokens,
  usdcDecimals,
  selected,
  buying,
  onChoose,
}: {
  tokens: Token[];
  feeds: FeedPrice[];
  poolTokens: PoolToken[];
  usdcDecimals: number;
  selected: string | null;
  buying: boolean;
  onChoose: (next: SwapPick) => void;
}) {
  const [sort, setSort] = useState<{ key: SortKey; desc: boolean } | null>(null);
  const rows: Row[] = useMemo(() => {
    const list = tokens.map((token) => {
      const feed = feeds.find((f) => f.tokens.includes(token.symbol)) ?? null;
      const pt = poolTokens.find((t) => t.symbol === token.symbol) ?? null;
      const change = feed ? changeOf(feed.history, feed.decimals) : null;
      const value =
        pt && pt.price > 0n ? valueInUsdc(pt.reserve, pt.price, pt.tokenDecimals, pt.feedDecimals, usdcDecimals) : null;
      return {
        token,
        price: feed ? (feed.answer > 0n ? toDollars(feed.answer, feed.decimals) : null) : token.samplePrice,
        change: change?.pct ?? null,
        held: value === null ? null : toDollars(value, usdcDecimals),
        heldText: pt ? `${formatAmount(pt.reserve, pt.tokenDecimals, 2)}` : "…",
        usable: feed ? feed.usable : true,
      };
    });
    if (!sort) return list;
    const val = (r: Row): number | string =>
      sort.key === "name" ? r.token.symbol : sort.key === "price" ? (r.price ?? -1) : sort.key === "change" ? (r.change ?? -Infinity) : (r.held ?? -1);
    return [...list].sort((a, b) => {
      const x = val(a);
      const y = val(b);
      const c = typeof x === "string" ? x.localeCompare(String(y)) : x - (y as number);
      return sort.desc ? -c : c;
    });
  }, [tokens, feeds, poolTokens, usdcDecimals, sort]);

  function toggle(key: SortKey) {
    setSort((s) => (s?.key === key ? (s.desc ? null : { key, desc: true }) : { key, desc: false }));
  }
  const ariaSort = (key: SortKey) => (sort?.key === key ? (sort.desc ? "descending" : "ascending") : "none");

  return (
    <>
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_380px] lg:items-end">
        <h2 id="market-title" className="heading">
          Every tradable token
        </h2>
        <p className="copy text-ink-soft">Each issuer&apos;s token of a stock trades at that stock&apos;s one feed price.</p>
      </div>

      <div className="mt-10 hidden md:block">
        <table className="w-full text-left text-[15px]">
          <caption className="sr-only">Tradable tokens with price, change and amount in the pool</caption>
          <thead className="border-b border-line text-[14px] text-ink-soft">
            <tr>
              <SortHead label="Token" k="name" sort={sort} ariaSort={ariaSort("name")} onToggle={toggle} />
              <SortHead label="Price" k="price" sort={sort} ariaSort={ariaSort("price")} onToggle={toggle} right />
              <SortHead label="Change" k="change" sort={sort} ariaSort={ariaSort("change")} onToggle={toggle} right />
              <SortHead label="In the pool" k="held" sort={sort} ariaSort={ariaSort("held")} onToggle={toggle} right />
              <th scope="col" className="py-3 pl-4 text-right font-medium">
                <span className="sr-only">Swap</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => {
              const on = r.token.symbol === selected;
              return (
                <tr key={r.token.symbol} className={cn("border-b border-line", on && "bg-white/[0.06]")}>
                  <td className="py-4 pr-4 pl-3">
                    <NameCell token={r.token} on={on} />
                  </td>
                  <td className={cn("figure px-4 py-4 text-right text-[17px] font-medium", !r.usable && "text-ink-soft line-through")}>
                    {r.price === null ? "–" : usd.format(r.price)}
                  </td>
                  <td className="px-4 py-4 text-right text-[14px]">
                    {r.change === null ? "–" : <TickerPriceChange change={r.change} className="justify-end" />}
                  </td>
                  <td className="figure px-4 py-4 text-right text-ink-soft">
                    {r.heldText}
                    {r.held !== null && <span className="ml-1 text-[13px]">({usd.format(r.held)})</span>}
                  </td>
                  <td className="py-4 pr-3 pl-4">
                    <RowActions symbol={r.token.symbol} on={on} buying={buying} onChoose={onChoose} />
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <ul className="mt-8 border-t border-line md:hidden" aria-label="Tradable tokens">
        {rows.map((r) => {
          const on = r.token.symbol === selected;
          return (
            <li key={r.token.symbol} className={cn("border-b border-line px-1 py-5", on && "bg-white/[0.06] px-3")}>
              <div className="flex items-start justify-between gap-3">
                <NameCell token={r.token} on={on} />
                <div className="text-right">
                  <p className={cn("figure text-[17px] font-medium", !r.usable && "text-ink-soft line-through")}>
                    {r.price === null ? "–" : usd.format(r.price)}
                  </p>
                  {r.change !== null && (
                    <span className="text-[13px]">
                      <TickerPriceChange change={r.change} />
                    </span>
                  )}
                </div>
              </div>
              <p className="figure mt-3 text-[14px] text-ink-soft">
                In the pool: {r.heldText} {r.token.symbol}
                {r.held !== null && ` (${usd.format(r.held)})`}
              </p>
              <RowActions symbol={r.token.symbol} on={on} buying={buying} onChoose={onChoose} className="mt-4 justify-start" />
            </li>
          );
        })}
      </ul>
    </>
  );
}

function SortHead({
  label,
  k,
  sort,
  ariaSort,
  onToggle,
  right,
}: {
  label: string;
  k: SortKey;
  sort: { key: SortKey; desc: boolean } | null;
  ariaSort: "ascending" | "descending" | "none";
  onToggle: (k: SortKey) => void;
  right?: boolean;
}) {
  const Icon = sort?.key !== k ? ArrowUpDown : sort.desc ? ArrowDown : ArrowUp;
  return (
    <th scope="col" aria-sort={ariaSort} className={cn("px-4 py-2 font-medium first:pl-3", right && "text-right")}>
      <button
        type="button"
        onClick={() => onToggle(k)}
        className="-mx-2 inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-full px-3 hover:bg-white/10 hover:text-ink focus-visible:outline-2 focus-visible:outline-white"
      >
        {label}
        <Icon className="size-3.5" aria-hidden="true" />
      </button>
    </th>
  );
}

function NameCell({ token, on }: { token: Token; on: boolean }) {
  return (
    <div className="flex items-center gap-3">
      <span className="grid size-11 shrink-0 place-items-center rounded-full bg-white">
        <TokenIcon symbol={token.symbol} className="size-9" />
      </span>
      <div>
        <p className="flex flex-wrap items-center gap-2 text-[16px] font-medium">
          {token.symbol}
          {on && (
            <span
              className="rounded-full px-2.5 py-0.5 text-[12px] font-medium text-black"
              style={{ background: stockColor(token.ticker) }}
            >
              Selected
            </span>
          )}
        </p>
        <p className="text-[14px] text-ink-soft">
          {token.name} · {token.issuer}
        </p>
      </div>
    </div>
  );
}

function RowActions({
  symbol,
  on,
  buying,
  onChoose,
  className,
}: {
  symbol: string;
  on: boolean;
  buying: boolean;
  onChoose: (next: SwapPick) => void;
  className?: string;
}) {
  const base = "btn btn-small min-w-[76px] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white";
  return (
    <div className={cn("flex justify-end gap-2", className)}>
      <button
        type="button"
        aria-label={`Buy ${symbol}`}
        aria-pressed={on && buying}
        onClick={() => onChoose({ symbol, buying: true })}
        className={cn(base, on && buying ? "btn-solid" : "btn-outline")}
      >
        Buy
      </button>
      <button
        type="button"
        aria-label={`Sell ${symbol}`}
        aria-pressed={on && !buying}
        onClick={() => onChoose({ symbol, buying: false })}
        className={cn(base, on && !buying ? "btn-solid" : "btn-outline")}
      >
        Sell
      </button>
    </div>
  );
}
