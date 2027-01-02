"use client";

// Form follows 21st.dev "Swap Ticket" by ssychui (MIT) https://21st.dev/@ssychui/components/swap-ticket
// (its source needs a 21st.dev account, so the card is rebuilt here following its shape:
// two amount boxes, a flip button between them, a torn ticket edge, then the details).
// The beam while a swap runs is Magic UI "Border Beam" (MIT).
// The issuer picker follows the form of Kibo UI "Choicebox" (MIT) https://www.kibo-ui.com/components/choicebox
// (card-style radio options; rebuilt with native radios because Kibo's needs Radix and shadcn).
import { ArrowDownUp, Check, ExternalLink } from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";
import { usePool } from "@/components/pool-provider";
import { useRegistry } from "@/components/registry-provider";
import { BorderBeam } from "@/components/ui/border-beam";
import { TokenIcon } from "@/components/token-icon";
import { useWallet } from "@/components/wallet-provider";
import type { DemoStock } from "@/lib/demo-data";
import type { ModeName } from "@/lib/mode";
import { availableOut } from "@/lib/pool";
import { chainNow, feedsFromPool, formatAge, freshness, toDollars } from "@/lib/prices";
import {
  FEED_DECIMALS,
  STOCK_DECIMALS,
  USDC_DECIMALS,
  formatAmount,
  minOut,
  parseAmount,
  priceToFeed,
  quoteStockToUsdc,
  quoteUsdcToStock,
} from "@/lib/quote";
import { useNow } from "@/lib/use-now";
import type { SwapPick } from "@/lib/swap-url";
import { cn } from "@/lib/utils";
import { SLIPPAGE_BPS } from "@/lib/wallet";

const usd = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });
const START_USDC = 10_000n * 10n ** BigInt(USDC_DECIMALS); // same as the page's sample wallet

type Token = { symbol: string; issuer: string; ticker: string; name: string; price: bigint };
type Receipt = { paid: string; got: string; fee: string; explorer: string | null; simulated: boolean };

// Feature 8: the swap page drives the card from outside (`pick` and `onPick`), so a row of its
// market list or a link can choose the stock and side. Without them the card keeps its own choice.
type SwapCardProps = {
  stocks: DemoStock[];
  mode: ModeName;
  pick?: SwapPick;
  onPick?: (next: SwapPick) => void;
};

export function SwapCard({ stocks, mode, pick, onPick }: SwapCardProps) {
  const registry = useRegistry();
  const allowed = registry?.tradable ?? null;
  const tokens: Token[] = useMemo(
    () =>
      stocks
        .flatMap((s) =>
          s.tokens.map((t) => ({
            symbol: t.symbol,
            issuer: t.issuer,
            ticker: s.ticker,
            name: s.name,
            price: priceToFeed(s.price),
          })),
        )
        // Only tokens the official list confirms at the pool's address are offered (feature 3).
        .filter((t) => !allowed || allowed.has(t.symbol)),
    [stocks, allowed],
  );
  if (tokens.length === 0) return <NoTokens waiting={registry?.status === "loading"} />;
  return <SwapCardBody tokens={tokens} mode={mode} pick={pick} onPick={onPick} />;
}

function NoTokens({ waiting }: { waiting: boolean }) {
  return (
    <div className="w-full max-w-[440px] rounded-[24px] border border-line bg-surface p-6 text-[15px]">
      <h2 className="text-[17px] font-semibold">Swap</h2>
      <p className="mt-2 text-ink-soft" role="status">
        {waiting
          ? "Checking the official stock list…"
          : "No confirmed stock token is tradable right now. The official list and the pool have to agree on a token before it can be swapped."}
      </p>
    </div>
  );
}

