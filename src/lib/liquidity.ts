// Feature 6: add and withdraw liquidity. Same math as BalongPool.sol (previewAddLiquidity,
// previewRemoveLiquidity, poolValue), so the site shows exactly the shares and amounts the pool
// gives. Adding pays the 0.3% fee, which stays in the pool. Withdrawing pays the same part of every
// reserve and needs no price.
import { valueInUsdc, type PoolState } from "@/lib/pool";
import { FEE_BPS } from "@/lib/quote";

export const SHARE_DECIMALS = 18;
export const SHARE_SYMBOL = "BLP";
/** Shares locked forever on the pool's first deposit (BalongPool.MINIMUM_SHARES). */
export const MINIMUM_SHARES = 1_000n;
const BPS = 10_000n;
const pow10 = (n: number) => 10n ** BigInt(n);
const ceilDiv = (a: bigint, b: bigint) => (a + b - 1n) / b;

export type PoolValue = { value: bigint; ok: true } | { value: bigint; ok: false; missing: string };

/**
 * The pool's value in USDC units: the USDC reserve plus every stock reserve at its feed price.
 * Not ok when a stock that the pool holds has no usable price (the contract then refuses deposits).
 */
export function poolValue(state: PoolState): PoolValue {
  let value = state.usdcReserve;
  for (const t of state.tokens) {
    if (t.reserve === 0n) continue;
    if (!t.priceOk || t.price <= 0n) return { value, ok: false, missing: t.symbol };
    value += valueInUsdc(t.reserve, t.price, t.tokenDecimals, t.feedDecimals, state.usdcDecimals);
  }
  return { value, ok: true };
}

/** USD value (USDC units) of `shares`, or null when the pool can't be valued right now. */
export function valueOfShares(state: PoolState, shares: bigint): bigint | null {
  if (state.totalShares <= 0n || shares <= 0n) return 0n;
  const pv = poolValue(state);
  if (!pv.ok) return null;
  return (pv.value * shares) / state.totalShares;
}

export type AddPreview =
  | { ok: true; shares: bigint; valueUsdc: bigint; feeUsdc: bigint }
  | { ok: false; reason: string };

/** What adding `amount` of `symbol` ("USDC" or a stock token) gives right now. */
export function previewAdd(state: PoolState, symbol: string, amount: bigint): AddPreview {
  if (amount <= 0n) return { ok: false, reason: "Enter an amount" };
  let valueUsdc: bigint;
  if (symbol === "USDC") {
    valueUsdc = amount;
  } else {
    const t = state.tokens.find((x) => x.symbol === symbol);
    if (!t) return { ok: false, reason: `${symbol} is not in the pool` };
    if (!t.listed) return { ok: false, reason: `${symbol} is paused in the pool` };
    if (!t.priceOk || t.price <= 0n) return { ok: false, reason: `${t.ticker} price too old, adding paused` };
    valueUsdc = valueInUsdc(amount, t.price, t.tokenDecimals, t.feedDecimals, state.usdcDecimals);
  }
  const feeUsdc = ceilDiv(valueUsdc * FEE_BPS, BPS);
  const net = valueUsdc - feeUsdc;
  let shares: bigint;
  if (state.totalShares === 0n) {
    shares = net * pow10(SHARE_DECIMALS - state.usdcDecimals);
    if (shares <= MINIMUM_SHARES) return { ok: false, reason: "Amount too small" };
    shares -= MINIMUM_SHARES;
  } else {
    const pv = poolValue(state);
    if (!pv.ok) {
      const ticker = state.tokens.find((x) => x.symbol === pv.missing)?.ticker ?? pv.missing;
      return { ok: false, reason: `${ticker} price too old, adding paused` };
    }
    if (pv.value === 0n) return { ok: false, reason: "The pool is empty" };
    shares = (net * state.totalShares) / pv.value;
  }
  if (shares === 0n) return { ok: false, reason: "Amount too small" };
  return { ok: true, shares, valueUsdc, feeUsdc };
}

export type Payout = { symbol: string; amount: bigint; decimals: number };

/** What burning `shares` pays: the same part of USDC and of every stock reserve (USDC first). */
export function previewRemove(state: PoolState, shares: bigint): Payout[] {
  if (shares <= 0n || state.totalShares <= 0n || shares > state.totalShares) return [];
  return [
    { symbol: "USDC", amount: (state.usdcReserve * shares) / state.totalShares, decimals: state.usdcDecimals },
    ...state.tokens.map((t) => ({ symbol: t.symbol, amount: (t.reserve * shares) / state.totalShares, decimals: t.tokenDecimals })),
  ];
}

/** The pool after a deposit, as the contract books it. Throws when the contract would refuse. */
export function applyAdd(state: PoolState, symbol: string, amount: bigint): { state: PoolState; shares: bigint } {
  const p = previewAdd(state, symbol, amount);
  if (!p.ok) throw new Error(p.reason);
  const minted = state.totalShares === 0n ? p.shares + MINIMUM_SHARES : p.shares;
  return {
    shares: p.shares,
    state: {
      ...state,
      totalShares: state.totalShares + minted,
      usdcReserve: symbol === "USDC" ? state.usdcReserve + amount : state.usdcReserve,
      tokens: state.tokens.map((t) => (t.symbol === symbol ? { ...t, reserve: t.reserve + amount } : t)),
    },
  };
}

/** The pool after a withdrawal, as the contract books it. */
export function applyRemove(state: PoolState, shares: bigint): { state: PoolState; payouts: Payout[] } {
  const payouts = previewRemove(state, shares);
  if (payouts.length === 0) throw new Error("Not enough pool shares");
  const out = new Map(payouts.map((p) => [p.symbol, p.amount]));
  return {
    payouts,
    state: {
      ...state,
      totalShares: state.totalShares - shares,
      usdcReserve: state.usdcReserve - (out.get("USDC") ?? 0n),
      tokens: state.tokens.map((t) => ({ ...t, reserve: t.reserve - (out.get(t.symbol) ?? 0n) })),
    },
  };
}

/** Share of the pool, 0-100 with two decimals. */
export function shareOfPool(shares: bigint, totalShares: bigint): number {
  if (totalShares <= 0n || shares <= 0n) return 0;
  return Number((shares * 1_000_000n) / totalShares) / 10_000;
}
