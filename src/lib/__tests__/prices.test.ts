import { describe, expect, it } from "vitest";
import { DEMO_STOCKS } from "@/lib/demo-data";
import { demoPool } from "@/lib/pool";
import {
  DEMO_HISTORY,
  DEMO_MAX_PRICE_AGE,
  ageDemoFeed,
  chainNow,
  changeOf,
  demoHistory,
  feedsFromPool,
  formatAge,
  formatSpan,
  freshness,
  nextPrice,
  seeded,
  tickDemo,
} from "@/lib/prices";
import { priceToFeed } from "@/lib/quote";

const NOW = 1_800_000_000;

describe("how old a price is (same rule as the pool)", () => {
  it("is fresh, then getting old, then too old after the limit", () => {
    expect(freshness(NOW - 10, 1n, 3600, NOW)).toEqual({ state: "fresh", age: 10, left: 3590 });
    expect(freshness(NOW - 2701, 1n, 3600, NOW).state).toBe("aging"); // past 75% of the limit
    expect(freshness(NOW - 3600, 1n, 3600, NOW).state).toBe("aging"); // exactly the limit still swaps
    expect(freshness(NOW - 3601, 1n, 3600, NOW)).toEqual({ state: "stale", age: 3601, left: 0 });
  });

  it("has no price when the feed never answered or answered zero or less", () => {
    expect(freshness(0, 0n, 3600, NOW).state).toBe("unreadable");
    expect(freshness(NOW, -5n, 3600, NOW).state).toBe("unreadable");
  });

  it("counts age on the chain's clock when the read brought one", () => {
    const clock = { chainTime: NOW + 8 * 86_400, readAt: NOW };
    expect(chainNow({ clock }, NOW + 30)).toBe(NOW + 8 * 86_400 + 30);
    expect(chainNow({}, NOW + 30)).toBe(NOW + 30);
  });

  it("treats a time a little ahead of the browser clock as just updated", () => {
    expect(freshness(NOW + 4, 1n, 3600, NOW)).toEqual({ state: "fresh", age: 0, left: 3600 });
  });
});

describe("prices per feed", () => {
  it("gives one entry per stock feed, with all its issuer tokens and the strictest age limit", () => {
    const pool = demoPool(DEMO_STOCKS, NOW);
    pool.tokens[1] = { ...pool.tokens[1], maxPriceAge: 600 }; // NVDAx allows only 10 minutes
    const feeds = feedsFromPool(pool, DEMO_STOCKS);
    expect(feeds.map((f) => f.ticker)).toEqual(["NVDA", "TSLA", "AAPL"]);
    expect(feeds[0].tokens).toEqual(["NVDAon", "NVDAx"]);
    expect(feeds[0].maxPriceAge).toBe(600);
    expect(feeds[0].description).toBe("NVDA / USD (sample)");
    expect(feeds[0].answer).toBe(priceToFeed(182.4));
    expect(feeds[0].usable).toBe(true);
  });

  it("shows the change from the first to the last round", () => {
    const h = [
      { round: 1n, price: 100_00_000_000n, at: 1 },
      { round: 2n, price: 102_00_000_000n, at: 2 },
    ];
    expect(changeOf(h, 8)).toEqual({ abs: 2, pct: 2 });
    expect(changeOf(h.slice(0, 1), 8)).toBeNull();
  });

  it("writes ages and limits in plain words", () => {
    expect(formatAge(2)).toBe("just now");
    expect(formatAge(42)).toBe("42s ago");
    expect(formatAge(300)).toBe("5 min ago");
    expect(formatAge(7200)).toBe("2 h ago");
    expect(formatAge(86_400)).toBe("1 day ago");
    expect(formatSpan(3600)).toBe("1 h");
    expect(formatSpan(7 * 86_400)).toBe("7 days");
    expect(formatSpan(90)).toBe("1 min");
    expect(formatSpan(3590)).toBe("59 min");
    expect(formatSpan(7 * 86_400 - 5)).toBe("6.9 days");
    expect(formatSpan(5400)).toBe("1.5 h"); // a countdown never rounds up to the limit
  });
});

describe("demo feeds", () => {
  it("start from the sample price, with repeatable earlier rounds", () => {
    const h = demoHistory("NVDA", priceToFeed(182.4), 8, NOW);
    expect(h).toHaveLength(DEMO_HISTORY);
    expect(h.at(-1)).toEqual({ round: BigInt(DEMO_HISTORY), price: priceToFeed(182.4), at: NOW });
    expect(demoHistory("NVDA", priceToFeed(182.4), 8, NOW)).toEqual(h);
    const pool = demoPool(DEMO_STOCKS, NOW);
    expect(pool.tokens[0].updatedAt).toBe(NOW);
    expect(pool.tokens[0].maxPriceAge).toBe(DEMO_MAX_PRICE_AGE);
    expect(pool.tokens[0].price).toBe(priceToFeed(182.4)); // the swap math still starts at $182.40
  });

  it("move at most 0.35% a round", () => {
    const p = priceToFeed(200);
    expect(nextPrice(p, 1, 8)).toBe(priceToFeed(200.7));
    expect(nextPrice(p, 0, 8)).toBe(priceToFeed(199.3));
  });

  it("give every token of a stock the same new round", () => {
    const pool = demoPool(DEMO_STOCKS, NOW);
    const next = tickDemo(pool, NOW + 10, seeded(1));
    const [on, x] = next.tokens;
    expect(on.round).toBe(BigInt(DEMO_HISTORY + 1));
    expect(on.price).toBe(x.price);
    expect(on.updatedAt).toBe(NOW + 10);
    const feed = feedsFromPool(next, DEMO_STOCKS)[0];
    expect(feed.history.at(-1)).toEqual({ round: on.round, price: on.price, at: NOW + 10 });
  });

  it("can be made too old, which stops swaps until the next round", () => {
    const pool = demoPool(DEMO_STOCKS, NOW);
    const old = ageDemoFeed(pool, pool.tokens[2].feed, NOW); // TSLA
    expect(old.tokens.filter((t) => t.priceOk).map((t) => t.symbol)).toEqual(["NVDAon", "NVDAx", "AAPLon", "AAPLx"]);
    const tsla = feedsFromPool(old, DEMO_STOCKS)[1];
    expect(tsla.usable).toBe(false);
    expect(freshness(tsla.updatedAt, tsla.answer, tsla.maxPriceAge, NOW).state).toBe("stale");
    expect(tsla.answer).toBe(priceToFeed(431.1)); // the last price is still shown
    const again = tickDemo(old, NOW + 1, seeded(2));
    expect(again.tokens.every((t) => t.priceOk)).toBe(true);
  });
});
