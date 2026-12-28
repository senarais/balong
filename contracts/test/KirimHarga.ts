import assert from "node:assert/strict";
import { beforeEach, describe, it } from "node:test";
import { network } from "hardhat";
import { getAddress } from "viem";
import {
  changeBps,
  finnhubSource,
  firstOf,
  fixedSource,
  poolFeeds,
  pushPrices,
  tickerFromDescription,
  toAnswer,
  yahooSource,
} from "../scripts/harga.js";

const DAY = 24 * 60 * 60;

describe("price sender helpers", () => {
  it("reads the ticker from a feed description", () => {
    assert.equal(tickerFromDescription("NVDA / USD (mock)"), "NVDA");
    assert.equal(tickerFromDescription("TSLA/USD"), "TSLA");
    assert.equal(tickerFromDescription("BRK.B / USD"), "BRK.B");
    assert.equal(tickerFromDescription("ETH / BTC"), null);
    assert.equal(tickerFromDescription(""), null);
  });

  it("turns dollars into a feed answer without float noise", () => {
    assert.equal(toAnswer(431.1, 8), 43_110_000_000n);
    assert.equal(toAnswer(182.4, 8), 18_240_000_000n);
    assert.equal(toAnswer(0.07, 8), 7_000_000n);
    assert.equal(toAnswer(248.7, 18), 248_700_000_000_000_000_000n);
    assert.throws(() => toAnswer(0, 8));
    assert.throws(() => toAnswer(-1, 8));
    assert.throws(() => toAnswer(Number.NaN, 8));
  });

  it("measures a move in basis points", () => {
    assert.equal(changeBps(10_000n, 12_500n), 2_500n);
    assert.equal(changeBps(10_000n, 7_500n), 2_500n);
    assert.equal(changeBps(0n, 5n), 0n);
  });

  it("parses fixed prices and refuses bad ones", async () => {
    const src = fixedSource(" nvda=182.4, TSLA = 431.1 ");
    assert.equal(await src("NVDA"), 182.4);
    assert.equal(await src("TSLA"), 431.1);
    await assert.rejects(src("AAPL"), /no fixed price/);
    assert.throws(() => fixedSource("NVDA=abc"), /TICKER=price/);
    assert.throws(() => fixedSource("NVDA=-3"), /TICKER=price/);
  });

  it("reads Yahoo's chart answer", async () => {
    const calls: string[] = [];
    const fake = (async (url: string) => {
      calls.push(url);
      return new Response(JSON.stringify({ chart: { result: [{ meta: { regularMarketPrice: 183.25 } }] } }));
    }) as typeof fetch;
    assert.equal(await yahooSource(fake)("NVDA"), 183.25);
    assert.match(calls[0], /\/v8\/finance\/chart\/NVDA\?/);
    const broken = (async () => new Response("{}")) as unknown as typeof fetch;
    await assert.rejects(yahooSource(broken)("NVDA"), /no price/);
    const down = (async () => new Response("", { status: 429 })) as unknown as typeof fetch;
    await assert.rejects(yahooSource(down)("NVDA"), /429/);
  });

  it("sends the Finnhub key in a header, never in the URL", async () => {
    let seen: { url: string; headers: Record<string, string> } | undefined;
    const fake = (async (url: string, init?: RequestInit) => {
      seen = { url, headers: init?.headers as Record<string, string> };
      return new Response(JSON.stringify({ c: 431.5 }));
    }) as typeof fetch;
    assert.equal(await finnhubSource("kunci-palsu", fake)("TSLA"), 431.5);
    assert.ok(seen);
    assert.ok(!seen.url.includes("kunci-palsu"));
    assert.equal(seen.headers["X-Finnhub-Token"], "kunci-palsu");
    const zero = (async () => new Response(JSON.stringify({ c: 0 }))) as unknown as typeof fetch;
    await assert.rejects(finnhubSource("x", zero)("TSLA"), /no price/);
  });

  it("falls back to the next source", async () => {
    const failing = async () => {
      throw new Error("down");
    };
    assert.equal(await firstOf(failing, fixedSource("AAPL=250"))("AAPL"), 250);
    await assert.rejects(firstOf(failing, failing)("AAPL"), /down; down/);
  });
});

