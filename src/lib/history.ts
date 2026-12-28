// Feature 9: a user's transaction history. Plain helpers shared by the history page, the chain
// reader, the Supabase copy and demo mode, kept free of React so they can be tested on their own.
import { valueInUsdc } from "@/lib/pool";
import { FEED_DECIMALS, USDC_DECIMALS, formatAmount } from "@/lib/quote";

export type HistoryKind = "buy" | "sell" | "add" | "remove";

/**
 * One pool event as it happened, with raw addresses and token units. This is what the chain gives,
 * and what one row of balong.transactions holds.
 */
export type HistoryRecord = {
  chainId: number;
  pool: string;
  txHash: string;
  logIndex: number;
  block: number;
  /** Unix seconds of the block. */
  time: number;
  kind: HistoryKind;
  /** Who sent it (trader or provider). */
  account: string;
  recipient: string;
  /** Stock token for swaps, deposited token for adds, null for withdrawals. */
  token: string | null;
  amountIn: bigint;
  amountOut: bigint;
  feeUsdc: bigint;
  /** Feed price of a swap (feed decimals); 0 for liquidity. */
  price: bigint;
  /** Pool shares minted (add) or burned (remove). */
  shares: bigint;
  valueUsdc: bigint;
  /** Withdrawals: what was paid out, per token. */
  payouts: { token: string; amount: bigint }[];
};

export type TokenAmount = { symbol: string; amount: bigint; decimals: number };

/** One line of the history page. */
export type HistoryItem = {
  id: string;
  kind: HistoryKind;
  /** Null for demo-mode items, which never had a transaction. */
  txHash: string | null;
  block: number | null;
  time: number;
  /** "sample": made-up past trades (demo); "visit": booked in demo mode this visit; "chain": real. */
  origin: "sample" | "visit" | "chain";
  /** The stock token of a swap or a stock deposit; null otherwise. */
  symbol: string | null;
  /** What left the wallet. */
  paid: TokenAmount[];
  /** What came into the wallet. */
  got: TokenAmount[];
  feeUsdc: bigint;
  /** Feed price of a swap (FEED_DECIMALS), null for liquidity. */
  price: bigint | null;
  /** The trade's worth in USDC units (USDC side of a swap, the deposit's value, USDC paid out). */
  valueUsdc: bigint;
  /** Lowercase addresses. */
  account: string;
  recipient: string;
};

export type HistoryFilter = "all" | "buy" | "sell" | "liquidity";
export const SHARE_TOKEN = { symbol: "BLP", decimals: 18 };

export type TokenInfo = { symbol: string; decimals: number };

/**
 * Turns a raw record into a page line. `tokenInfo` names a token address (null when unknown, which
 * shows a short address with 18 decimals). USDC is recognised by its address.
 */
export function recordToItem(
  record: HistoryRecord,
  usdc: string,
  tokenInfo: (address: string) => TokenInfo | null,
  usdcDecimals = USDC_DECIMALS,
): HistoryItem {
  const usdcToken: TokenInfo = { symbol: "USDC", decimals: usdcDecimals };
  const info = (address: string | null): TokenInfo => {
    if (!address) return { symbol: "?", decimals: 18 };
    if (address.toLowerCase() === usdc.toLowerCase()) return usdcToken;
    return tokenInfo(address) ?? { symbol: `${address.slice(0, 6)}…${address.slice(-4)}`, decimals: 18 };
  };
  const amt = (t: TokenInfo, amount: bigint): TokenAmount => ({ symbol: t.symbol, decimals: t.decimals, amount });
  const base = {
    id: `${record.chainId}:${record.txHash}:${record.logIndex}`,
    kind: record.kind,
    txHash: record.txHash,
    block: record.block,
    time: record.time,
    origin: "chain" as const,
    feeUsdc: record.feeUsdc,
    account: record.account.toLowerCase(),
    recipient: record.recipient.toLowerCase(),
  };
  const stock = info(record.token);
  switch (record.kind) {
    case "buy":
      return {
        ...base,
        symbol: stock.symbol,
        paid: [amt(usdcToken, record.amountIn)],
        got: [amt(stock, record.amountOut)],
        price: record.price,
        valueUsdc: record.amountIn,
      };
    case "sell":
      return {
        ...base,
        symbol: stock.symbol,
        paid: [amt(stock, record.amountIn)],
        got: [amt(usdcToken, record.amountOut)],
        price: record.price,
        valueUsdc: record.amountOut + record.feeUsdc,
      };
    case "add":
      return {
        ...base,
        symbol: stock.symbol === "USDC" ? null : stock.symbol,
        paid: [amt(stock, record.amountIn)],
        got: [amt(SHARE_TOKEN, record.shares)],
        price: null,
        valueUsdc: record.valueUsdc,
      };
    case "remove": {
      const payouts = record.payouts.length
        ? record.payouts.map((p) => amt(info(p.token), p.amount))
        : [amt(usdcToken, record.amountOut)];
      // USDC first, then stock tokens, the way the pool pays them.
      payouts.sort((a, b) => (a.symbol === "USDC" ? -1 : b.symbol === "USDC" ? 1 : 0));
      return {
        ...base,
        symbol: null,
        paid: [amt(SHARE_TOKEN, record.shares)],
        got: payouts.filter((p) => p.amount > 0n),
        price: null,
        valueUsdc: record.valueUsdc,
      };
    }
  }
}

