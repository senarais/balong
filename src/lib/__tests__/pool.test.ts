import { describe, expect, it } from "vitest";
import { DEMO_STOCKS } from "@/lib/demo-data";
import { applySwap, availableOut, demoPool, summarizePool, valueInUsdc } from "@/lib/pool";
import { quoteStockToUsdc, quoteUsdcToStock } from "@/lib/quote";

const NVDA = 18_240_000_000n; // $182.40, 8 decimals
const TSLA = 43_110_000_000n;
const share = (n: bigint) => n * 10n ** 18n;
const usdc = (n: bigint) => n * 10n ** 6n;

describe("the shared pool (same numbers as BalongPool.poolSnapshot)", () => {
  it("values a reserve like the contract", () => {
    expect(valueInUsdc(share(100n), NVDA, 18, 8, 6)).toBe(usdc(18_240n));
    expect(valueInUsdc(share(100n), TSLA, 18, 8, 6)).toBe(usdc(43_110n));
    expect(valueInUsdc(0n, NVDA, 18, 8, 6)).toBe(0n);
  });

  it("adds the USDC side and every stock token into one total", () => {
    const pool = demoPool(DEMO_STOCKS);
    expect(pool.tokens.map((t) => t.symbol)).toEqual(["NVDAon", "NVDAx", "TSLAon", "TSLAx", "AAPLon", "AAPLx"]);
    const s = summarizePool(pool);
    // 250,000 + 800 x 182.40 + 270 x 431.10 + 560 x 248.70
    expect(s.totalUsdc).toBe(usdc(250_000n + 145_920n + 116_397n + 139_272n));
    expect(s.usdcShare).toBe(38.36);
    expect(s.rows.reduce((sum, r) => sum + r.share, s.usdcShare)).toBeCloseTo(100, 0);
  });

  it("leaves a token without a usable price out of the total", () => {
    const pool = demoPool(DEMO_STOCKS);
    pool.tokens[0] = { ...pool.tokens[0], priceOk: false, price: 0n };
    const s = summarizePool(pool);
    expect(s.rows[0].valueUsdc).toBe(0n);
    expect(s.totalUsdc).toBe(usdc(250_000n + 380n * 18_240n / 100n + 116_397n + 139_272n));
  });

  it("pays a Tesla seller from USDC that an NVIDIA buyer brought in", () => {
    let pool = { ...demoPool(DEMO_STOCKS), usdcReserve: 0n };
    const sell = quoteStockToUsdc(share(2n), TSLA);
    expect(availableOut(pool, false, "TSLAx")).toBe(0n);
    expect(() => applySwap(pool, { buying: false, symbol: "TSLAx", amountIn: share(2n), ...withOut(sell) })).toThrow(
      "Not enough USDC in the pool",
    );

    const buy = quoteUsdcToStock(usdc(1000n), NVDA);
    pool = applySwap(pool, { buying: true, symbol: "NVDAon", amountIn: usdc(1000n), ...withOut(buy) });
    expect(pool.usdcReserve).toBe(usdc(1000n));
    expect(pool.tokens[0].reserve).toBe(share(420n) - buy.amountOut);

    pool = applySwap(pool, { buying: false, symbol: "TSLAx", amountIn: share(2n), ...withOut(sell) });
    expect(pool.usdcReserve).toBe(usdc(1000n) - sell.amountOut);
    expect(pool.tokens[3].reserve).toBe(share(122n));
    expect(pool.feesUsdc).toBe(buy.feeUsdc + sell.feeUsdc);
  });

  it("refuses to pay out more of a stock than the pool holds", () => {
    const pool = demoPool(DEMO_STOCKS);
    expect(availableOut(pool, true, "TSLAx")).toBe(share(120n));
    expect(() =>
      applySwap(pool, { buying: true, symbol: "TSLAx", amountIn: usdc(60_000n), amountOut: share(121n), feeUsdc: 0n }),
    ).toThrow("Not enough TSLAx in the pool");
  });
});

function withOut(q: { amountOut: bigint; feeUsdc: bigint }) {
  return { amountOut: q.amountOut, feeUsdc: q.feeUsdc };
}