describe("pushPrices on a local chain", async () => {
  const { viem, networkHelpers } = await network.create();
  const [owner, stranger] = await viem.getWalletClients();
  const publicClient = await viem.getPublicClient();

  let pool: Awaited<ReturnType<typeof viem.deployContract<"BalongPool">>>;
  let nvdaOn: `0x${string}`;
  let nvdaFeed: Awaited<ReturnType<typeof viem.deployContract<"MockAggregator">>>;
  let tslaFeed: typeof nvdaFeed;

  beforeEach(async () => {
    const usdc = await viem.deployContract("MockERC20", ["USD Coin (test)", "USDC", 6]);
    nvdaFeed = await viem.deployContract("MockAggregator", [8, "NVDA / USD (mock)", 182_40_000_000n]);
    tslaFeed = await viem.deployContract("MockAggregator", [8, "TSLA / USD (mock)", 431_10_000_000n]);
    const p = await viem.deployContract("BalongPool", [usdc.address, owner.account.address]);
    for (const [symbol, feed] of [
      ["NVDAon", nvdaFeed],
      ["NVDAx", nvdaFeed],
      ["TSLAx", tslaFeed],
    ] as const) {
      const token = await viem.deployContract("MockERC20", [symbol, symbol, 18]);
      await p.write.listStock([token.address, feed.address, 7 * DAY]);
      if (symbol === "NVDAon") nvdaOn = token.address;
    }
    pool = p;
  });

  const answer = async (feed: typeof nvdaFeed) => (await feed.read.latestRoundData())[1];

  it("finds each feed once, even with two issuers on one stock", async () => {
    const feeds = await poolFeeds(publicClient, pool.address);
    assert.deepEqual(feeds, [getAddress(nvdaFeed.address), getAddress(tslaFeed.address)]);
  });

  it("without a push the pool stops after 7 days", async () => {
    await networkHelpers.time.increase(8 * DAY);
    await assert.rejects(pool.read.priceOf([nvdaOn]), /StalePrice/);
  });

  it("sends new prices and keeps a price from going stale", async () => {
    await networkHelpers.time.increase(6 * DAY);
    const results = await pushPrices({
      publicClient,
      walletClient: owner,
      pool: pool.address,
      source: fixedSource("NVDA=190.55,TSLA=420"),
    });
    assert.deepEqual(
      results.map((r) => [r.ticker, r.status]),
      [
        ["NVDA", "new"],
        ["TSLA", "new"],
      ],
    );
    assert.equal(await answer(nvdaFeed), 19_055_000_000n);
    assert.equal(await answer(tslaFeed), 42_000_000_000n);
    // 8 days after the deploy: without the push the 7-day limit would have stopped the pool.
    await networkHelpers.time.increase(2 * DAY);
    const [price] = await pool.read.priceOf([nvdaOn]);
    assert.equal(price, 19_055_000_000n);
  });

  it("sends the same price again when the source fails, so swaps keep working", async () => {
    const results = await pushPrices({
      publicClient,
      walletClient: owner,
      pool: pool.address,
      source: fixedSource("NVDA=185"),
    });
    assert.equal(results[0].status, "new");
    assert.equal(results[1].status, "kept");
    assert.match(results[1].note ?? "", /no fixed price for TSLA/);
    assert.equal(await answer(tslaFeed), 431_10_000_000n);
    assert.equal((await tslaFeed.read.latestRoundData())[0], 2n); // a new round was written
  });

  it("refuses a jump bigger than the allowed step", async () => {
    const results = await pushPrices({
      publicClient,
      walletClient: owner,
      pool: pool.address,
      source: fixedSource("NVDA=1824,TSLA=440"),
    });
    assert.equal(results[0].status, "kept");
    assert.match(results[0].note ?? "", /looks wrong/);
    assert.equal(await answer(nvdaFeed), 182_40_000_000n);
    assert.equal(results[1].status, "new");
    const wide = await pushPrices({
      publicClient,
      walletClient: owner,
      pool: pool.address,
      source: fixedSource("NVDA=1824,TSLA=440"),
      maxStepBps: 100_000n,
    });
    assert.equal(wide[0].status, "new");
  });

  it("sends nothing on a dry run", async () => {
    const lines: string[] = [];
    const results = await pushPrices({
      publicClient,
      walletClient: owner,
      pool: pool.address,
      source: fixedSource("NVDA=190,TSLA=430"),
      dryRun: true,
      log: (l) => lines.push(l),
    });
    assert.deepEqual(
      results.map((r) => r.status),
      ["new", "new"],
    );
    assert.equal(results[0].hash, undefined);
    assert.equal(await answer(nvdaFeed), 182_40_000_000n);
    assert.match(lines[0], /would send/);
  });

  it("skips feeds this key doesn't own", async () => {
    const results = await pushPrices({
      publicClient,
      walletClient: stranger,
      pool: pool.address,
      source: fixedSource("NVDA=190,TSLA=430"),
    });
    assert.deepEqual(
      results.map((r) => r.status),
      ["skipped", "skipped"],
    );
    assert.match(results[0].note ?? "", /not the feed's owner/);
    assert.equal(await answer(nvdaFeed), 182_40_000_000n);
  });
});
