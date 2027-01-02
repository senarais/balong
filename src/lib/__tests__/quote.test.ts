import { describe, expect, it } from "vitest";
import {
  feeOf,
  formatAmount,
  minOut,
  parseAmount,
  priceToFeed,
  quoteStockToUsdc,
  quoteUsdcToStock,
} from "@/lib/quote";

const NVDA = 18_240_000_000n; // $182.40, 8 decimals

describe("quote math (same as BalongPool.sol)", () => {
  it("takes a 0.3% fee, rounded up", () => {
    expect(feeOf(1_000_000_000n)).toBe(3_000_000n);
    expect(feeOf(1n)).toBe(1n);
  });

  it("buys stock with USDC at the feed price", () => {
    const { amountOut, feeUsdc } = quoteUsdcToStock(1_000_000_000n, NVDA); // 1000 USDC
    expect(feeUsdc).toBe(3_000_000n);
    // 997 / 182.40 = 5.466008771929824561 shares
    expect(amountOut).toBe(5_466_008_771_929_824_561n);
  });

  it("sells stock for USDC with the fee in USDC", () => {
    const { amountOut, feeUsdc } = quoteStockToUsdc(10n ** 18n, NVDA); // 1 share
    expect(feeUsdc).toBe(547_200n);
    expect(amountOut).toBe(181_852_800n); // matches the contract test
  });

  it("returns zero for empty input or a bad price", () => {
    expect(quoteUsdcToStock(0n, NVDA).amountOut).toBe(0n);
    expect(quoteStockToUsdc(10n, 0n).amountOut).toBe(0n);
  });

  it("applies slippage tolerance", () => {
    expect(minOut(10_000n, 50n)).toBe(9_950n);
  });
});

describe("amount text", () => {
  it("parses plain numbers", () => {
    expect(parseAmount("12.5", 6)).toBe(12_500_000n);
    expect(parseAmount(".5", 6)).toBe(500_000n);
    expect(parseAmount("7", 18)).toBe(7n * 10n ** 18n);
  });

  it("rejects anything else", () => {
    for (const bad of ["", ".", "abc", "1,000", "-1", "1e3", "1.1234567"]) expect(parseAmount(bad, 6)).toBeNull();
  });

  it("formats with grouping and trims zeros", () => {
    expect(formatAmount(1_234_500_000n, 6)).toBe("1,234.5");
    expect(formatAmount(5_466_008_771_929_824_561n, 18, 4)).toBe("5.466");
    expect(formatAmount(0n, 6)).toBe("0");
  });

  it("turns a dollar price into feed units", () => {
    expect(priceToFeed(182.4)).toBe(NVDA);
  });
});
