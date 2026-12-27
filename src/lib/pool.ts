// The shared pool (feature 2): one USDC reserve that every stock token trades against.
// Same numbers as BalongPool.poolSnapshot(), so demo mode and live mode show the pool the same way.
import type { DemoStock } from "@/lib/demo-data";
import { demoAddress } from "@/lib/registry";
import { DEMO_MAX_PRICE_AGE, demoHistory, type FeedMeta } from "@/lib/prices";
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
  /** How old the feed's price may be before the pool stops swapping this token (seconds). */
  maxPriceAge: number;
  /** The feed's latest round as read, even when it is too old to swap on (all 0 when unreadable). */
  round: bigint;
  answer: bigint;
  /** Unix seconds. */
  updatedAt: number;
};

export type PoolState = {
  usdcReserve: bigint;
  /** Fees taken so far; they are already inside usdcReserve. */
  feesUsdc: bigint;
  usdcDecimals: number;
  /** Pool shares (BLP, 18 decimals) that exist (feature 6): totalSupply() of the pool. */
  totalShares: bigint;
  tokens: PoolToken[];
  /** Per feed (lowercase address): its description and recent rounds (feature 5). */
  feeds?: Record<string, FeedMeta>;
  /**
   * Live only: the chain's own time at the read (latest block) and the browser's time then. Ages are
   * counted on the chain's clock, like the pool does, so a computer clock that is off can't show a
   * price as fresh that the pool already refuses (or the other way round).
   */
  clock?: { chainTime: number; readAt: number };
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

/**
 * Demo pool. Each stock has a sample feed whose latest round is the stock's demo price at `now`,
 * with made-up earlier rounds for the price chart (feature 5).
 */
export function demoPool(stocks: DemoStock[], now = Math.floor(Date.now() / 1000)): PoolState {
  const feeds: Record<string, FeedMeta> = {};
  for (const s of stocks) {
    feeds[demoAddress(`feed:${s.ticker}`).toLowerCase()] = {
      description: `${s.ticker} / USD (sample)`,
      history: demoHistory(s.ticker, priceToFeed(s.price), FEED_DECIMALS, now),
    };
  }
  const state: PoolState = {
    usdcReserve: BigInt(DEMO_USDC_RESERVE) * pow10(USDC_DECIMALS),
    feesUsdc: 0n,
    usdcDecimals: USDC_DECIMALS,
    totalShares: 0n,
    feeds,
    tokens: stocks.flatMap((s) => {
      const feed = demoAddress(`feed:${s.ticker}`);
      const history = feeds[feed.toLowerCase()].history;
      const latest = history[history.length - 1];
      return s.tokens.map((t) => ({
        address: demoAddress(t.symbol),
        symbol: t.symbol,
        ticker: s.ticker,
        issuer: t.issuer,
        feed,
        reserve: BigInt(DEMO_RESERVES[t.symbol] ?? 0) * pow10(STOCK_DECIMALS),
        price: latest.price,
        priceOk: true,
        listed: true,
        tokenDecimals: STOCK_DECIMALS,
        feedDecimals: FEED_DECIMALS,
        maxPriceAge: DEMO_MAX_PRICE_AGE,
        round: latest.round,
        answer: latest.price,
        updatedAt: latest.at,
      }));
    }),
  };
  // Feature 6: the sample reserves belong to one sample provider whose shares were bought at $1
  // each, so a share is worth about $1 at the start and grows with swap fees.
  return { ...state, totalShares: summarizePool(state).totalUsdc * pow10(SHARE_DECIMALS_POOL - USDC_DECIMALS) };
}

/** Pool share decimals (BLP); also in lib/liquidity.ts. */
const SHARE_DECIMALS_POOL = 18;
