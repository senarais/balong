// Feature 9, live mode: reads the pool's own events (Swap, LiquidityAdded, LiquidityRemoved) from the
// chain. The history page uses it straight when Supabase isn't set up, and the server's sync route
// uses it to copy every event into Supabase (balong.transactions).
import { createPublicClient, getAddress, http, parseAbi, parseEventLogs, type Address, type Log } from "viem";
import type { HistoryRecord } from "@/lib/history";
import type { LiveSettings } from "@/lib/read-pool";

export const HISTORY_EVENTS_ABI = parseAbi([
  "event Swap(address indexed trader, address indexed recipient, address indexed token, bool usdcToStock, uint256 amountIn, uint256 amountOut, uint256 feeUsdc, uint256 price)",
  "event LiquidityAdded(address indexed provider, address indexed recipient, address indexed token, uint256 amount, uint256 valueUsdc, uint256 feeUsdc, uint256 shares)",
  "event LiquidityRemoved(address indexed provider, address indexed recipient, uint256 shares, uint256 usdcOut)",
  "event Transfer(address indexed from, address indexed to, uint256 value)",
]);

/** Blocks looked back when no start block is set (about a week on Sepolia). */
export const DEFAULT_LOOKBACK_BLOCKS = 50_000;
/** Blocks asked for in one eth_getLogs call; halved when the RPC says the range is too big. */
export const LOG_CHUNK_BLOCKS = 10_000;
const MIN_CHUNK = 250;

export type HistoryReadOptions = {
  /** Only events this address sent or received (lowercase or checksummed). All events when unset. */
  account?: string;
  /** First block to read; defaults to `latest - DEFAULT_LOOKBACK_BLOCKS`. */
  fromBlock?: number;
  /** Last block to read; defaults to the latest block. */
  toBlock?: number;
  /** At most this many blocks in this call (the sync route keeps each run short). */
  maxBlocks?: number;
};

export type HistoryReadResult = { records: HistoryRecord[]; fromBlock: number; toBlock: number; latest: number };

type Client = ReturnType<typeof createPublicClient>;

/** Reads logs in chunks, halving the chunk when the RPC refuses a range. */
async function getLogsChunked(client: Client, pool: Address, from: bigint, to: bigint): Promise<Log[]> {
  const logs: Log[] = [];
  let chunk = BigInt(LOG_CHUNK_BLOCKS);
  let start = from;
  while (start <= to) {
    const end = start + chunk - 1n > to ? to : start + chunk - 1n;
    try {
      logs.push(...(await client.getLogs({ address: pool, fromBlock: start, toBlock: end })));
      start = end + 1n;
    } catch (err) {
      if (chunk <= BigInt(MIN_CHUNK)) throw err;
      chunk = chunk / 2n;
    }
  }
  return logs;
}

export function startBlock(latest: number, fromBlock?: number): number {
  if (fromBlock !== undefined && Number.isFinite(fromBlock) && fromBlock >= 0) return Math.min(fromBlock, latest);
  return Math.max(0, latest - DEFAULT_LOOKBACK_BLOCKS);
}