function SwapCardBody({
  tokens,
  mode,
  pick,
  onPick,
}: {
  tokens: Token[];
  mode: ModeName;
  pick?: SwapPick;
  onPick?: (next: SwapPick) => void;
}) {
  const [ownPick, setOwnPick] = useState<SwapPick>({ symbol: tokens[0]?.symbol ?? "", buying: true });
  const current = pick ?? ownPick;
  const { buying, symbol } = current;
  const [amountText, setAmountText] = useState("");
  // Without a pool on the page (tests), the card keeps its own sample balances.
  const [ownBalances, setOwnBalances] = useState<Record<string, bigint>>({ USDC: START_USDC });
  const [busy, setBusy] = useState(false);
  const [receipt, setReceipt] = useState<Receipt | null>(null);
  const [error, setError] = useState<string | null>(null);
  // When the choice changes (here or from the page), the old receipt and error go. The typed amount
  // goes too when the side flips, or when the token being sold changes.
  const [seen, setSeen] = useState(current);
  if (seen.symbol !== symbol || seen.buying !== buying) {
    setSeen(current);
    if (seen.buying !== buying || !buying) setAmountText("");
    setReceipt(null);
    setError(null);
  }
  function setPick(next: SwapPick) {
    if (!pick) setOwnPick(next);
    onPick?.(next);
  }
  const shared = usePool();
  const wallet = useWallet();
  const poolState = shared?.pool.status === "ready" ? shared.pool.state : null;
  const isDemo = mode === "demo";
  // Feature 7: the connected wallet's balances. Demo mode's sample wallet is the page's shared
  // wallet (feature 6); without a wallet on the page (tests) the card keeps its own.
  const balances = wallet ? (wallet.balances ?? {}) : (shared?.wallet ?? ownBalances);
  const now = useNow();

  const token = tokens.find((t) => t.symbol === symbol) ?? tokens[0];
  // Feature 4: one stock, many issuers. The stock is picked first, then one of its issuers' tokens.
  const tickers = useMemo(() => [...new Map(tokens.map((t) => [t.ticker, t.name])).entries()], [tokens]);
  const issuers = tokens.filter((t) => t.ticker === token.ticker);
  function pickStock(ticker: string) {
    const first = tokens.find((t) => t.ticker === ticker);
    if (first) pickIssuer(first.symbol);
  }
  function pickIssuer(next: string) {
    setPick({ symbol: next, buying });
  }
  const inSymbol = buying ? "USDC" : token.symbol;
  const outSymbol = buying ? token.symbol : "USDC";
  // Feature 5: the price is the feed's latest price as the pool reads it. Without a pool (tests,
  // nothing to read yet) it falls back to the stock's sample price.
  const poolToken = poolState?.tokens.find((t) => t.symbol === token.symbol) ?? null;
  // Decimals come from the pool itself where it is known, never assumed (USDC has 6, stocks 18).
  const usdcDecimals = poolState?.usdcDecimals ?? USDC_DECIMALS;
  const stockDecimals = poolToken?.tokenDecimals ?? STOCK_DECIMALS;
  const decimals = { usdcDecimals, stockDecimals, feedDecimals: poolToken?.feedDecimals ?? FEED_DECIMALS };
  const inDecimals = buying ? usdcDecimals : stockDecimals;
  const outDecimals = buying ? stockDecimals : usdcDecimals;
  const price = poolToken ? (poolToken.listed && poolToken.priceOk ? poolToken.price : 0n) : token.price;
  const feed = poolToken && poolState ? feedsFromPool(poolState, []).find((f) => f.tokens.includes(token.symbol)) : null;
  const fresh = poolToken && now !== null ? freshness(poolToken.updatedAt, poolToken.answer, poolToken.maxPriceAge, poolState ? chainNow(poolState, now) : now) : null;
  const priceStopped = poolToken !== null && price === 0n;

  const amountIn = parseAmount(amountText, inDecimals);
  const quote =
    amountIn && price > 0n
      ? buying
        ? quoteUsdcToStock(amountIn, price, decimals)
        : quoteStockToUsdc(amountIn, price, decimals)
      : null;
  const balanceIn = balances[inSymbol] ?? 0n;
  const connected = !wallet || (wallet.status === "connected" && wallet.balances !== null);
  // Balances are only known while a wallet is connected on the right network.
  const showBalance = (units: bigint, d: number, sym: string) => (connected ? `${formatAmount(units, d, 4)} ${sym}` : "-");

  // `action` replaces the swap with a wallet step (connect or switch network) when one is needed.
  let problem: string | null = null;
  let action: { label: string; run: () => void } | null = null;
  // A stopped price comes first, also in live mode: it is the pool's own reason to refuse.
  if (priceStopped)
    problem = poolToken?.listed === false ? `${token.symbol} is paused in the pool` : `${token.ticker} price too old, swaps paused`;
  else if (!isDemo && !wallet) problem = "Connect a wallet";
  else if (wallet && wallet.status !== "connected") action = { label: "Connect wallet", run: wallet.openPicker };
  else if (wallet?.wrongChain) action = { label: `Switch to ${wallet.chainName}`, run: () => void wallet.switchChain() };
  else if (!connected) problem = "Reading your wallet…";
  else if (amountText !== "" && amountIn === null) problem = "Enter a valid amount";
  else if (!amountIn) problem = "Enter an amount";
  else if (amountIn > balanceIn) problem = `Not enough ${inSymbol}`;
  else if (!quote || quote.amountOut === 0n) problem = "Amount too small";
  else if (poolState && quote.amountOut > availableOut(poolState, buying, token.symbol))
    problem = `Not enough ${outSymbol} in the pool`;

  function flip() {
    setPick({ symbol: token.symbol, buying: !buying });
  }

  async function swapLive(amount: bigint, expected: bigint, fee: bigint) {
    if (!wallet || !poolToken) return;
    setBusy(true);
    setReceipt(null);
    setError(null);
    try {
      const done = await wallet.swap({ buying, token: poolToken.address, amountIn: amount, minOut: minOut(expected, SLIPPAGE_BPS) });
      setReceipt({
        paid: `${formatAmount(amount, inDecimals, 4)} ${inSymbol}`,
        got: `${formatAmount(done.amountOut, outDecimals, 6)} ${outSymbol}`,
        fee: `${formatAmount(fee, usdcDecimals, 4)} USDC`,
        explorer: done.explorer,
        simulated: false,
      });
      setAmountText("");
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  }

  function swap() {
    if (problem || !amountIn || !quote) return;
    if (!isDemo) return void swapLive(amountIn, quote.amountOut, quote.feeUsdc);
    setBusy(true);
    setReceipt(null);
    setError(null);
    // Demo mode: no chain call, the same math as the contract runs locally, and the swap is booked
    // into the one shared pool that the pool view shows.
    window.setTimeout(() => {
      // With a pool on the page, recordSwap also books the swap into the shared sample wallet.
      shared?.recordSwap({ buying, symbol: token.symbol, amountIn, amountOut: quote.amountOut, feeUsdc: quote.feeUsdc });
      if (!shared?.wallet) {
        setOwnBalances((prev) => ({
          ...prev,
          [inSymbol]: (prev[inSymbol] ?? 0n) - amountIn,
          [outSymbol]: (prev[outSymbol] ?? 0n) + quote.amountOut,
        }));
      }
      setReceipt({
        paid: `${formatAmount(amountIn, inDecimals, 4)} ${inSymbol}`,
        got: `${formatAmount(quote.amountOut, outDecimals, 6)} ${outSymbol}`,
        fee: `${formatAmount(quote.feeUsdc, USDC_DECIMALS, 4)} USDC`,
        explorer: null,
        simulated: true,
      });
      setAmountText("");
      setBusy(false);
    }, 1200);
  }

  const priceText = price > 0n ? `1 ${token.symbol} = ${usd.format(toDollars(price, poolToken?.feedDecimals ?? 8))}` : "No usable price";
  const updatedText =
    fresh === null
      ? null
      : fresh.age === null
        ? "Never"
        : `${formatAge(fresh.age)}${fresh.state === "stale" ? ", too old" : ""}`;

  return (
    <div className="relative w-full max-w-[440px] overflow-hidden rounded-[24px] border border-line bg-surface p-3 shadow-[0_12px_40px_-12px_rgb(14_43_39/0.18)]">
      {busy && <BorderBeam size={90} duration={2.4} borderWidth={2} />}
      <div className="flex items-center justify-between px-2 pt-1 pb-3">
        <h2 className="text-[17px] font-semibold">Swap</h2>
        <span className="text-[13px] text-ink-soft">Slippage 0.5%</span>
      </div>

      <AmountBox
        label="You pay"
        balance={showBalance(balanceIn, inDecimals, inSymbol)}
        onMax={connected ? () => setAmountText(formatAmount(balanceIn, inDecimals, inDecimals).replaceAll(",", "")) : undefined}
      >
        <input
          aria-label={`Amount of ${inSymbol} to pay`}
          inputMode="decimal"
          placeholder="0"
          value={amountText}
          onChange={(e) => {
            setAmountText(e.target.value.replace(",", "."));
            setReceipt(null);
            setError(null);
          }}
          className="figure w-full min-w-0 bg-transparent text-[32px] leading-none font-medium outline-none focus-visible:outline-none placeholder:text-ink-soft/50"
        />
        {buying ? <UsdcChip /> : <StockSelect stocks={tickers} symbol={token.symbol} value={token.ticker} onChange={pickStock} />}
      </AmountBox>

      <div className="relative z-10 -my-3 flex justify-center">
        <button
          type="button"
          onClick={flip}
          aria-label="Switch pay and receive"
          className="grid size-10 cursor-pointer place-items-center rounded-[14px] border-4 border-surface bg-foam text-moss-dark transition hover:bg-moss hover:text-white"
        >
          <ArrowDownUp className="size-4" />
        </button>
      </div>

      <AmountBox label="You receive" balance={showBalance(balances[outSymbol] ?? 0n, outDecimals, outSymbol)}>
        <output aria-live="polite" className="figure w-full min-w-0 truncate text-[32px] leading-none font-medium">
          {quote ? formatAmount(quote.amountOut, outDecimals, buying ? 6 : 2) : <span className="text-ink-soft/50">0</span>}
        </output>
        {buying ? <StockSelect stocks={tickers} symbol={token.symbol} value={token.ticker} onChange={pickStock} /> : <UsdcChip />}
      </AmountBox>

      <IssuerPicker
        ticker={token.ticker}
        issuers={issuers}
        value={token.symbol}
        onChange={pickIssuer}
        buying={buying}
        depth={(t) => (poolState ? (poolState.tokens.find((p) => p.symbol === t)?.reserve ?? 0n) : null)}
        decimals={stockDecimals}
        needed={buying && quote ? quote.amountOut : null}
      />

      {/* torn ticket edge */}
      <div aria-hidden="true" className="relative my-4 h-4">
        <span className="absolute top-0 -left-5 size-4 rounded-full border border-line bg-mist" />
        <span className="absolute top-1/2 right-2 left-2 border-t-2 border-dashed border-line" />
        <span className="absolute top-0 -right-5 size-4 rounded-full border border-line bg-mist" />
      </div>

      <dl className="space-y-2 px-2 text-[13px]">
        <Row term="Price" value={priceText} />
        {poolToken && (
          <Row
            term="Price source"
            value={`${feed?.description ?? `${token.ticker} / USD`}${updatedText ? ` · ${updatedText}` : ""}`}
            tone={fresh?.state === "stale" || fresh?.state === "unreadable" ? "bad" : fresh?.state === "aging" ? "warn" : undefined}
          />
        )}
        <Row term="Issuer" value={token.issuer} />
        <Row term="Pool fee (0.3%)" value={quote ? `${formatAmount(quote.feeUsdc, usdcDecimals, 4)} USDC` : "0 USDC"} />
        <Row
          term="Minimum received"
          value={quote ? `${formatAmount(minOut(quote.amountOut, SLIPPAGE_BPS), outDecimals, buying ? 6 : 2)} ${outSymbol}` : "-"}
        />
      </dl>

      <button
        type="button"
        onClick={action ? action.run : swap}
        disabled={!action && (Boolean(problem) || busy)}
        className="mt-4 h-[52px] w-full cursor-pointer rounded-[14px] bg-moss text-[17px] font-semibold text-white transition hover:bg-moss-dark disabled:cursor-not-allowed disabled:bg-foam disabled:text-ink-soft"
      >
        {busy ? "Swapping…" : (action?.label ?? problem ?? (isDemo ? "Swap (demo)" : "Swap"))}
      </button>

      {busy && wallet?.step && (
        <p role="status" className="mt-3 px-2 text-[13px] text-ink-soft">
          {wallet.step}
        </p>
      )}
      {error && (
        <p role="alert" className="mt-3 rounded-[12px] bg-loss/10 px-3 py-2 text-[13px] text-loss">
          {error}
        </p>
      )}
      {receipt && (
        <div role="status" className="mt-3 flex gap-3 rounded-[16px] bg-foam/60 p-3 text-[13px]">
          <Check className="mt-0.5 size-4 shrink-0 text-moss" aria-hidden="true" />
          <p>
            <span className="font-semibold">{receipt.simulated ? "Simulated swap done." : "Swap done."}</span> Paid{" "}
            {receipt.paid}, received {receipt.got}. Fee {receipt.fee} stays in the pool.
            {receipt.explorer && (
              <a href={receipt.explorer} target="_blank" rel="noreferrer" className="ml-1 inline-flex items-center gap-1 font-medium text-moss hover:underline">
                View on Etherscan
                <ExternalLink aria-hidden="true" className="size-3" />
              </a>
            )}{" "}
            {/* Feature 9: every swap lands in the history page too. */}
            <Link href="/history" className="font-medium text-moss hover:underline">
              See your history
            </Link>
          </p>
        </div>
      )}
      {!isDemo && wallet?.status === "connected" && !wallet.wrongChain && (
        <p className="mt-3 px-2 text-[13px] text-ink-soft">
          Your wallet asks you to approve the token once, then to confirm the swap. Test tokens only.
        </p>
      )}
    </div>
  );
}

function AmountBox({
  label,
  balance,
  onMax,
  children,
}: {
  label: string;
  balance: string;
  onMax?: () => void;
  children: React.ReactNode;
}) {
  return (
    <div className="rounded-[16px] bg-mist p-4 ring-moss/50 focus-within:ring-2">
      <div className="flex items-center justify-between text-[13px] text-ink-soft">
        <span>{label}</span>
        <span className="figure">
          Balance {balance}
          {onMax && (
            <button type="button" onClick={onMax} className="ml-2 cursor-pointer font-medium text-moss hover:underline">
              Max
            </button>
          )}
        </span>
      </div>
      <div className="mt-3 flex items-center gap-3">{children}</div>
    </div>
  );
}

function UsdcChip() {
  return (
    <span className="inline-flex h-10 shrink-0 items-center gap-2 rounded-full border border-line bg-surface pr-3 pl-1.5 font-medium">
      <TokenIcon symbol="USDC" className="size-7 text-[8px]" />
      USDC
    </span>
  );
}

function StockSelect({
  stocks,
  symbol,
  value,
  onChange,
}: {
  stocks: [string, string][];
  symbol: string;
  value: string;
  onChange: (ticker: string) => void;
}) {
  return (
    <span className="relative inline-flex h-10 shrink-0 items-center rounded-full border border-line bg-surface pr-2 pl-1.5">
      <TokenIcon symbol={symbol} className="size-7" />
      <select
        aria-label="Stock"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className={cn("cursor-pointer appearance-none bg-transparent py-1 pr-5 pl-2 font-medium outline-none")}
      >
        {stocks.map(([ticker, name]) => (
          <option key={ticker} value={ticker} title={name}>
            {ticker}
          </option>
        ))}
      </select>
      <span aria-hidden="true" className="pointer-events-none absolute right-3 text-[11px] text-ink-soft">
        ▾
      </span>
    </span>
  );
}

function IssuerPicker({
  ticker,
  issuers,
  value,
  onChange,
  buying,
  depth,
  decimals,
  needed,
}: {
  ticker: string;
  issuers: Token[];
  value: string;
  onChange: (symbol: string) => void;
  buying: boolean;
  /** Token units the pool holds, or null when the pool isn't known. */
  depth: (symbol: string) => bigint | null;
  decimals: number;
  /** Buying: how many tokens the quote needs from the pool. */
  needed: bigint | null;
}) {
  return (
    <fieldset className="mt-3 px-1">
      <legend className="px-1 text-[13px] text-ink-soft">
        {issuers.length > 1 ? `${ticker} from ${issuers.length} issuers` : `${ticker} issuer`}
      </legend>
      <div role="radiogroup" aria-label={`Issuer of ${ticker}`} className="mt-2 grid grid-cols-2 gap-2">
        {issuers.map((t) => {
          const d = depth(t.symbol);
          const short = buying && needed !== null && d !== null && needed > d;
          const checked = t.symbol === value;
          return (
            <label
              key={t.symbol}
              className={cn(
                "flex cursor-pointer items-start gap-3 rounded-[14px] border p-3 transition",
                checked ? "border-moss bg-foam/50" : "border-line bg-surface hover:border-moss/60",
                "has-focus-visible:ring-2 has-focus-visible:ring-moss/50",
              )}
            >
              <span className="hidden shrink-0 sm:block">
                <TokenIcon symbol={t.symbol} className="mt-0.5 size-7 text-[9px]" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block font-medium">{t.symbol}</span>
                <span className="block text-[13px] text-ink-soft">{t.issuer}</span>
                <span className={cn("figure mt-1 block text-[12px]", short ? "text-loss" : "text-ink-soft")}>
                  {d === null ? "Pool depth unknown" : short ? `Pool has only ${formatAmount(d, decimals, 2)}` : `In pool ${formatAmount(d, decimals, 2)}`}
                </span>
              </span>
              <input
                type="radio"
                name={`issuer-${ticker}`}
                value={t.symbol}
                checked={checked}
                onChange={() => onChange(t.symbol)}
                aria-label={`${t.symbol} by ${t.issuer}`}
                className="mt-1 size-4 shrink-0 cursor-pointer accent-moss"
              />
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}

function Row({ term, value, tone }: { term: string; value: string; tone?: "warn" | "bad" }) {
  return (
    <div className="flex justify-between gap-4">
      <dt className="shrink-0 text-ink-soft">{term}</dt>
      <dd className={cn("figure text-right font-medium", tone === "warn" && "text-koi-dark", tone === "bad" && "text-loss")}>
        {value}
      </dd>
    </div>
  );
}
