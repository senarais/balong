// Live mode: reads the shared pool straight from the BalongPool contract (feature 2).
import { createPublicClient, getAddress, http, parseAbi, type Address } from "viem";
import type { DemoStock } from "@/lib/demo-data";
import type { PoolState } from "@/lib/pool";
import type { FeedMeta, PricePoint } from "@/lib/prices";

export const POOL_ABI = parseAbi([
  "struct StockReserve { address token; address feed; bool listed; uint8 tokenDecimals; uint8 feedDecimals; uint256 reserve; uint256 price; bool priceOk; uint256 valueUsdc; uint32 maxPriceAge; uint80 feedRound; int256 feedAnswer; uint256 feedUpdatedAt; }",
  "function poolSnapshot() view returns (uint256 usdcReserve, uint256 feesUsdc, uint256 totalValueUsdc, StockReserve[] items)",
  "function totalSupply() view returns (uint256)",
]);
const ERC20_ABI = parseAbi(["function symbol() view returns (string)", "function decimals() view returns (uint8)"]);
// The read side of a Chainlink feed (AggregatorV3Interface); the test feeds have the same functions.
export const FEED_ABI = parseAbi([
  "function description() view returns (string)",
  "function getRoundData(uint80 roundId) view returns (uint80 roundId, int256 answer, uint256 startedAt, uint256 updatedAt, uint80 answeredInRound)",
]);
/** Rounds read per feed for the price chart (the latest one included). */
export const LIVE_HISTORY = 12;

export type LiveSettings = { rpcUrl: string; chainId: number; pool: string; usdc: string };

export async function readPool(settings: LiveSettings, known: DemoStock[]): Promise<PoolState> {
  const client = createPublicClient({ transport: http(settings.rpcUrl, { timeout: 15_000, retryCount: 1, batch: true }) });
  const chainId = await client.getChainId();
  if (chainId !== settings.chainId) {
    throw new Error(`The RPC is on chain ${chainId}, but the settings say chain ${settings.chainId}.`);
  }
  const pool = getAddress(settings.pool);
  const [snapshot, usdcDecimals, block, totalShares] = await Promise.all([
    client.readContract({ address: pool, abi: POOL_ABI, functionName: "poolSnapshot" }),
    client.readContract({ address: getAddress(settings.usdc), abi: ERC20_ABI, functionName: "decimals" }),
    client.getBlock({ blockTag: "latest" }),
    // Feature 6: pool shares (the pool contract is also the share token).
    client.readContract({ address: pool, abi: POOL_ABI, functionName: "totalSupply" }),
  ]);
  const [usdcReserve, feesUsdc, , items] = snapshot;
  const symbols = await Promise.all(
    items.map((i) => client.readContract({ address: i.token as Address, abi: ERC20_ABI, functionName: "symbol" })),
  );
  // Every issuer token of one stock shares that stock's feed (feature 4), so a token the known list
  // doesn't name still gets its stock's ticker from another token on the same feed.
  const knownStock = (symbol: string) => known.find((s) => s.tokens.some((t) => t.symbol === symbol));
  const feedTicker = new Map<string, string>();
  items.forEach((item, n) => {
    const ticker = knownStock(symbols[n])?.ticker;
    const feed = item.feed.toLowerCase();
    if (ticker && !feedTicker.has(feed)) feedTicker.set(feed, ticker);
  });
  // Feature 5: each feed's description and its recent rounds. A feed that can't answer still shows
  // what poolSnapshot() said; a missing round just shortens the chart.
  const feeds: Record<string, FeedMeta> = {};
  const firstOfFeed = items.filter((item, n) => items.findIndex((o) => o.feed.toLowerCase() === item.feed.toLowerCase()) === n);
  await Promise.all(
    firstOfFeed.map(async (item) => {
      const address = item.feed as Address;
      const latest: PricePoint[] =
        item.feedUpdatedAt > 0n ? [{ round: item.feedRound, price: item.feedAnswer, at: Number(item.feedUpdatedAt) }] : [];
      const older = Array.from({ length: LIVE_HISTORY - 1 }, (_, i) => item.feedRound - BigInt(i + 1)).filter((r) => r > 0n);
      const [description, ...rounds] = await Promise.allSettled([
        client.readContract({ address, abi: FEED_ABI, functionName: "description" }),
        ...older.map((round) => client.readContract({ address, abi: FEED_ABI, functionName: "getRoundData", args: [round] })),
      ]);
      const past: PricePoint[] = [];
      for (const r of rounds) {
        if (r.status !== "fulfilled") break; // stop at the first gap, like a phase change
        const [round, answer, , updatedAt] = r.value as readonly [bigint, bigint, bigint, bigint, bigint];
        if (answer > 0n && updatedAt > 0n) past.unshift({ round, price: answer, at: Number(updatedAt) });
      }
      feeds[item.feed.toLowerCase()] = {
        description: description.status === "fulfilled" ? String(description.value) : "",
        history: [...past, ...latest],
      };
    }),
  );
  return {
    usdcReserve,
    feesUsdc,
    usdcDecimals,
    totalShares,
    feeds,
    clock: { chainTime: Number(block.timestamp), readAt: Math.floor(Date.now() / 1000) },
    tokens: items.map((item, n) => {
      const symbol = symbols[n];
      const stock = knownStock(symbol);
      return {
        address: getAddress(item.token),
        symbol,
        ticker: stock?.ticker ?? feedTicker.get(item.feed.toLowerCase()) ?? symbol,
        feed: getAddress(item.feed),
        issuer: stock?.tokens.find((t) => t.symbol === symbol)?.issuer ?? "Unknown issuer",
        reserve: item.reserve,
        price: item.price,
        priceOk: item.priceOk,
        listed: item.listed,
        tokenDecimals: item.tokenDecimals,
        feedDecimals: item.feedDecimals,
        maxPriceAge: item.maxPriceAge,
        round: item.feedRound,
        answer: item.feedAnswer,
        updatedAt: Number(item.feedUpdatedAt),
      };
    }),
  };
}