export async function readChainHistory(settings: LiveSettings, options: HistoryReadOptions = {}): Promise<HistoryReadResult> {
  const client = createPublicClient({ transport: http(settings.rpcUrl, { timeout: 20_000, retryCount: 1, batch: true }) });
  const chainId = await client.getChainId();
  if (chainId !== settings.chainId) {
    throw new Error(`The RPC is on chain ${chainId}, but the settings say chain ${settings.chainId}.`);
  }
  const pool = getAddress(settings.pool);
  const latest = Number(await client.getBlockNumber());
  const fromBlock = startBlock(latest, options.fromBlock);
  let toBlock = Math.min(options.toBlock ?? latest, latest);
  if (options.maxBlocks && toBlock - fromBlock + 1 > options.maxBlocks) toBlock = fromBlock + options.maxBlocks - 1;
  if (toBlock < fromBlock) return { records: [], fromBlock, toBlock: fromBlock - 1, latest };

  const raw = await getLogsChunked(client, pool, BigInt(fromBlock), BigInt(toBlock));
  const events = parseEventLogs({ abi: HISTORY_EVENTS_ABI, logs: raw }).filter((e) => e.eventName !== "Transfer");
  const who = options.account?.toLowerCase();
  const mine = events.filter((e) => {
    if (!who) return true;
    const args = e.args as { trader?: string; provider?: string; recipient: string };
    return (args.trader ?? args.provider ?? "").toLowerCase() === who || args.recipient.toLowerCase() === who;
  });

  // Block times, one read per block.
  const blocks = [...new Set(mine.map((e) => e.blockNumber!))];
  const times = new Map<bigint, number>();
  await Promise.all(
    blocks.map(async (n) => {
      const block = await client.getBlock({ blockNumber: n });
      times.set(n, Number(block.timestamp));
    }),
  );

  // Withdrawals: what each token paid out, from the pool's Transfer logs in the same transaction.
  const payoutsByTx = new Map<string, { token: string; amount: bigint }[]>();
  const removalTxs = [...new Set(mine.filter((e) => e.eventName === "LiquidityRemoved").map((e) => e.transactionHash!))];
  await Promise.all(
    removalTxs.map(async (hash) => {
      const receipt = await client.getTransactionReceipt({ hash });
      const transfers = parseEventLogs({ abi: HISTORY_EVENTS_ABI, eventName: "Transfer", logs: receipt.logs, strict: false });
      payoutsByTx.set(
        hash.toLowerCase(),
        transfers
          .filter((t) => t.args.from?.toLowerCase() === pool.toLowerCase() && t.args.value !== undefined)
          .map((t) => ({ token: t.address.toLowerCase(), amount: t.args.value! })),
      );
    }),
  );

  const records: HistoryRecord[] = [];
  for (const e of mine) {
    const base = {
      chainId,
      pool: pool.toLowerCase(),
      txHash: e.transactionHash!.toLowerCase(),
      logIndex: Number(e.logIndex),
      block: Number(e.blockNumber),
      time: times.get(e.blockNumber!) ?? 0,
    };
    if (e.eventName === "Swap") {
      const a = e.args;
      records.push({
        ...base,
        kind: a.usdcToStock ? "buy" : "sell",
        account: a.trader.toLowerCase(),
        recipient: a.recipient.toLowerCase(),
        token: a.token.toLowerCase(),
        amountIn: a.amountIn,
        amountOut: a.amountOut,
        feeUsdc: a.feeUsdc,
        price: a.price,
        shares: 0n,
        valueUsdc: a.usdcToStock ? a.amountIn : a.amountOut + a.feeUsdc,
        payouts: [],
      });
    } else if (e.eventName === "LiquidityAdded") {
      const a = e.args;
      records.push({
        ...base,
        kind: "add",
        account: a.provider.toLowerCase(),
        recipient: a.recipient.toLowerCase(),
        token: a.token.toLowerCase(),
        amountIn: a.amount,
        amountOut: 0n,
        feeUsdc: a.feeUsdc,
        price: 0n,
        shares: a.shares,
        valueUsdc: a.valueUsdc,
        payouts: [],
      });
    } else if (e.eventName === "LiquidityRemoved") {
      const a = e.args;
      const payouts = payoutsByTx.get(base.txHash) ?? [];
      records.push({
        ...base,
        kind: "remove",
        account: a.provider.toLowerCase(),
        recipient: a.recipient.toLowerCase(),
        token: null,
        amountIn: a.shares,
        amountOut: a.usdcOut,
        feeUsdc: 0n,
        price: 0n,
        shares: a.shares,
        // Only the USDC part has a price-free value; stock payouts are listed as they are.
        valueUsdc: a.usdcOut,
        payouts,
      });
    }
  }
  return { records, fromBlock, toBlock, latest };
}
