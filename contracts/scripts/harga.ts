// Price sender for the mock stock feeds on testnets (Sepolia). Real Chainlink stock feeds don't
// exist there, so the mock feeds only change when their owner calls `setAnswer`. The pool refuses
// a price older than `maxPriceAge` (7 days on the testnet deploy), so without this script swaps
// and deposits stop a week after the deploy.
//
// What one run does, for every feed the pool uses (read from the pool itself, no address list):
// 1. read the feed's description ("NVDA / USD (mock)") to get the ticker, and its current answer;
// 2. ask the price source for the ticker's latest price;
// 3. send it with `setAnswer`. When the source fails, or the new price jumps more than the allowed
//    step from the current one (a sign of bad data), it sends the current answer again instead, so
//    the feed stays fresh and swaps keep working at the last known price. Those feeds are reported.
//
// Every key stays outside the repo: the RPC URL, the feed owner's key and an optional Finnhub key
// come from environment variables (GitHub Secrets in the workflow).
import type { Address, PublicClient, WalletClient } from "viem";
import { getAddress, parseAbi } from "viem";

export const poolAbi = parseAbi([
  "function listedStocks() view returns (address[])",
  "function stocks(address) view returns (address feed, uint8 tokenDecimals, uint8 feedDecimals, uint32 maxPriceAge, bool listed)",
]);
export const feedAbi = parseAbi([
  "function description() view returns (string)",
  "function decimals() view returns (uint8)",
  "function owner() view returns (address)",
  "function latestRoundData() view returns (uint80, int256, uint256, uint256, uint80)",
  "function setAnswer(int256 answer)",
]);

/** Gets the latest price of one ticker in US dollars, or throws. */
export type PriceSource = (ticker: string) => Promise<number>;
type Fetch = typeof fetch;

/** "NVDA / USD (mock)" -> "NVDA". Returns null for a description it can't read. */
export function tickerFromDescription(description: string): string | null {
  const m = /^\s*([A-Z][A-Z0-9.]{0,9})\s*\/\s*USD\b/.exec(description);
  return m ? m[1] : null;
}

/** 431.1 with 8 decimals -> 43110000000n. Throws on a price that isn't a positive number. */
export function toAnswer(price: number, decimals: number): bigint {
  if (!Number.isFinite(price) || price <= 0) throw new Error(`not a usable price: ${price}`);
  // Two steps keep the float error out of the integer part (431.1 * 1e8 is 43110000000.00001).
  const cents = Math.round(price * 10_000);
  return (BigInt(cents) * 10n ** BigInt(decimals)) / 10_000n;
}

/** Change from `from` to `to` in basis points (1% = 100). */
export function changeBps(from: bigint, to: bigint): bigint {
  if (from <= 0n) return 0n;
  const diff = to > from ? to - from : from - to;
  return (diff * 10_000n) / from;
}

/** Yahoo Finance's public chart endpoint (no key). Unofficial, so Finnhub is preferred when a key exists. */
export function yahooSource(fetchImpl: Fetch = fetch): PriceSource {
  return async (ticker) => {
    const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(ticker)}?range=1d&interval=1d`;
    const res = await fetchImpl(url, { headers: { "user-agent": "Mozilla/5.0 (balong price sender)" } });
    if (!res.ok) throw new Error(`Yahoo answered ${res.status}`);
    const body = (await res.json()) as { chart?: { result?: { meta?: { regularMarketPrice?: number } }[] } };
    const price = body.chart?.result?.[0]?.meta?.regularMarketPrice;
    if (typeof price !== "number") throw new Error("Yahoo gave no price");
    return price;
  };
}

/** Finnhub's quote endpoint. The key goes in a header, so it never shows in a URL or a log. */
export function finnhubSource(apiKey: string, fetchImpl: Fetch = fetch): PriceSource {
  return async (ticker) => {
    const url = `https://finnhub.io/api/v1/quote?symbol=${encodeURIComponent(ticker)}`;
    const res = await fetchImpl(url, { headers: { "X-Finnhub-Token": apiKey } });
    if (!res.ok) throw new Error(`Finnhub answered ${res.status}`);
    const body = (await res.json()) as { c?: number };
    if (typeof body.c !== "number" || body.c <= 0) throw new Error("Finnhub gave no price");
    return body.c;
  };
}

/** Fixed prices, "NVDA=182.4,TSLA=431.1": for a manual push from the workflow, and for tests. */
export function fixedSource(spec: string): PriceSource {
  const prices = new Map<string, number>();
  for (const part of spec.split(",").map((p) => p.trim()).filter(Boolean)) {
    const [ticker, value] = part.split("=").map((s) => s.trim());
    const price = Number(value);
    if (!ticker || !Number.isFinite(price) || price <= 0) throw new Error(`can't read "${part}", expected TICKER=price`);
    prices.set(ticker.toUpperCase(), price);
  }
  return async (ticker) => {
    const price = prices.get(ticker);
    if (price === undefined) throw new Error(`no fixed price for ${ticker}`);
    return price;
  };
}

