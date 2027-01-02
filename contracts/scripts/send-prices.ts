// Sends the latest stock prices to the pool's mock feeds. Run from contracts/:
//
//   npx hardhat run scripts/send-prices.ts --network sepolia
//
// Settings (environment variables; none of them is stored in the repo):
//   SEPOLIA_RPC_URL, SEPOLIA_PRIVATE_KEY  used by the "sepolia" network in hardhat.config.ts. The key
//                                         must be the deployer's: only the feed owner may set a price.
//   BALONG_POOL_ADDRESS                   the pool. Empty: read from ignition/deployments/chain-<id>/.
//   FINNHUB_API_KEY                       optional. With it, prices come from Finnhub; without it, or
//                                         when Finnhub fails, from Yahoo Finance's public chart page.
//   FIXED_PRICES                           optional, "NVDA=182.4,TSLA=431.1": send these instead.
//   MAX_STEP_PERCENT                       optional, largest believable move per run (default 25).
//   DRY_RUN=1                             only print what would be sent.
//
// With no pool address it stops with exit code 0 and says why. A missing SEPOLIA_* value is reported by
// Hardhat itself; the workflow (.github/workflows/send-prices.yml) skips the run while they are empty.
import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { network } from "hardhat";
import { getAddress, isAddress } from "viem";
import { finnhubSource, firstOf, fixedSource, pushPrices, yahooSource, type PriceSource } from "./prices.js";

const here = dirname(fileURLToPath(import.meta.url));

function poolAddress(chainId: number): `0x${string}` | null {
  const fromEnv = process.env.BALONG_POOL_ADDRESS?.trim();
  if (fromEnv) {
    if (!isAddress(fromEnv)) throw new Error("BALONG_POOL_ADDRESS is not an address");
    return getAddress(fromEnv);
  }
  const file = join(here, "..", "ignition", "deployments", `chain-${chainId}`, "deployed_addresses.json");
  if (!existsSync(file)) return null;
  const deployed = JSON.parse(readFileSync(file, "utf8")) as Record<string, string>;
  const pool = deployed["BalongTestnet#BalongPool"];
  return pool && isAddress(pool) ? getAddress(pool) : null;
}

function priceSource(): { source: PriceSource; name: string } {
  const fixed = process.env.FIXED_PRICES?.trim();
  if (fixed) return { source: fixedSource(fixed), name: "fixed prices (FIXED_PRICES)" };
  const key = process.env.FINNHUB_API_KEY?.trim();
  if (key) return { source: firstOf(finnhubSource(key), yahooSource()), name: "Finnhub, then Yahoo" };
  return { source: yahooSource(), name: "Yahoo Finance" };
}

const connection = await network.getOrCreate();
const { viem } = connection;
const publicClient = await viem.getPublicClient();
const chainId = await publicClient.getChainId();
const pool = poolAddress(chainId);
if (!pool) {
  console.log(`No pool address for chain ${chainId}: set BALONG_POOL_ADDRESS. Nothing sent.`);
  process.exit(0);
}
const [walletClient] = await viem.getWalletClients();
if (!walletClient) {
  console.log("No sender key for this network (SEPOLIA_PRIVATE_KEY). Nothing sent.");
  process.exit(0);
}
const step = Number(process.env.MAX_STEP_PERCENT ?? "25");
if (!Number.isFinite(step) || step <= 0) throw new Error("MAX_STEP_PERCENT must be a positive number");
const { source, name } = priceSource();
const dryRun = process.env.DRY_RUN === "1";

console.log(`Chain ${chainId}, pool ${pool}, sender ${walletClient.account.address}, prices from ${name}${dryRun ? ", dry run" : ""}`);
const results = await pushPrices({
  publicClient,
  walletClient,
  pool,
  source,
  dryRun,
  maxStepBps: BigInt(Math.round(step * 100)),
  log: (line) => console.log(line),
});

const kept = results.filter((r) => r.status === "kept").length;
const skipped = results.filter((r) => r.status === "skipped").length;
console.log(`${results.length} feeds: ${results.length - kept - skipped} new, ${kept} same price again, ${skipped} skipped`);
// A feed that got no new price is worth a red run, so someone looks at the source.
if (kept + skipped > 0) process.exitCode = 1;
