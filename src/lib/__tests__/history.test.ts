import { describe, expect, it } from "vitest";
import { DEMO_STOCKS } from "@/lib/demo-data";
import { sampleHistory, visitAdd, visitRemove, visitSwap } from "@/lib/demo-history";
import {
  dayLabel,
  filterCounts,
  groupByDay,
  itemDetail,
  itemTitle,
  matchesFilter,
  recordToItem,
  recordToRow,
  rowToRecord,
  sortHistory,
  summarizeHistory,
  timeAgo,
  type HistoryRecord,
} from "@/lib/history";
import { priceToFeed, quoteUsdcToStock } from "@/lib/quote";
import { startBlock } from "@/lib/read-history";

const USDC = "0x8A791620dd6260079BF849Dc5567aDC3F2FdC318";
const TSLAX = "0x2279b7a0a67db372996a5fab50d91eaa73d2ebe6";
const ME = "0xf39fd6e51aad88f6f4ce6ab8827279cfffb92266";
const tokens = (a: string) => (a.toLowerCase() === TSLAX ? { symbol: "TSLAx", decimals: 18 } : null);

const base: HistoryRecord = {
  chainId: 31337,
  pool: "0x610178da211fef7d417bc0e6fed39f05609ad788",
  txHash: `0x${"ab".repeat(32)}`,
  logIndex: 3,
  block: 120,
  time: 1_798_400_000,
  kind: "buy",
  account: ME,
  recipient: ME,
  token: TSLAX,
  amountIn: 1_000_000_000n,
  amountOut: 2_274_957_000_000_000_000n,
  feeUsdc: 3_000_000n,
  price: 43_853_000_000n,
  shares: 0n,
  valueUsdc: 1_000_000_000n,
  payouts: [],
};

describe("history records", () => {
  it("turns a buy into a line with what was paid and got", () => {
    const item = recordToItem(base, USDC, tokens);
    expect(item.kind).toBe("buy");
    expect(item.symbol).toBe("TSLAx");
    expect(itemTitle(item)).toBe("Bought 2.2749 TSLAx");
    expect(itemDetail(item)).toBe("Paid 1,000 USDC · fee 3 USDC · at $438.53 each");
    expect(item.origin).toBe("chain");
  });

  it("turns a sell, a deposit and a withdrawal into lines", () => {
    const sell = recordToItem({ ...base, kind: "sell", amountIn: 10n ** 18n, amountOut: 437_214_410n, feeUsdc: 1_315_590n }, USDC, tokens);
    expect(itemTitle(sell)).toBe("Sold 1 TSLAx");
    expect(sell.valueUsdc).toBe(438_530_000n);
    const add = recordToItem({ ...base, kind: "add", token: USDC.toLowerCase(), amountIn: 500_000_000n, shares: 5n * 10n ** 20n, price: 0n }, USDC, tokens);
    expect(itemTitle(add)).toBe("Added 500 USDC to the pool");
    expect(add.symbol).toBeNull();
    expect(add.got[0].symbol).toBe("BLP");
    const remove = recordToItem(
      {
        ...base,
        kind: "remove",
        token: null,
        shares: 10n ** 20n,
        amountOut: 90_000_000n,
        payouts: [
          { token: TSLAX, amount: 2n * 10n ** 16n },
          { token: USDC.toLowerCase(), amount: 90_000_000n },
        ],
      },
      USDC,
      tokens,
    );
    expect(itemTitle(remove)).toBe("Withdrew from the pool");
    expect(remove.got.map((g) => g.symbol)).toEqual(["USDC", "TSLAx"]);
    expect(itemDetail(remove)).toContain("got 90 USDC + 0.02 TSLAx");
  });

  it("names a token it doesn't know by a short address", () => {
    const item = recordToItem({ ...base, token: `0x${"cd".repeat(20)}` }, USDC, tokens);
    expect(item.symbol).toBe("0xcdcd…cdcd");
  });

  it("keeps every digit through a Supabase row and back", () => {
    const big = { ...base, amountOut: 123456789012345678901234567890n };
    const row = recordToRow(big);
    expect(row.amount_out).toBe("123456789012345678901234567890");
    expect(row.block_time).toBe(new Date(base.time * 1000).toISOString());
    expect(rowToRecord(row)).toEqual(big);
  });

  it("skips rows that don't look right", () => {
    const row = recordToRow(base);
    expect(rowToRecord({ ...row, kind: "steal" as never })).toBeNull();
    expect(rowToRecord({ ...row, amount_in: "1e9" })).toBeNull();
    expect(rowToRecord({ ...row, tx_hash: "0x12" })).toBeNull();
    expect(rowToRecord({ ...row, account: "javascript:alert(1)" })).toBeNull();
    expect(rowToRecord({ ...row, payouts: [{ token: "nope", amount: "1" }, { token: TSLAX, amount: "5" }] })?.payouts).toEqual([
      { token: TSLAX, amount: 5n },
    ]);
  });
});

