// Feature 5: the latest stock price from its price source (a Chainlink feed, or a test feed with
// the same functions). Every issuer token of one stock shares the stock's feed, so prices are shown
// per feed. The pool refuses to swap on a price older than the feed's age limit, and the site shows
// the same thing: how old the price is, how much time is left, and when swaps stop.
import type { DemoStock } from "@/lib/demo-data";
import type { PoolState, PoolToken } from "@/lib/pool";

export type PricePoint = { round: bigint; price: bigint; at: number };

/** What the site knows about one feed beyond what poolSnapshot() returns. */
export type FeedMeta = {
  /** The feed's own description, e.g. "NVDA / USD". */
  description: string;
  /** Recent rounds, oldest first, ending with the latest one. */
  history: PricePoint[];
};

export type Freshness =
  | { state: "fresh" | "aging"; age: number; left: number }
  | { state: "stale"; age: number; left: 0 }
  | { state: "unreadable"; age: null; left: 0 };

export type FeedPrice = {
  feed: string;
  ticker: string;
  name: string;
  description: string;
  decimals: number;
  /** The feed's latest round as read, even when it is too old to swap on (0 when unreadable). */
  round: bigint;
  answer: bigint;
  /** Unix seconds (0 when unreadable). */
  updatedAt: number;
  /** The strictest age limit among the feed's tokens, in seconds. */
  maxPriceAge: number;
  /** Symbols of the issuer tokens priced by this feed. */
  tokens: string[];
  /** True when the pool can swap on this price right now. */
  usable: boolean;
  history: PricePoint[];
};

/** Share of the age limit after which a price is shown as "getting old". */
export const AGING_AT = 0.75;

/**
 * How old a price is against its feed's limit. The pool counts a price older than the limit (or
 * dated in the future) as stale; the browser clock can run a little behind the chain, so a time
 * slightly ahead of `now` counts as just updated.
 */
export function freshness(updatedAt: number, answer: bigint, maxPriceAge: number, now: number): Freshness {
  if (updatedAt <= 0 || answer <= 0n) return { state: "unreadable", age: null, left: 0 };
  const age = Math.max(0, Math.floor(now - updatedAt));
  if (age > maxPriceAge) return { state: "stale", age, left: 0 };
  return { state: age > maxPriceAge * AGING_AT ? "aging" : "fresh", age, left: maxPriceAge - age };
}

/** One entry per feed, in the order the stocks are listed, then any feed the list doesn't name. */
export function feedsFromPool(state: PoolState, stocks: DemoStock[]): FeedPrice[] {
  const byFeed = new Map<string, PoolToken[]>();
  for (const t of state.tokens) {
    const key = t.feed.toLowerCase();
    byFeed.set(key, [...(byFeed.get(key) ?? []), t]);
  }
  const order = (ticker: string) => {
    const i = stocks.findIndex((s) => s.ticker === ticker);
    return i === -1 ? stocks.length : i;
  };
  return [...byFeed.entries()]
    .map(([key, tokens]) => {
      const first = tokens[0];
      const meta = state.feeds?.[key];
      const stock = stocks.find((s) => s.ticker === first.ticker);
      const latest: PricePoint | null = first.updatedAt > 0 ? { round: first.round, price: first.answer, at: first.updatedAt } : null;
      const history = meta?.history.length ? meta.history : latest ? [latest] : [];
      return {
        feed: first.feed,
        ticker: first.ticker,
        name: stock?.name ?? first.ticker,
        description: meta?.description || `${first.ticker} / USD`,
        decimals: first.feedDecimals,
        round: first.round,
        answer: first.answer,
        updatedAt: first.updatedAt,
        maxPriceAge: Math.min(...tokens.map((t) => t.maxPriceAge)),
        tokens: tokens.map((t) => t.symbol),
        usable: tokens.some((t) => t.listed && t.priceOk),
        history,
      };
    })
    .sort((a, b) => order(a.ticker) - order(b.ticker));
}

/** "Now" on the chain's clock: the last read's block time plus the time passed since that read. */
export function chainNow(state: Pick<PoolState, "clock">, now: number): number {
  return state.clock ? state.clock.chainTime + Math.max(0, now - state.clock.readAt) : now;
}

/** Feed units to dollars (for display only; swap math stays in bigint). */
export function toDollars(value: bigint, decimals: number): number {
  return Number(value) / 10 ** decimals;
}

/** Change from the first to the last point of the history. */
export function changeOf(history: PricePoint[], decimals: number): { abs: number; pct: number } | null {
  if (history.length < 2) return null;
  const first = toDollars(history[0].price, decimals);
  const last = toDollars(history[history.length - 1].price, decimals);
  if (first <= 0) return null;
  return { abs: last - first, pct: ((last - first) / first) * 100 };
}