export function matchesFilter(item: HistoryItem, filter: HistoryFilter): boolean {
  if (filter === "all") return true;
  if (filter === "liquidity") return item.kind === "add" || item.kind === "remove";
  return item.kind === filter;
}

export function filterCounts(items: HistoryItem[]): Record<HistoryFilter, number> {
  return {
    all: items.length,
    buy: items.filter((i) => i.kind === "buy").length,
    sell: items.filter((i) => i.kind === "sell").length,
    liquidity: items.filter((i) => i.kind === "add" || i.kind === "remove").length,
  };
}

export type HistorySummary = { trades: number; volumeUsdc: bigint; feesUsdc: bigint; poolMoves: number };

export function summarizeHistory(items: HistoryItem[]): HistorySummary {
  let trades = 0;
  let poolMoves = 0;
  let volumeUsdc = 0n;
  let feesUsdc = 0n;
  for (const i of items) {
    if (i.kind === "buy" || i.kind === "sell") {
      trades += 1;
      volumeUsdc += i.valueUsdc;
    } else poolMoves += 1;
    feesUsdc += i.feeUsdc;
  }
  return { trades, volumeUsdc, feesUsdc, poolMoves };
}

/** Newest first; same block keeps the later event first. */
export function sortHistory(items: HistoryItem[]): HistoryItem[] {
  return [...items].sort((a, b) => b.time - a.time || (b.block ?? 0) - (a.block ?? 0) || b.id.localeCompare(a.id));
}

const dayKey = (time: number, timeZone?: string) =>
  new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(time * 1000);

/** "Today", "Yesterday" or "Mon, Dec 22" (with the year when it isn't this year). */
export function dayLabel(time: number, now: number, timeZone?: string): string {
  const key = dayKey(time, timeZone);
  if (key === dayKey(now, timeZone)) return "Today";
  if (key === dayKey(now - 86_400, timeZone)) return "Yesterday";
  const sameYear = key.slice(0, 4) === dayKey(now, timeZone).slice(0, 4);
  return new Intl.DateTimeFormat("en-US", {
    timeZone,
    weekday: "short",
    month: "short",
    day: "numeric",
    year: sameYear ? undefined : "numeric",
  }).format(time * 1000);
}

export type HistoryDay = { key: string; label: string; items: HistoryItem[] };

/** Groups (already sorted) items by calendar day in the viewer's time zone. */
export function groupByDay(items: HistoryItem[], now: number, timeZone?: string): HistoryDay[] {
  const days: HistoryDay[] = [];
  for (const item of items) {
    const key = dayKey(item.time, timeZone);
    const last = days[days.length - 1];
    if (last && last.key === key) last.items.push(item);
    else days.push({ key, label: dayLabel(item.time, now, timeZone), items: [item] });
  }
  return days;
}

/** "just now", "4 min ago", "3 h ago", "2 days ago". */
export function timeAgo(time: number, now: number): string {
  const s = Math.max(0, now - time);
  if (s < 45) return "just now";
  if (s < 3600) return `${Math.max(1, Math.round(s / 60))} min ago`;
  if (s < 86_400) return `${Math.round(s / 3600)} h ago`;
  const days = Math.round(s / 86_400);
  return days === 1 ? "1 day ago" : `${days} days ago`;
}

export const fmt = (t: TokenAmount, maxFraction = 4) => `${formatAmount(t.amount, t.decimals, maxFraction)} ${t.symbol}`;

/** "Bought 2.2749 TSLAx", "Sold 1.5 AAPLx", "Added 2,000 USDC", "Withdrew 500 BLP". */
export function itemTitle(item: HistoryItem): string {
  switch (item.kind) {
    case "buy":
      return `Bought ${fmt(item.got[0])}`;
    case "sell":
      return `Sold ${fmt(item.paid[0])}`;
    case "add":
      return `Added ${fmt(item.paid[0])} to the pool`;
    case "remove":
      return `Withdrew from the pool`;
  }
}