/** Tries each source in turn and returns the first price. */
export function firstOf(...sources: PriceSource[]): PriceSource {
  return async (ticker) => {
    const errors: string[] = [];
    for (const source of sources) {
      try {
        return await source(ticker);
      } catch (e) {
        errors.push(e instanceof Error ? e.message : String(e));
      }
    }
    throw new Error(errors.join("; "));
  };
}

export type FeedResult = {
  feed: Address;
  ticker: string | null;
  before: bigint;
  sent: bigint | null;
  /** "new": a new price was sent. "kept": the current price was sent again. "skipped": nothing sent. */
  status: "new" | "kept" | "skipped";
  note?: string;
  hash?: `0x${string}`;
};

export type PushOptions = {
  publicClient: PublicClient;
  walletClient: WalletClient;
  pool: Address;
  source: PriceSource;
  /** Largest allowed move from the current price, in basis points (default 2,500 = 25%). */
  maxStepBps?: bigint;
  /** Only print what would be sent. */
  dryRun?: boolean;
  log?: (line: string) => void;
};

/** Distinct feeds the pool's listed stocks use, in listing order. */
export async function poolFeeds(publicClient: PublicClient, pool: Address): Promise<Address[]> {
  const tokens = await publicClient.readContract({ address: pool, abi: poolAbi, functionName: "listedStocks" });
  const feeds: Address[] = [];
  for (const token of tokens) {
    const [feed, , , , listed] = await publicClient.readContract({
      address: pool,
      abi: poolAbi,
      functionName: "stocks",
      args: [token],
    });
    const f = getAddress(feed);
    if (listed && !feeds.includes(f)) feeds.push(f);
  }
  return feeds;
}

export async function pushPrices(opts: PushOptions): Promise<FeedResult[]> {
  const { publicClient, walletClient, pool, source, dryRun = false, log = () => {} } = opts;
  const maxStepBps = opts.maxStepBps ?? 2_500n;
  const account = walletClient.account;
  if (!account) throw new Error("the wallet client has no account");

  const results: FeedResult[] = [];
  for (const feed of await poolFeeds(publicClient, pool)) {
    const read = <T>(functionName: "description" | "decimals" | "owner" | "latestRoundData") =>
      publicClient.readContract({ address: feed, abi: feedAbi, functionName }) as Promise<T>;
    const [description, decimals, owner, round] = await Promise.all([
      read<string>("description"),
      read<number>("decimals"),
      read<Address>("owner"),
      read<readonly [bigint, bigint, bigint, bigint, bigint]>("latestRoundData"),
    ]);
    const before = round[1];
    const ticker = tickerFromDescription(description);
    const result: FeedResult = { feed, ticker, before, sent: null, status: "skipped" };
    results.push(result);

    if (getAddress(owner) !== getAddress(account.address)) {
      result.note = `this key is not the feed's owner (${owner})`;
      log(`${description}: skipped, ${result.note}`);
      continue;
    }

    let next: bigint | null = null;
    if (!ticker) {
      result.note = `can't read a ticker from "${description}"`;
    } else {
      try {
        next = toAnswer(await source(ticker), decimals);
        if (before > 0n && changeBps(before, next) > maxStepBps) {
          result.note = `new price ${next} moves more than ${Number(maxStepBps) / 100}% from ${before}, looks wrong`;
          next = null;
        }
      } catch (e) {
        result.note = `price source failed: ${e instanceof Error ? e.message : String(e)}`;
      }
    }

    if (next === null) {
      if (before <= 0n) {
        log(`${description}: skipped, ${result.note} and there is no earlier price to send again`);
        continue;
      }
      next = before;
      result.status = "kept";
    } else {
      result.status = "new";
    }
    result.sent = next;
    const what = result.status === "new" ? "new price" : "same price again";
    if (dryRun) {
      log(`${description}: would send ${what} ${next} (now ${before})${result.note ? `, ${result.note}` : ""}`);
      continue;
    }
    const hash = await walletClient.writeContract({
      address: feed,
      abi: feedAbi,
      functionName: "setAnswer",
      args: [next],
      account,
      chain: walletClient.chain,
    });
    const receipt = await publicClient.waitForTransactionReceipt({ hash });
    if (receipt.status !== "success") throw new Error(`setAnswer on ${feed} reverted (${hash})`);
    result.hash = hash;
    log(`${description}: sent ${what} ${next} (was ${before}) in ${hash}${result.note ? `, ${result.note}` : ""}`);
  }
  return results;
}