/** "just now", "42s ago", "5 min ago", "3 h ago", "2 days ago". */
export function formatAge(seconds: number): string {
  if (seconds < 5) return "just now";
  if (seconds < 60) return `${seconds}s ago`;
  if (seconds < 3600) return `${Math.floor(seconds / 60)} min ago`;
  if (seconds < 86_400) return `${Math.floor(seconds / 3600)} h ago`;
  const days = Math.floor(seconds / 86_400);
  return `${days} day${days === 1 ? "" : "s"} ago`;
}

/** A length of time like a feed's age limit: "45s", "10 min", "1 h", "7 days". */
export function formatSpan(seconds: number): string {
  // Rounded down, so a countdown never shows more time than is left.
  if (seconds < 60) return `${seconds}s`;
  if (seconds < 3600) return `${Math.floor(seconds / 60)} min`;
  if (seconds < 86_400) return `${Math.floor(seconds / 360) / 10} h`;
  const d = Math.floor(seconds / 8640) / 10;
  return `${d} day${d === 1 ? "" : "s"}`;
}

// ----- Demo mode: sample feeds that move on their own -----

/** Demo age limit: one hour, so "Try an old price" can show what happens after it. */
export const DEMO_MAX_PRICE_AGE = 60 * 60;
/** Seconds between the made-up past rounds of a demo feed. */
export const DEMO_STEP = 5 * 60;
export const DEMO_HISTORY = 24;
/** Largest move of one demo round, as a share of the price (0.35%). */
const DEMO_MOVE = 0.0035;

/** Small, repeatable random numbers (mulberry32), so demo prices look the same on server and browser. */
export function seeded(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function seedOf(text: string): number {
  let h = 2166136261;
  for (const c of text) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return h >>> 0;
}

/** One round's move: the price times 1 ± up to 0.35%, in feed units, never below one cent. */
export function nextPrice(price: bigint, r: number, decimals: number): bigint {
  const bps = BigInt(Math.round((r * 2 - 1) * DEMO_MOVE * 1_000_000)); // parts per million
  const next = price + (price * bps) / 1_000_000n;
  const cent = 10n ** BigInt(Math.max(0, decimals - 2));
  return next < cent ? cent : next;
}

/**
 * Made-up past rounds for a demo feed that end exactly at `price` at time `now`, walking backwards
 * with the same small moves, so the chart has a shape from the start.
 */
export function demoHistory(ticker: string, price: bigint, decimals: number, now: number): PricePoint[] {
  const rand = seeded(seedOf(ticker));
  const prices = [price];
  for (let i = 1; i < DEMO_HISTORY; i++) prices.unshift(nextPrice(prices[0], rand(), decimals));
  return prices.map((p, i) => ({ round: BigInt(i + 1), price: p, at: now - (DEMO_HISTORY - 1 - i) * DEMO_STEP }));
}

/** Keeps the last `max` points. */
export function pushPoint(history: PricePoint[], point: PricePoint, max = 40): PricePoint[] {
  const next = [...history, point];
  return next.length > max ? next.slice(next.length - max) : next;
}

/**
 * Demo mode: every feed gets a new round at `now`, and every token on it the new price. Same rules
 * as the contract: a fresh round makes the price usable again.
 */
export function tickDemo(state: PoolState, now: number, rand: () => number): PoolState {
  const feeds = { ...(state.feeds ?? {}) };
  const newPrice = new Map<string, { round: bigint; price: bigint }>();
  for (const t of state.tokens) {
    const key = t.feed.toLowerCase();
    if (newPrice.has(key)) continue;
    const price = nextPrice(t.answer > 0n ? t.answer : t.price, rand(), t.feedDecimals);
    const round = t.round + 1n;
    newPrice.set(key, { round, price });
    const meta = feeds[key] ?? { description: `${t.ticker} / USD (sample)`, history: [] };
    feeds[key] = { ...meta, history: pushPoint(meta.history, { round, price, at: now }) };
  }
  return {
    ...state,
    feeds,
    tokens: state.tokens.map((t) => {
      const p = newPrice.get(t.feed.toLowerCase())!;
      return { ...t, round: p.round, answer: p.price, price: p.price, priceOk: true, updatedAt: now };
    }),
  };
}

/**
 * Demo mode: makes one feed's latest price older than its limit, as if the price source stopped,
 * so the stale path can be tried. The pool then refuses that stock, like the contract does.
 */
export function ageDemoFeed(state: PoolState, feed: string, now: number): PoolState {
  const key = feed.toLowerCase();
  const token = state.tokens.find((t) => t.feed.toLowerCase() === key);
  if (!token) return state;
  const at = now - token.maxPriceAge - 60;
  const meta = state.feeds?.[key];
  const feeds = meta
    ? {
        ...state.feeds,
        [key]: { ...meta, history: meta.history.map((p, i) => (i === meta.history.length - 1 ? { ...p, at } : p)) },
      }
    : state.feeds;
  return {
    ...state,
    feeds,
    tokens: state.tokens.map((t) =>
      t.feed.toLowerCase() === key ? { ...t, updatedAt: at, price: 0n, priceOk: false } : t,
    ),
  };
}
