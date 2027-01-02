// The shared pool (feature 2): one USDC reserve that every stock token trades against.
// Same numbers as BalongPool.poolSnapshot(), so demo mode and live mode show the pool the same way.
import type { DemoStock } from "@/lib/demo-data";
import { demoAddress } from "@/lib/registry";
import { FEED_DECIMALS, STOCK_DECIMALS, USDC_DECIMALS, priceToFeed } from "@/lib/quote";

export type PoolToken = {
  /** Token contract address (checksummed). Demo mode uses made-up addresses from demoAddress(). */
  address: string;
  symbol: string;
  ticker: string;
  issuer: string;
  /** The stock's price feed. Every issuer token of one stock shares it (feature 4). */
  feed: string;
  /** Token units in the pool. */
  reserve: bigint;
  /** Feed price, `feedDecimals` decimals. 0 when the price can't be used. */
  price: bigint;
  priceOk: boolean;
  listed: boolean;
  tokenDecimals: number;
  feedDecimals: number;
};

export type PoolState = {
  usdcReserve: bigint;
  /** Fees taken so far; they are already inside usdcReserve. */
  feesUsdc: bigint;
  usdcDecimals: number;
  tokens: PoolToken[];
};

export type PoolRow = PoolToken & {
  /** reserve x price in USDC units (0 without a usable price). */
  valueUsdc: bigint;
  /** Share of the whole pool's value, 0-100. */
  share: number;
};

export type PoolSummary = {
  totalUsdc: bigint;
  /** Share of the pool's value held as USDC, 0-100. */
  usdcShare: number;
  rows: PoolRow[];
};

const pow10 = (n: number) => 10n ** BigInt(n);

/** Value in USDC units of a stock amount, rounded down like the contract. */
export function valueInUsdc(amount: bigint, price: bigint, tokenDecimals: number, feedDecimals: number, usdcDecimals: number) {
  if (amount <= 0n || price <= 0n) return 0n;
  return (amount * price * pow10(usdcDecimals)) / pow10(tokenDecimals + feedDecimals);
}

function percent(part: bigint, whole: bigint): number {
  if (whole <= 0n) return 0;
  return Number((part * 10_000n) / whole) / 100; // two decimals
}

export function summarizePool(state: PoolState): PoolSummary {
  const valued = state.tokens.map((t) => ({
    ...t,
    valueUsdc: t.priceOk ? valueInUsdc(t.reserve, t.price, t.tokenDecimals, t.feedDecimals, state.usdcDecimals) : 0n,
  }));
  const totalUsdc = valued.reduce((sum, t) => sum + t.valueUsdc, state.usdcReserve);
  return {
    totalUsdc,
    usdcShare: percent(state.usdcReserve, totalUsdc),
    rows: valued.map((t) => ({ ...t, share: percent(t.valueUsdc, totalUsdc) })),
  };
}

export type PoolSwap = {
  /** true: USDC in, stock out. */
  buying: boolean;
  symbol: string;
  amountIn: bigint;
  amountOut: bigint;
  feeUsdc: bigint;
};

/** What the pool can pay out for a swap: the token's reserve, or the one shared USDC reserve. */
export function availableOut(state: PoolState, buying: boolean, symbol: string): bigint {
  if (!buying) return state.usdcReserve;
  return state.tokens.find((t) => t.symbol === symbol)?.reserve ?? 0n;
}

/** The pool after a swap, the same way the contract books it. Throws when the pool can't pay. */
export function applySwap(state: PoolState, swap: PoolSwap): PoolState {
  const token = state.tokens.find((t) => t.symbol === swap.symbol);
  if (!token) throw new Error(`${swap.symbol} is not in the pool`);
  if (swap.amountOut > availableOut(state, swap.buying, swap.symbol)) {
    throw new Error(`Not enough ${swap.buying ? swap.symbol : "USDC"} in the pool`);
  }
  const usdcDelta = swap.buying ? swap.amountIn : -swap.amountOut;
  const tokenDelta = swap.buying ? -swap.amountOut : swap.amountIn;
  return {
    ...state,
    usdcReserve: state.usdcReserve + usdcDelta,
    feesUsdc: state.feesUsdc + swap.feeUsdc,
    tokens: state.tokens.map((t) => (t.symbol === swap.symbol ? { ...t, reserve: t.reserve + tokenDelta } : t)),
  };
}

/** Sample reserves for demo mode. Same amounts as the testnet deploy (contracts/ignition). */
export const DEMO_RESERVES: Record<string, number> = {
  NVDAon: 420,
  NVDAx: 380,
  TSLAon: 150,
  TSLAx: 120,
  AAPLon: 300,
  AAPLx: 260,
};
export const DEMO_USDC_RESERVE = 250_000;

export function demoPool(stocks: DemoStock[]): PoolState {
  return {
    usdcReserve: BigInt(DEMO_USDC_RESERVE) * pow10(USDC_DECIMALS),
    feesUsdc: 0n,
    usdcDecimals: USDC_DECIMALS,
    tokens: stocks.flatMap((s) =>
      s.tokens.map((t) => ({
        address: demoAddress(t.symbol),
        symbol: t.symbol,
        ticker: s.ticker,
        issuer: t.issuer,
        feed: demoAddress(`feed:${s.ticker}`),
        reserve: BigInt(DEMO_RESERVES[t.symbol] ?? 0) * pow10(STOCK_DECIMALS),
        price: priceToFeed(s.price),
        priceOk: true,
        listed: true,
        tokenDecimals: STOCK_DECIMALS,
        feedDecimals: FEED_DECIMALS,
      })),
    ),
  };
}
