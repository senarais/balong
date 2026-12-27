// Live mode: reads the shared pool straight from the BalongPool contract (feature 2).
import { createPublicClient, getAddress, http, parseAbi, type Address } from "viem";
import type { DemoStock } from "@/lib/demo-data";
import type { PoolState } from "@/lib/pool";

export const POOL_ABI = parseAbi([
  "struct StockReserve { address token; address feed; bool listed; uint8 tokenDecimals; uint8 feedDecimals; uint256 reserve; uint256 price; bool priceOk; uint256 valueUsdc; }",
  "function poolSnapshot() view returns (uint256 usdcReserve, uint256 feesUsdc, uint256 totalValueUsdc, StockReserve[] items)",
]);
const ERC20_ABI = parseAbi(["function symbol() view returns (string)", "function decimals() view returns (uint8)"]);

export type LiveSettings = { rpcUrl: string; chainId: number; pool: string; usdc: string };

export async function readPool(settings: LiveSettings, known: DemoStock[]): Promise<PoolState> {
  const client = createPublicClient({ transport: http(settings.rpcUrl, { timeout: 15_000, retryCount: 1 }) });
  const chainId = await client.getChainId();
  if (chainId !== settings.chainId) {
    throw new Error(`The RPC is on chain ${chainId}, but the settings say chain ${settings.chainId}.`);
  }
  const pool = getAddress(settings.pool);
  const [snapshot, usdcDecimals] = await Promise.all([
    client.readContract({ address: pool, abi: POOL_ABI, functionName: "poolSnapshot" }),
    client.readContract({ address: getAddress(settings.usdc), abi: ERC20_ABI, functionName: "decimals" }),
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
  return {
    usdcReserve,
    feesUsdc,
    usdcDecimals,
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
      };
    }),
  };
}
