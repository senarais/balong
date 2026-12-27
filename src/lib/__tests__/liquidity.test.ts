import { describe, expect, it } from "vitest";
import { DEMO_STOCKS } from "@/lib/demo-data";
import {
  MINIMUM_SHARES,
  applyAdd,
  applyRemove,
  poolValue,
  previewAdd,
  previewRemove,
  shareOfPool,
  valueOfShares,
} from "@/lib/liquidity";
import { applySwap, demoPool, valueInUsdc, type PoolState } from "@/lib/pool";
import { quoteUsdcToStock } from "@/lib/quote";

const NVDA = 18_240_000_000n; // $182.40, 8 decimals
const share = (n: bigint) => n * 10n ** 18n;
const usdc = (n: bigint) => n * 10n ** 6n;
const fee = (v: bigint) => (v * 30n + 9_999n) / 10_000n;
const TOTAL = usdc(250_000n + 145_920n + 116_397n + 139_272n); // demo pool value

function emptyPool(): PoolState {
  const p = demoPool(DEMO_STOCKS);
  return { ...p, usdcReserve: 0n, totalShares: 0n, tokens: p.tokens.map((t) => ({ ...t, reserve: 0n })) };
}

describe("adding and withdrawing liquidity (same math as BalongPool)", () => {
  it("starts the demo pool at about $1 a share", () => {
    const p = demoPool(DEMO_STOCKS);
    expect(p.totalShares).toBe(TOTAL * 10n ** 12n);
    expect(poolValue(p)).toEqual({ value: TOTAL, ok: true });
    expect(valueOfShares(p, share(100n))).toBe(usdc(100n));
  });

  it("gives the first provider $1 shares minus the fee and the locked amount", () => {
    const p = emptyPool();
    const r = previewAdd(p, "USDC", usdc(10_000n));
    expect(r).toEqual({ ok: true, valueUsdc: usdc(10_000n), feeUsdc: usdc(30n), shares: usdc(9_970n) * 10n ** 12n - MINIMUM_SHARES });
    const { state } = applyAdd(p, "USDC", usdc(10_000n));
    expect(state.totalShares).toBe(usdc(9_970n) * 10n ** 12n);
    expect(state.usdcReserve).toBe(usdc(10_000n));
  });

  it("prices a stock deposit on the whole pool at the feed price", () => {
    const p = demoPool(DEMO_STOCKS);
    const value = valueInUsdc(share(10n), NVDA, 18, 8, 6);
    const r = previewAdd(p, "NVDAon", share(10n));
    expect(r).toEqual({ ok: true, valueUsdc: value, feeUsdc: fee(value), shares: ((value - fee(value)) * p.totalShares) / TOTAL });
    const { state } = applyAdd(p, "NVDAon", share(10n));
    expect(state.tokens[0].reserve).toBe(share(430n));
    expect(poolValue(state).value).toBe(TOTAL + value);
  });

  it("pays a withdrawal the same part of every reserve, USDC first", () => {
    const p = demoPool(DEMO_STOCKS);
    const quarter = p.totalShares / 4n;
    const out = previewRemove(p, quarter);
    expect(out.map((o) => o.symbol)).toEqual(["USDC", "NVDAon", "NVDAx", "TSLAon", "TSLAx", "AAPLon", "AAPLx"]);
    expect(out[0].amount).toBe(usdc(62_500n));
    expect(out[1].amount).toBe(share(105n));
    const { state } = applyRemove(p, quarter);
    expect(state.totalShares).toBe(p.totalShares - quarter);
    expect(state.usdcReserve).toBe(usdc(187_500n));
    expect(state.tokens[1].reserve).toBe(share(285n));
    expect(previewRemove(p, p.totalShares + 1n)).toEqual([]);
  });

  it("never gives back more than was put in right away", () => {
    const p = demoPool(DEMO_STOCKS);
    const added = applyAdd(p, "NVDAon", share(10n));
    const back = previewRemove(added.state, added.shares);
    const valueBack = back.reduce((sum, o) => {
      if (o.symbol === "USDC") return sum + o.amount;
      const t = added.state.tokens.find((x) => x.symbol === o.symbol)!;
      return sum + valueInUsdc(o.amount, t.price, 18, 8, 6);
    }, 0n);
    expect(valueBack < valueInUsdc(share(10n), NVDA, 18, 8, 6)).toBe(true);
  });

  it("lets swap fees raise the value of every share", () => {
    const p = demoPool(DEMO_STOCKS);
    const q = quoteUsdcToStock(usdc(5_000n), NVDA);
    const after = applySwap(p, { buying: true, symbol: "NVDAon", amountIn: usdc(5_000n), amountOut: q.amountOut, feeUsdc: q.feeUsdc });
    expect(after.totalShares).toBe(p.totalShares);
    expect(valueOfShares(after, share(1_000_000n))! > valueOfShares(p, share(1_000_000n))!).toBe(true);
  });

  it("pauses adding while a stock the pool holds has no usable price, but not withdrawing", () => {
    const p = demoPool(DEMO_STOCKS);
    p.tokens[2] = { ...p.tokens[2], priceOk: false, price: 0n }; // TSLAon, still in the pool
    expect(poolValue(p)).toMatchObject({ ok: false, missing: "TSLAon" });
    expect(previewAdd(p, "USDC", usdc(100n))).toEqual({ ok: false, reason: "TSLA price too old, adding paused" });
    expect(previewAdd(p, "TSLAon", share(1n))).toEqual({ ok: false, reason: "TSLA price too old, adding paused" });
    expect(valueOfShares(p, share(1n))).toBeNull();
    expect(previewRemove(p, share(1_000n)).length).toBe(7);
    // A stale stock with nothing in the pool doesn't stop deposits.
    p.tokens[2] = { ...p.tokens[2], reserve: 0n };
    expect(previewAdd(p, "USDC", usdc(100n)).ok).toBe(true);
  });

  it("refuses unlisted tokens, nothing and dust", () => {
    const p = demoPool(DEMO_STOCKS);
    p.tokens[1] = { ...p.tokens[1], listed: false };
    expect(previewAdd(p, "NVDAx", share(1n))).toEqual({ ok: false, reason: "NVDAx is paused in the pool" });
    expect(previewAdd(p, "USDC", 0n)).toEqual({ ok: false, reason: "Enter an amount" });
    expect(previewAdd(emptyPool(), "USDC", 1n)).toEqual({ ok: false, reason: "Amount too small" });
    expect(() => applyAdd(p, "NVDAx", share(1n))).toThrow("paused");
  });

  it("works out the share of the pool", () => {
    expect(shareOfPool(25n, 100n)).toBe(25);
    expect(shareOfPool(1n, 3n)).toBe(33.3333);
    expect(shareOfPool(0n, 100n)).toBe(0);
  });
});
