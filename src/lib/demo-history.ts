// Feature 9, demo mode: made-up past trades for the sample wallet, so the history page has something
// to show before anything is tried. Prices are the demo prices, and the amounts follow the pool's
// own math (0.3% fee). None of these ever happened on a chain.
import type { DemoStock } from "@/lib/demo-data";
import { SHARE_TOKEN, stockValue, type HistoryItem, type TokenAmount } from "@/lib/history";
import type { PoolSwap } from "@/lib/pool";
import {
  FEED_DECIMALS,
  STOCK_DECIMALS,
  USDC_DECIMALS,
  parseAmount,
  priceToFeed,
  quoteStockToUsdc,
  quoteUsdcToStock,
} from "@/lib/quote";
import { DEMO_ADDRESS } from "@/lib/wallet";

const HOUR = 3600;
const DAY = 24 * HOUR;
const who = DEMO_ADDRESS.toLowerCase();
const usdc = (amount: bigint): TokenAmount => ({ symbol: "USDC", amount, decimals: USDC_DECIMALS });
const stock = (symbol: string, amount: bigint): TokenAmount => ({ symbol, amount, decimals: STOCK_DECIMALS });

type Plan =
  | { ago: number; kind: "buy"; symbol: string; usdc: string }
  | { ago: number; kind: "sell"; symbol: string; amount: string }
  | { ago: number; kind: "add"; usdc: string };

const PLAN: Plan[] = [
  { ago: 4 * DAY + 2 * HOUR, kind: "add", usdc: "2000" },
  { ago: 3 * DAY + 5 * HOUR, kind: "buy", symbol: "NVDAon", usdc: "500" },
  { ago: 1 * DAY + 3 * HOUR, kind: "buy", symbol: "TSLAx", usdc: "1000" },
  { ago: 1 * DAY + 1 * HOUR, kind: "sell", symbol: "AAPLx", amount: "1.5" },
  { ago: 3 * HOUR, kind: "buy", symbol: "AAPLon", usdc: "250" },
];

/** Sample past trades, relative to `anchor` (Unix seconds), newest first. */
export function sampleHistory(stocks: DemoStock[], anchor: number): HistoryItem[] {
  const priceOf = (symbol: string) => {
    const s = stocks.find((x) => x.tokens.some((t) => t.symbol === symbol));
    return priceToFeed(s?.price ?? 100, FEED_DECIMALS);
  };
  const items = PLAN.map((p, i): HistoryItem => {
    const base = {
      id: `sample-${i}`,
      txHash: null,
      block: null,
      time: anchor - p.ago,
      origin: "sample" as const,
      account: who,
      recipient: who,
    };
    if (p.kind === "add") {
      const amount = parseAmount(p.usdc, USDC_DECIMALS)!;
      return {
        ...base,
        kind: "add",
        symbol: null,
        paid: [usdc(amount)],
        // Like a demo deposit (feature 6): 0.3% fee, the rest buys shares at about $1 each.
        got: [{ ...SHARE_TOKEN, amount: (amount - (amount * 3n) / 1000n) * 10n ** BigInt(SHARE_TOKEN.decimals - USDC_DECIMALS) }],
        feeUsdc: (amount * 3n) / 1000n,
        price: null,
        valueUsdc: amount,
      };
    }
    const price = priceOf(p.symbol);
    if (p.kind === "buy") {
      const amountIn = parseAmount(p.usdc, USDC_DECIMALS)!;
      const q = quoteUsdcToStock(amountIn, price);
      return {
        ...base,
        kind: "buy",
        symbol: p.symbol,
        paid: [usdc(amountIn)],
        got: [stock(p.symbol, q.amountOut)],
        feeUsdc: q.feeUsdc,
        price,
        valueUsdc: amountIn,
      };
    }
    const amountIn = parseAmount(p.amount, STOCK_DECIMALS)!;
    const q = quoteStockToUsdc(amountIn, price);
    return {
      ...base,
      kind: "sell",
      symbol: p.symbol,
      paid: [stock(p.symbol, amountIn)],
      got: [usdc(q.amountOut)],
      feeUsdc: q.feeUsdc,
      price,
      valueUsdc: q.amountOut + q.feeUsdc,
    };
  });
  return items.reverse();
}

let visitCounter = 0;
const visitId = () => `visit-${Date.now()}-${++visitCounter}`;

/** A demo-mode swap booked this visit, as a history line. */
export function visitSwap(swap: PoolSwap, price: bigint, time: number): HistoryItem {
  return {
    id: visitId(),
    kind: swap.buying ? "buy" : "sell",
    txHash: null,
    block: null,
    time,
    origin: "visit",
    symbol: swap.symbol,
    paid: [swap.buying ? usdc(swap.amountIn) : stock(swap.symbol, swap.amountIn)],
    got: [swap.buying ? stock(swap.symbol, swap.amountOut) : usdc(swap.amountOut)],
    feeUsdc: swap.feeUsdc,
    price,
    valueUsdc: swap.buying ? swap.amountIn : swap.amountOut + swap.feeUsdc,
    account: who,
    recipient: who,
  };
}

/** A demo-mode deposit booked this visit. `price` is the stock's feed price (unused for USDC). */
export function visitAdd(symbol: string, amount: bigint, shares: bigint, price: bigint, time: number): HistoryItem {
  const paid = symbol === "USDC" ? usdc(amount) : stock(symbol, amount);
  return {
    id: visitId(),
    kind: "add",
    txHash: null,
    block: null,
    time,
    origin: "visit",
    symbol: symbol === "USDC" ? null : symbol,
    paid: [paid],
    got: [{ ...SHARE_TOKEN, amount: shares }],
    feeUsdc: 0n,
    price: null,
    valueUsdc: symbol === "USDC" ? amount : stockValue(amount, price, STOCK_DECIMALS),
    account: who,
    recipient: who,
  };
}

/** A demo-mode withdrawal booked this visit. */
export function visitRemove(shares: bigint, payouts: TokenAmount[], time: number): HistoryItem {
  return {
    id: visitId(),
    kind: "remove",
    txHash: null,
    block: null,
    time,
    origin: "visit",
    symbol: null,
    paid: [{ ...SHARE_TOKEN, amount: shares }],
    got: payouts.filter((p) => p.amount > 0n),
    feeUsdc: 0n,
    price: null,
    valueUsdc: payouts.find((p) => p.symbol === "USDC")?.amount ?? 0n,
    account: who,
    recipient: who,
  };
}
