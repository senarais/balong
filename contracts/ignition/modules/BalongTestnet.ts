import { buildModule } from "@nomicfoundation/hardhat-ignition/modules";
import type { NamedArtifactContractDeploymentFuture } from "@nomicfoundation/ignition-core";

// Testnet setup: mock USDC, the first stocks from two issuers (Ondo and xStocks),
// mock price feeds (real stock feeds don't exist on Sepolia) and the pool.
// Mock tokens and feeds are for testing only.
const STOCKS = [
  { ticker: "NVDA", price: 182_40_000_000n },
  { ticker: "TSLA", price: 431_10_000_000n },
  { ticker: "AAPL", price: 248_70_000_000n },
] as const;
const ISSUERS = [
  { suffix: "on", name: "Ondo" },
  { suffix: "x", name: "xStocks" },
] as const;
const MAX_PRICE_AGE = 7 * 24 * 60 * 60; // mock feeds are not updated every hour

export default buildModule("BalongTestnet", (m) => {
  const owner = m.getAccount(0);
  const usdc = m.contract("MockERC20", ["USD Coin (Balong test)", "USDC", 6], { id: "USDC" });
  const pool = m.contract("BalongPool", [usdc, owner]);

  const result: Record<string, NamedArtifactContractDeploymentFuture<string>> = { usdc, pool };
  for (const stock of STOCKS) {
    const feed = m.contract("MockAggregator", [8, `${stock.ticker} / USD (mock)`, stock.price], { id: `${stock.ticker}Feed` });
    result[`${stock.ticker}Feed`] = feed;
    for (const issuer of ISSUERS) {
      const symbol = `${stock.ticker}${issuer.suffix}`;
      const token = m.contract("MockERC20", [`${stock.ticker} (${issuer.name}, test)`, symbol, 18], { id: symbol });
      m.call(pool, "listStock", [token, feed, MAX_PRICE_AGE], { id: `list_${symbol}` });
      result[symbol] = token;
    }
  }
  return result;
});