/** Second line: what went the other way, the fee and the price. */
export function itemDetail(item: HistoryItem): string {
  const parts: string[] = [];
  const fee = `fee ${formatAmount(item.feeUsdc, USDC_DECIMALS, 4)} USDC`;
  switch (item.kind) {
    case "buy":
      parts.push(`Paid ${fmt(item.paid[0], 2)}`, fee);
      break;
    case "sell":
      parts.push(`Got ${fmt(item.got[0], 2)}`, fee);
      break;
    case "add":
      parts.push(`Got ${fmt(item.got[0], 2)}`);
      if (item.feeUsdc > 0n) parts.push(fee);
      break;
    case "remove":
      parts.push(`Gave ${fmt(item.paid[0], 2)}`, `got ${item.got.map((g) => fmt(g, 4)).join(" + ") || "nothing"}`);
      break;
  }
  if (item.price) parts.push(`at $${formatAmount(item.price, FEED_DECIMALS, 2)} each`);
  return parts.join(" · ");
}

// Supabase rows (balong.transactions). Amounts are whole-number text.

export type HistoryRow = {
  chain_id: number;
  pool: string;
  tx_hash: string;
  log_index: number;
  block_number: number;
  block_time: string;
  kind: HistoryKind;
  account: string;
  recipient: string;
  token: string | null;
  amount_in: string;
  amount_out: string;
  fee_usdc: string;
  price: string;
  shares: string;
  value_usdc: string;
  payouts: { token: string; amount: string }[];
};

const KINDS: HistoryKind[] = ["buy", "sell", "add", "remove"];
const ADDRESS = /^0x[0-9a-fA-F]{40}$/;
const HASH = /^0x[0-9a-fA-F]{64}$/;
const UNITS = /^[0-9]{1,78}$/;

export function recordToRow(r: HistoryRecord): HistoryRow {
  return {
    chain_id: r.chainId,
    pool: r.pool.toLowerCase(),
    tx_hash: r.txHash.toLowerCase(),
    log_index: r.logIndex,
    block_number: r.block,
    block_time: new Date(r.time * 1000).toISOString(),
    kind: r.kind,
    account: r.account.toLowerCase(),
    recipient: r.recipient.toLowerCase(),
    token: r.token ? r.token.toLowerCase() : null,
    amount_in: r.amountIn.toString(),
    amount_out: r.amountOut.toString(),
    fee_usdc: r.feeUsdc.toString(),
    price: r.price.toString(),
    shares: r.shares.toString(),
    value_usdc: r.valueUsdc.toString(),
    payouts: r.payouts.map((p) => ({ token: p.token.toLowerCase(), amount: p.amount.toString() })),
  };
}

/** A row read back from Supabase, or null when it doesn't look like one (it is then skipped). */
export function rowToRecord(row: HistoryRow): HistoryRecord | null {
  const units = (v: unknown) => (typeof v === "string" && UNITS.test(v) ? BigInt(v) : null);
  const amounts = [row.amount_in, row.amount_out, row.fee_usdc, row.price, row.shares, row.value_usdc].map(units);
  const time = Date.parse(row.block_time);
  if (
    !KINDS.includes(row.kind) ||
    !HASH.test(row.tx_hash ?? "") ||
    !ADDRESS.test(row.account ?? "") ||
    !ADDRESS.test(row.recipient ?? "") ||
    (row.token !== null && !ADDRESS.test(row.token ?? "")) ||
    amounts.some((a) => a === null) ||
    Number.isNaN(time) ||
    !Array.isArray(row.payouts)
  ) {
    return null;
  }
  const payouts = row.payouts.flatMap((p) => {
    const amount = units(p?.amount);
    return p && ADDRESS.test(p.token ?? "") && amount !== null ? [{ token: p.token, amount }] : [];
  });
  const [amountIn, amountOut, feeUsdc, price, shares, valueUsdc] = amounts as bigint[];
  return {
    chainId: Number(row.chain_id),
    pool: row.pool,
    txHash: row.tx_hash,
    logIndex: Number(row.log_index),
    block: Number(row.block_number),
    time: Math.floor(time / 1000),
    kind: row.kind,
    account: row.account,
    recipient: row.recipient,
    token: row.token,
    amountIn,
    amountOut,
    feeUsdc,
    price,
    shares,
    valueUsdc,
    payouts,
  };
}

/** Value in USDC of a stock amount at a feed price (used for demo-mode deposits). */
export function stockValue(amount: bigint, price: bigint, tokenDecimals: number, feedDecimals = FEED_DECIMALS) {
  return valueInUsdc(amount, price, tokenDecimals, feedDecimals, USDC_DECIMALS);
}