describe("history lists", () => {
  const now = Date.UTC(2026, 11, 28, 10, 0, 0) / 1000;

  it("labels days", () => {
    expect(dayLabel(now - 3600, now, "UTC")).toBe("Today");
    expect(dayLabel(now - 86_400, now, "UTC")).toBe("Yesterday");
    expect(dayLabel(now - 3 * 86_400, now, "UTC")).toBe("Fri, Dec 25");
    expect(dayLabel(Date.UTC(2025, 0, 2) / 1000, now, "UTC")).toBe("Thu, Jan 2, 2025");
  });

  it("says how long ago", () => {
    expect(timeAgo(now - 10, now)).toBe("just now");
    expect(timeAgo(now - 300, now)).toBe("5 min ago");
    expect(timeAgo(now - 3 * 3600, now)).toBe("3 h ago");
    expect(timeAgo(now - 86_400, now)).toBe("1 day ago");
    expect(timeAgo(now - 4 * 86_400, now)).toBe("4 days ago");
  });

  it("groups sample trades by day, newest first, and sums them", () => {
    const items = sortHistory(sampleHistory(DEMO_STOCKS, now));
    expect(items.map((i) => i.kind)).toEqual(["buy", "sell", "buy", "buy", "add"]);
    const days = groupByDay(items, now, "UTC");
    expect(days.map((d) => [d.label, d.items.length])).toEqual([
      ["Today", 1],
      ["Yesterday", 2],
      ["Fri, Dec 25", 1],
      ["Thu, Dec 24", 1],
    ]);
    const s = summarizeHistory(items);
    expect(s.trades).toBe(4);
    expect(s.poolMoves).toBe(1);
    // 250 + 1000 + 500 bought, plus the gross USDC of 1.5 AAPLx at $248.70.
    expect(s.volumeUsdc).toBe(1_750_000_000n + 373_050_000n);
    expect(filterCounts(items)).toEqual({ all: 5, buy: 3, sell: 1, liquidity: 1 });
    expect(items.filter((i) => matchesFilter(i, "liquidity")).map((i) => i.kind)).toEqual(["add"]);
    // Sample amounts follow the pool's own math.
    const tsla = items.find((i) => i.symbol === "TSLAx")!;
    expect(tsla.got[0].amount).toBe(quoteUsdcToStock(1_000_000_000n, priceToFeed(431.1)).amountOut);
  });

  it("books demo actions of this visit", () => {
    const swap = visitSwap({ buying: false, symbol: "NVDAx", amountIn: 10n ** 18n, amountOut: 181_852_800n, feeUsdc: 547_200n }, priceToFeed(182.4), now);
    expect(swap.origin).toBe("visit");
    expect(itemTitle(swap)).toBe("Sold 1 NVDAx");
    const add = visitAdd("NVDAx", 2n * 10n ** 18n, 364n * 10n ** 18n, priceToFeed(182.4), now);
    expect(add.valueUsdc).toBe(364_800_000n);
    const remove = visitRemove(10n ** 18n, [{ symbol: "USDC", amount: 0n, decimals: 6 }, { symbol: "NVDAx", amount: 5n, decimals: 18 }], now);
    expect(remove.got.map((g) => g.symbol)).toEqual(["NVDAx"]);
  });

  it("starts reading at the deploy block, or a week back", () => {
    expect(startBlock(100_000, 12)).toBe(12);
    expect(startBlock(100_000)).toBe(50_000);
    expect(startBlock(1_000)).toBe(0);
    expect(startBlock(1_000, 5_000)).toBe(1_000);
  });
});
