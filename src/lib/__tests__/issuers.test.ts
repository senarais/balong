import { describe, expect, it } from "vitest";
import { DEMO_STOCKS } from "@/lib/demo-data";
import { groupIssuers, isSwappable } from "@/lib/issuers";
import { demoPool } from "@/lib/pool";
import { demoAddress, demoRegistry, reconcile } from "@/lib/registry";

const listing = (pool: ReturnType<typeof demoPool>) =>
  pool.tokens.map((t) => ({ address: t.address, symbol: t.symbol, listed: t.listed }));

describe("many issuers for one stock", () => {
  it("groups every issuer token of a stock by its shared feed", () => {
    const pool = demoPool(DEMO_STOCKS);
    const groups = groupIssuers(DEMO_STOCKS, pool, null);
    expect(groups.map((g) => g.ticker)).toEqual(["NVDA", "TSLA", "AAPL"]);
    const nvda = groups[0];
    expect(nvda.tokens.map((t) => `${t.symbol}:${t.issuer}`)).toEqual(["NVDAon:Ondo", "NVDAx:xStocks"]);
    expect(nvda.feeds).toHaveLength(1);
    expect(nvda.price).toBe(18_240_000_000n);
    // 420 and 380 shares at $182.40
    expect(nvda.tokens.map((t) => t.share)).toEqual([52.5, 47.5]);
    expect(nvda.totalUsdc).toBe(145_920n * 10n ** 6n);
    expect(nvda.missing).toEqual([]);
    expect(nvda.warnings).toEqual([]);
    expect(nvda.tokens.every(isSwappable)).toBe(true);
  });

  it("names a token the known list doesn't have after the other tokens on its feed", () => {
    const pool = demoPool(DEMO_STOCKS);
    pool.tokens.push({
      ...pool.tokens[0],
      symbol: "NVDAd",
      issuer: "Unknown issuer",
      ticker: "NVDAd",
      address: demoAddress("NVDAd"),
    });
    const nvda = groupIssuers(DEMO_STOCKS, pool, null)[0];
    expect(nvda.tokens.map((t) => t.symbol)).toEqual(["NVDAon", "NVDAx", "NVDAd"]);
  });

  it("points out a confirmed issuer that the pool doesn't hold, and a look-alike", () => {
    const pool = demoPool(DEMO_STOCKS);
    // The pool's AAPLx is at an address the list doesn't confirm; the list's AAPLx is elsewhere.
    const aaplx = pool.tokens.findIndex((t) => t.symbol === "AAPLx");
    pool.tokens[aaplx] = { ...pool.tokens[aaplx], address: "0x" + "9".repeat(40) };
    const rows = reconcile(demoRegistry(DEMO_STOCKS), listing(pool));
    const aapl = groupIssuers(DEMO_STOCKS, pool, rows).find((g) => g.ticker === "AAPL")!;
    expect(aapl.missing).toEqual([{ symbol: "AAPLx", issuer: "xStocks" }]);
    const fake = aapl.tokens.find((t) => t.symbol === "AAPLx")!;
    expect(fake.state).toBe("look-alike");
    expect(fake.issuer).toBe("Unknown issuer");
    expect(isSwappable(fake)).toBe(false);
    expect(isSwappable(aapl.tokens.find((t) => t.symbol === "AAPLon")!)).toBe(true);
  });

  it("warns when one stock is priced from two feeds", () => {
    const pool = demoPool(DEMO_STOCKS);
    const i = pool.tokens.findIndex((t) => t.symbol === "TSLAx");
    pool.tokens[i] = { ...pool.tokens[i], feed: demoAddress("feed:other") };
    const tsla = groupIssuers(DEMO_STOCKS, pool, null).find((g) => g.ticker === "TSLA")!;
    expect(tsla.feeds).toHaveLength(2);
    expect(tsla.tokens).toHaveLength(2);
    expect(tsla.warnings[0]).toContain("2 different feeds");
  });

  it("warns when tokens of different stocks share one feed", () => {
    const pool = demoPool(DEMO_STOCKS);
    const i = pool.tokens.findIndex((t) => t.symbol === "TSLAon");
    pool.tokens[i] = { ...pool.tokens[i], feed: pool.tokens[0].feed };
    const groups = groupIssuers(DEMO_STOCKS, pool, null);
    expect(groups[0].warnings[0]).toContain("NVDA, TSLA");
  });

  it("keeps a paused issuer in its stock but not swappable", () => {
    const pool = demoPool(DEMO_STOCKS);
    pool.tokens[1] = { ...pool.tokens[1], listed: false };
    const nvda = groupIssuers(DEMO_STOCKS, pool, null)[0];
    expect(nvda.tokens).toHaveLength(2);
    expect(isSwappable(nvda.tokens[1])).toBe(false);
  });
});
