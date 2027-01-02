"use client";

// Feature 8: the swap page. One stock in focus (its price, chart and facts), the swap card beside
// it, and every tradable token below to switch to. The choice lives in the address
// (/swap?token=TSLAx&side=sell), so a link from the overview opens the right stock and side.
// Sections and where their form comes from:
// - Stock header: Magic UI "Number Ticker" (MIT) for the price, Kibo UI "Ticker" and "Status" (MIT).
// - Price chart: shadcn/ui "Area Chart - Interactive" (MIT), see price-chart.tsx.
// - Facts: Magic UI "Magic Card" (MIT) https://magicui.design/docs/components/magic-card
// - Swap card: 21st.dev "Swap Ticket" form, as on the overview (feature 1).
// - Market list: Kibo UI "Table" (MIT) https://www.kibo-ui.com/components/table (sortable column
//   headers, a name cell with an avatar and a muted second line). Kibo's table needs TanStack Table
//   and shadcn; Balong rebuilds the same form with a plain <table>, and stacked rows on phones.
import { ArrowDown, ArrowUp, ArrowUpDown, TriangleAlert } from "lucide-react";
import { useMemo, useRef, useState, type ReactNode } from "react";
import { usePool } from "@/components/pool-provider";
import { FRESHNESS_TEXT } from "@/components/price-board";
import { PriceChart } from "@/components/price-chart";
import { useRegistry } from "@/components/registry-provider";
import { STATE_TEXT } from "@/components/stock-directory";
import { SwapCard } from "@/components/swap-card";
import { TokenIcon } from "@/components/token-icon";
import { Banner, BannerIcon, BannerTitle } from "@/components/ui/banner";
import { MagicCard } from "@/components/ui/magic-card";
import { NumberTicker } from "@/components/ui/number-ticker";
import { Status, StatusIndicator, StatusLabel } from "@/components/ui/status";
import { TickerPriceChange } from "@/components/ui/ticker";
import type { DemoStock } from "@/lib/demo-data";
import type { ModeName } from "@/lib/mode";
import { valueInUsdc, type PoolToken } from "@/lib/pool";
import { chainNow, changeOf, feedsFromPool, formatAge, formatSpan, freshness, toDollars, type FeedPrice } from "@/lib/prices";
import { formatAmount } from "@/lib/quote";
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

  return (
    <div className="mx-auto max-w-[1120px] px-5 pt-10 pb-16 md:pt-14">
      <h1 className="text-[30px] leading-tight font-semibold tracking-tight md:text-[36px]">Swap</h1>
      <p className="mt-2 max-w-[60ch] text-[15px] text-tinta-lembut">
        Pick a stock token, check its feed price, then swap it with USDC at that price. The pool takes a flat 0.3% fee.
      </p>

      {token === null ? (
        <div className="mt-8">
          <SwapCard stocks={stocks} mode={mode} />
        </div>
      ) : (
        <div
          className={cn(
            "mt-8 grid gap-6",
            "[grid-template-areas:'head'_'card'_'chart'_'facts']",
            "lg:grid-cols-[minmax(0,1fr)_440px] lg:[grid-template-areas:'head_card'_'chart_card'_'facts_card']",
          )}
        >
          <StockHeader token={token} feed={feed} clock={clock} />
          <div ref={cardRef} className="scroll-mt-24 [grid-area:card] lg:sticky lg:top-24 lg:self-start">
            <SwapCard stocks={stocks} mode={mode} pick={effective} onPick={(next) => choose(next)} />
          </div>
          <section aria-label={`${token.ticker} price chart`} className="min-w-0 rounded-[24px] border border-garis bg-permukaan p-5 [grid-area:chart] md:p-6">
            <h2 className="text-[17px] font-semibold">{token.ticker} price, round by round</h2>
            {feed ? (
              <PriceChart
                key={feed.feed}
                className="mt-3"
                history={feed.history}
                decimals={feed.decimals}
                ticker={token.ticker}
                stopped={!feed.usable}
              />
            ) : (
              <p role="status" className="mt-3 text-[14px] text-tinta-lembut">
                {shared?.pool.status === "error" ? "The pool could not be read, so there is no chart." : "Reading the price feed…"}
              </p>
            )}
          </section>
          <Facts token={token} poolToken={poolToken} feed={feed} clock={clock} usdcDecimals={state?.usdcDecimals ?? 6} isDemo={mode !== "asli"} />
        </div>
      )}

      {tokens.length > 0 && (
        <MarketTable
          tokens={tokens}
          feeds={feeds}
          poolTokens={state?.tokens ?? []}
          usdcDecimals={state?.usdcDecimals ?? 6}
          selected={token?.symbol ?? null}
          buying={pick.buying}
          onChoose={(next) => choose(next, true)}
        />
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
    <section aria-label={`${token.symbol} in focus`} className="min-w-0 [grid-area:head]">
      <div className="flex items-center gap-3">
        <TokenIcon symbol={token.symbol} className="size-12 text-[14px]" />
        <div className="min-w-0">
          <h2 className="text-[20px] font-semibold">{token.name}</h2>
          <p className="text-[14px] text-tinta-lembut">
            {token.symbol} · by {token.issuer}
          </p>
        </div>
      </div>
      <div className="mt-4 flex flex-wrap items-end gap-x-4 gap-y-2">
        <p className={cn("angka text-[40px] leading-none font-semibold", stopped && "text-tinta-lembut line-through decoration-2")}>
          {price === null ? (
            "–"
          ) : (
            <>
              $<NumberTicker value={price} startValue={start} decimalPlaces={2} />
            </>
          )}
        </p>
        {change && (
          <span className="pb-1 text-[14px]" title="Change across the feed's recent rounds">
            <TickerPriceChange change={change.pct} />
          </span>
        )}
        {label && (
          <span className="pb-0.5">
            <Status tone={label.tone}>
              <StatusIndicator />
              <StatusLabel>{label.label}</StatusLabel>
            </Status>
          </span>
        )}
      </div>
      {stopped && feed && (
        <Banner tone="warn" className="mt-4" role="alert">
          <BannerIcon icon={TriangleAlert} />
          <BannerTitle>
            {fresh?.state === "unreadable"
              ? `No usable ${token.ticker} price, so ${feed.tokens.join(" and ")} can't be swapped.`
              : `The ${token.ticker} price is older than ${formatSpan(feed.maxPriceAge)}, so swaps of ${feed.tokens.join(" and ")} are paused until the feed sends a new one.`}
          </BannerTitle>
        </Banner>
      )}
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
    <section aria-label={`${token.symbol} facts`} className="min-w-0 [grid-area:facts]">
      <MagicCard className="rounded-[24px] p-5 md:p-6">
        <h2 className="text-[17px] font-semibold">About {token.symbol}</h2>
        <dl className="mt-4 grid gap-x-8 gap-y-3 text-[14px] sm:grid-cols-2">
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
      </MagicCard>
    </section>
  );
}

function Fact({ term, value }: { term: string; value: ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-3 border-b border-garis/70 pb-2">
      <dt className="text-tinta-lembut">{term}</dt>
      <dd className="angka text-right font-medium">{value}</dd>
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
    <section aria-labelledby="market-title" className="mt-14">
      <h2 id="market-title" className="text-[22px] font-semibold tracking-tight">
        Every tradable token
      </h2>
      <p className="mt-1 text-[14px] text-tinta-lembut">Each issuer&apos;s token of a stock trades at that stock&apos;s one feed price.</p>

      <div className="mt-5 hidden overflow-hidden rounded-[24px] border border-garis bg-permukaan md:block">
        <table className="w-full text-left text-[14px]">
          <caption className="sr-only">Tradable tokens with price, change and amount in the pool</caption>
          <thead className="border-b border-garis bg-kabut/60 text-[13px] text-tinta-lembut">
            <tr>
              <SortHead label="Token" k="name" sort={sort} ariaSort={ariaSort("name")} onToggle={toggle} />
              <SortHead label="Price" k="price" sort={sort} ariaSort={ariaSort("price")} onToggle={toggle} right />
              <SortHead label="Change" k="change" sort={sort} ariaSort={ariaSort("change")} onToggle={toggle} right />
              <SortHead label="In the pool" k="held" sort={sort} ariaSort={ariaSort("held")} onToggle={toggle} right />
              <th scope="col" className="px-4 py-3 text-right font-medium">
                <span className="sr-only">Swap</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => {
              const on = r.token.symbol === selected;
              return (
                <tr key={r.token.symbol} className={cn("border-b border-garis/70 last:border-0", on && "bg-riak/45")}>
                  <td className="px-4 py-3">
                    <NameCell token={r.token} on={on} />
                  </td>
                  <td className={cn("angka px-4 py-3 text-right font-medium", !r.usable && "text-tinta-lembut line-through")}>
                    {r.price === null ? "–" : usd.format(r.price)}
                  </td>
                  <td className="px-4 py-3 text-right text-[13px]">{r.change === null ? "–" : <TickerPriceChange change={r.change} className="justify-end" />}</td>
                  <td className="angka px-4 py-3 text-right text-tinta-lembut">
                    {r.heldText}
                    {r.held !== null && <span className="ml-1 text-[12px]">({usd.format(r.held)})</span>}
                  </td>
                  <td className="px-4 py-3">
                    <RowActions symbol={r.token.symbol} on={on} buying={buying} onChoose={onChoose} />
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <ul className="mt-5 space-y-3 md:hidden" aria-label="Tradable tokens">
        {rows.map((r) => {
          const on = r.token.symbol === selected;
          return (
            <li key={r.token.symbol} className={cn("rounded-[20px] border border-garis bg-permukaan p-4", on && "border-lumut/50 bg-riak/30")}>
              <div className="flex items-start justify-between gap-3">
                <NameCell token={r.token} on={on} />
                <div className="text-right">
                  <p className={cn("angka font-semibold", !r.usable && "text-tinta-lembut line-through")}>
                    {r.price === null ? "–" : usd.format(r.price)}
                  </p>
                  {r.change !== null && (
                    <span className="text-[13px]">
                      <TickerPriceChange change={r.change} />
                    </span>
                  )}
                </div>
              </div>
              <p className="angka mt-2 text-[13px] text-tinta-lembut">
                In the pool: {r.heldText} {r.token.symbol}
                {r.held !== null && ` (${usd.format(r.held)})`}
              </p>
              <RowActions symbol={r.token.symbol} on={on} buying={buying} onChoose={onChoose} className="mt-3 justify-start" />
            </li>
          );
        })}
      </ul>
    </section>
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
    <th scope="col" aria-sort={ariaSort} className={cn("px-4 py-2 font-medium", right && "text-right")}>
      <button
        type="button"
        onClick={() => onToggle(k)}
        className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-[10px] px-2 -mx-2 hover:bg-permukaan hover:text-tinta focus-visible:outline-2 focus-visible:outline-lumut"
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
      <TokenIcon symbol={token.symbol} className="size-9" />
      <div>
        <p className="font-medium">
          {token.symbol}
          {on && <span className="ml-2 rounded-full bg-lumut px-2 py-0.5 text-[11px] font-medium text-white">Selected</span>}
        </p>
        <p className="text-[13px] text-tinta-lembut">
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
  const base =
    "h-9 cursor-pointer rounded-[12px] px-3.5 text-[13px] font-medium focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-lumut";
  return (
    <div className={cn("flex justify-end gap-2", className)}>
      <button
        type="button"
        aria-label={`Buy ${symbol}`}
        aria-pressed={on && buying}
        onClick={() => onChoose({ symbol, buying: true })}
        className={cn(base, on && buying ? "bg-lumut text-white" : "border border-garis bg-permukaan hover:border-lumut/60")}
      >
        Buy
      </button>
      <button
        type="button"
        aria-label={`Sell ${symbol}`}
        aria-pressed={on && !buying}
        onClick={() => onChoose({ symbol, buying: false })}
        className={cn(base, on && !buying ? "bg-koi text-dalam" : "border border-garis bg-permukaan hover:border-koi/70")}
      >
        Sell
      </button>
    </div>
  );
}
