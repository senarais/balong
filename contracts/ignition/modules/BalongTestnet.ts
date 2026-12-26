import { buildModule } from "@nomicfoundation/hardhat-ignition/modules";
import type { NamedArtifactContractDeploymentFuture } from "@nomicfoundation/ignition-core";

// Testnet setup: mock USDC, the first stocks from two issuers (Ondo and xStocks),
// mock price feeds (real stock feeds don't exist on Sepolia) and the pool.
// Mock tokens and feeds are for testing only. The pool is then filled with test reserves
// (the same amounts the site's demo mode shows), so it can be swapped against right away.
const STOCKS = [
  { ticker: "NVDA", price: 182_40_000_000n, reserves: { on: 420n, x: 380n } },
  { ticker: "TSLA", price: 431_10_000_000n, reserves: { on: 150n, x: 120n } },
  { ticker: "AAPL", price: 248_70_000_000n, reserves: { on: 300n, x: 260n } },
] as const;
const USDC_RESERVE = 250_000n * 10n ** 6n;
const ISSUERS = [
  { suffix: "on", name: "Ondo" },
  { suffix: "x", name: "xStocks" },
] as const;
const MAX_PRICE_AGE = 7 * 24 * 60 * 60; // mock feeds are not updated every hour

export default buildModule("BalongTestnet", (m) => {
  const owner = m.getAccount(0);
  const usdc = m.contract("MockERC20", ["USD Coin (Balong test)", "USDC", 6], { id: "USDC" });
  const pool = m.contract("BalongPool", [usdc, owner]);

  // Shared USDC reserve: one for every stock.
  const usdcMint = m.call(usdc, "mint", [owner, USDC_RESERVE], { id: "mint_USDC" });
  const usdcApprove = m.call(usdc, "approve", [pool, USDC_RESERVE], { id: "approve_USDC", after: [usdcMint] });
  m.call(pool, "fundReserve", [usdc, USDC_RESERVE], { id: "fund_USDC", after: [usdcApprove] });

  const result: Record<string, NamedArtifactContractDeploymentFuture<string>> = { usdc, pool };
  for (const stock of STOCKS) {
    const feed = m.contract("MockAggregator", [8, `${stock.ticker} / USD (mock)`, stock.price], { id: `${stock.ticker}Feed` });
    result[`${stock.ticker}Feed`] = feed;
    for (const issuer of ISSUERS) {
      const symbol = `${stock.ticker}${issuer.suffix}`;
      const token = m.contract("MockERC20", [`${stock.ticker} (${issuer.name}, test)`, symbol, 18], { id: symbol });
      const listed = m.call(pool, "listStock", [token, feed, MAX_PRICE_AGE], { id: `list_${symbol}` });
      const amount = stock.reserves[issuer.suffix] * 10n ** 18n;
      const minted = m.call(token, "mint", [owner, amount], { id: `mint_${symbol}` });
      const approved = m.call(token, "approve", [pool, amount], { id: `approve_${symbol}`, after: [minted] });
      m.call(pool, "fundReserve", [token, amount], { id: `fund_${symbol}`, after: [approved, listed] });
      result[symbol] = token;
    }
  }
  return result;
});
