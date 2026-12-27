// Many issuers for one stock (feature 4).
//
// One stock (say NVIDIA) can be tokenized by several issuers (Ondo's NVDAon, xStocks' NVDAx). The
// pool lists every issuer's token of one stock on that stock's one price feed, so the feed is what
// ties them together (BalongPool.issuerTokensOf). This file groups the pool's tokens per stock,
// adds what the official list says about each one, and points out gaps: an issuer the list confirms
// that the pool doesn't hold yet, or one stock spread over two different feeds.
import type { DemoStock } from "@/lib/demo-data";
import type { PoolState, PoolToken } from "@/lib/pool";
import { valueInUsdc } from "@/lib/pool";
import type { DirectoryRow, DirectoryState } from "@/lib/registry";

export type IssuerToken = {
  symbol: string;
  issuer: string;
  address: string;
  reserve: bigint;
  valueUsdc: bigint;
  /** Share of this stock's value in the pool held as this issuer's token, 0-100. */
  share: number;
  listed: boolean;
  priceOk: boolean;
  tokenDecimals: number;
  /** What the official list says; null when no list was read. */
  state: DirectoryState | null;
};

export type StockGroup = {
  ticker: string;
  name: string;
  /** Price feed(s) the pool uses for this stock. More than one is a setup mistake. */
  feeds: string[];
  /** Feed price with `feedDecimals` decimals, from the first token with a usable price. */
  price: bigint | null;
  feedDecimals: number;
  tokens: IssuerToken[];
  totalUsdc: bigint;
  /** Issuers the official list confirms for this stock that the pool doesn't hold yet. */
  missing: { symbol: string; issuer: string }[];
  warnings: string[];
};

const lower = (a: string) => a.toLowerCase();

function percent(part: bigint, whole: bigint): number {
  if (whole <= 0n) return 0;
  return Number((part * 10_000n) / whole) / 100;
}

/**
 * Groups the pool's tokens per stock. Tokens on the same feed are one stock; a token takes its
 * ticker from the official list (by address), then from the known stocks (by symbol), then from any
 * other token on the same feed.
 */
export function groupIssuers(stocks: DemoStock[], pool: PoolState, rows: DirectoryRow[] | null): StockGroup[] {
  const rowByAddress = new Map<string, DirectoryRow>();
  for (const r of rows ?? []) if (r.address) rowByAddress.set(lower(r.address), r);
  const known = (symbol: string) => stocks.find((s) => s.tokens.some((t) => t.symbol === symbol));

  // 1. Group by feed.
  const byFeed = new Map<string, PoolToken[]>();
  for (const t of pool.tokens) {
    const key = lower(t.feed);
    byFeed.set(key, [...(byFeed.get(key) ?? []), t]);
  }

  // 2. Name each feed group after its stock.
  type FeedGroup = { feed: string; ticker: string; tokens: PoolToken[]; tickers: Set<string> };
  const feedGroups: FeedGroup[] = [];
  for (const [feed, tokens] of byFeed) {
    const tickers = new Set<string>();
    for (const t of tokens) {
      const row = rowByAddress.get(lower(t.address));
      const ticker =
        (row && row.state !== "unconfirmed" && row.state !== "look-alike" ? row.ticker : null) ??
        known(t.symbol)?.ticker;
      if (ticker) tickers.add(ticker);
    }
    const ticker = [...tickers][0] ?? tokens[0].ticker;
    feedGroups.push({ feed, ticker, tokens, tickers });
  }

  // 3. One group per stock; several feeds for one ticker are merged and flagged.
  const groups = new Map<string, StockGroup>();
  for (const fg of feedGroups) {
    const stock = stocks.find((s) => s.ticker === fg.ticker);
    const group =
      groups.get(fg.ticker) ??
      ({
        ticker: fg.ticker,
        name: stock?.name ?? rows?.find((r) => r.ticker === fg.ticker)?.company ?? fg.ticker,
        feeds: [],
        price: null,
        feedDecimals: fg.tokens[0].feedDecimals,
        tokens: [],
        totalUsdc: 0n,
        missing: [],
        warnings: [],
      } satisfies StockGroup);
    group.feeds.push(fg.feed);
    if (fg.tickers.size > 1) {
      group.warnings.push(`Tokens of different stocks (${[...fg.tickers].join(", ")}) share one price feed.`);
    }
    for (const t of fg.tokens) {
      const row = rowByAddress.get(lower(t.address)) ?? null;
      if (group.price === null && t.priceOk) {
        group.price = t.price;
        group.feedDecimals = t.feedDecimals;
      }
      group.tokens.push({
        symbol: t.symbol,
        // A token the list doesn't confirm keeps no issuer name, even if its symbol looks familiar.
        issuer: row ? (row.entry ? row.issuer : "Unknown issuer") : t.issuer,
        address: t.address,
        reserve: t.reserve,
        valueUsdc: t.priceOk ? valueInUsdc(t.reserve, t.price, t.tokenDecimals, t.feedDecimals, pool.usdcDecimals) : 0n,
        share: 0,
        listed: t.listed,
        priceOk: t.priceOk,
        tokenDecimals: t.tokenDecimals,
        state: rows ? (row?.state ?? "unconfirmed") : null,
      });
    }
    groups.set(fg.ticker, group);
  }
  for (const g of groups.values()) {
    if (g.feeds.length > 1) {
      g.warnings.push(`This stock is priced from ${g.feeds.length} different feeds; every issuer should share one.`);
    }
  }

  // 4. Issuers the official list confirms but the pool doesn't hold.
  for (const r of rows ?? []) {
    if (r.state !== "not-in-pool") continue;
    const stock = stocks.find((s) => s.ticker === r.ticker);
    const group =
      groups.get(r.ticker) ??
      ({
        ticker: r.ticker,
        name: stock?.name ?? r.company,
        feeds: [],
        price: null,
        feedDecimals: 8,
        tokens: [],
        totalUsdc: 0n,
        missing: [],
        warnings: [],
      } satisfies StockGroup);
    group.missing.push({ symbol: r.symbol, issuer: r.issuer });
    groups.set(r.ticker, group);
  }

  // 5. Totals and shares; stocks in the order of the known list, then the rest by ticker.
  const order = (t: string) => {
    const i = stocks.findIndex((s) => s.ticker === t);
    return i === -1 ? stocks.length : i;
  };
  return [...groups.values()]
    .map((g) => {
      const totalUsdc = g.tokens.reduce((sum, t) => sum + t.valueUsdc, 0n);
      return { ...g, totalUsdc, tokens: g.tokens.map((t) => ({ ...t, share: percent(t.valueUsdc, totalUsdc) })) };
    })
    .sort((a, b) => order(a.ticker) - order(b.ticker) || a.ticker.localeCompare(b.ticker));
}

/** An issuer's token can be swapped when the list (if any) confirms it and the pool trades it at a usable price. */
export function isSwappable(t: IssuerToken): boolean {
  return t.listed && t.priceOk && (t.state === null || t.state === "tradable");
}
