import assert from "node:assert/strict";
import { beforeEach, describe, it } from "node:test";
import { network } from "hardhat";
import { getAddress, parseUnits } from "viem";

const USDC = (v: string) => parseUnits(v, 6);
const SHARE = (v: string) => parseUnits(v, 18);
const PRICE_NVDA = 182_40_000_000n; // $182.40 with 8 decimals
const DAY = 24n * 60n * 60n;

// Independent copy of the pool's math, used to check the contract.
const fee = (usdc: bigint) => (usdc * 30n + 9_999n) / 10_000n;
const buyOut = (usdcIn: bigint, price: bigint) => ((usdcIn - fee(usdcIn)) * 10n ** 26n) / (price * 10n ** 6n);
const sellGross = (stockIn: bigint, price: bigint) => (stockIn * price * 10n ** 6n) / 10n ** 26n;

describe("BalongPool", async () => {
  const { viem, networkHelpers } = await network.create();
  const [owner, alice, bob] = await viem.getWalletClients();

  let usdc: Awaited<ReturnType<typeof deploy>>["usdc"];
  let nvdaOn: Awaited<ReturnType<typeof deploy>>["nvdaOn"];
  let nvdaX: Awaited<ReturnType<typeof deploy>>["nvdaX"];
  let feed: Awaited<ReturnType<typeof deploy>>["feed"];
  let pool: Awaited<ReturnType<typeof deploy>>["pool"];

  async function deploy() {
    const usdc = await viem.deployContract("MockERC20", ["USD Coin (test)", "USDC", 6]);
    const nvdaOn = await viem.deployContract("MockERC20", ["NVIDIA (Ondo, test)", "NVDAon", 18]);
    const nvdaX = await viem.deployContract("MockERC20", ["NVIDIA (xStocks, test)", "NVDAx", 18]);
    const feed = await viem.deployContract("MockAggregator", [8, "NVDA / USD (mock)", PRICE_NVDA]);
    const pool = await viem.deployContract("BalongPool", [usdc.address, owner.account.address]);
    return { usdc, nvdaOn, nvdaX, feed, pool };
  }

  async function asAlice<T extends { address: `0x${string}` }>(name: string, c: T) {
    return viem.getContractAt(name as "MockERC20", c.address, { client: { wallet: alice } });
  }

  beforeEach(async () => {
    ({ usdc, nvdaOn, nvdaX, feed, pool } = await deploy());
    await pool.write.listStock([nvdaOn.address, feed.address, Number(DAY)]);
    await pool.write.listStock([nvdaX.address, feed.address, Number(DAY)]);
    for (const [token, amount] of [
      [usdc, USDC("1000000")],
      [nvdaOn, SHARE("1000")],
      [nvdaX, SHARE("1000")],
    ] as const) {
      await token.write.mint([owner.account.address, amount]);
      await token.write.approve([pool.address, amount]);
      await pool.write.fundReserve([token.address, amount]);
    }
    await usdc.write.mint([alice.account.address, USDC("10000")]);
    await nvdaOn.write.mint([alice.account.address, SHARE("10")]);
  });

  const deadline = async () => BigInt(await networkHelpers.time.latest()) + 600n;
  const alicePool = () => viem.getContractAt("BalongPool", pool.address, { client: { wallet: alice } });

  it("lists both issuer tokens of one stock on the same feed", async () => {
    const list = await pool.read.listedStocks();
    assert.deepEqual(list, [getAddress(nvdaOn.address), getAddress(nvdaX.address)]);
    const [price, decimals] = await pool.read.priceOf([nvdaX.address]);
    assert.equal(price, PRICE_NVDA);
    assert.equal(decimals, 8);
  });

  it("swaps USDC for a stock at the feed price minus 0.3%", async () => {
    const usdcIn = USDC("1000");
    const expected = buyOut(usdcIn, PRICE_NVDA);
    const [quoted, quotedFee] = await pool.read.quoteUsdcToStock([nvdaOn.address, usdcIn]);
    assert.equal(quoted, expected);
    assert.equal(quotedFee, USDC("3"));

    await (await asAlice("MockERC20", usdc)).write.approve([pool.address, usdcIn]);
    const tx = (await alicePool()).write.swapUsdcForStock([nvdaOn.address, usdcIn, expected, alice.account.address, await deadline()]);
    await viem.assertions.emitWithArgs(tx, pool, "Swap", [
      getAddress(alice.account.address),
      getAddress(alice.account.address),
      getAddress(nvdaOn.address),
      true,
      usdcIn,
      expected,
      USDC("3"),
      PRICE_NVDA,
    ]);

    assert.equal(await nvdaOn.read.balanceOf([alice.account.address]), SHARE("10") + expected);
    assert.equal(await usdc.read.balanceOf([alice.account.address]), USDC("9000"));
    assert.equal(await pool.read.reserveOf([usdc.address]), USDC("1001000"));
    assert.equal(await pool.read.reserveOf([nvdaOn.address]), SHARE("1000") - expected);
    assert.equal(await pool.read.totalFeesUsdc(), USDC("3"));
  });

  it("swaps a stock for USDC with the fee taken in USDC", async () => {
    const stockIn = SHARE("1");
    const gross = sellGross(stockIn, PRICE_NVDA);
    assert.equal(gross, USDC("182.4"));
    const expected = gross - fee(gross);
    assert.equal(expected, 181_852_800n);

    await (await asAlice("MockERC20", nvdaOn)).write.approve([pool.address, stockIn]);
    await (await alicePool()).write.swapStockForUsdc([nvdaOn.address, stockIn, expected, alice.account.address, await deadline()]);

    assert.equal(await usdc.read.balanceOf([alice.account.address]), USDC("10000") + expected);
    assert.equal(await pool.read.reserveOf([nvdaOn.address]), SHARE("1001"));
    assert.equal(await pool.read.reserveOf([usdc.address]), USDC("1000000") - expected);
    assert.equal(await pool.read.totalFeesUsdc(), fee(gross));
  });

  it("can send the bought stock to another address", async () => {
    const usdcIn = USDC("100");
    await (await asAlice("MockERC20", usdc)).write.approve([pool.address, usdcIn]);
    await (await alicePool()).write.swapUsdcForStock([nvdaX.address, usdcIn, 0n, bob.account.address, await deadline()]);
    assert.equal(await nvdaX.read.balanceOf([bob.account.address]), buyOut(usdcIn, PRICE_NVDA));
  });

  it("reverts when the price moved past the minimum output", async () => {
    const usdcIn = USDC("1000");
    const before = buyOut(usdcIn, PRICE_NVDA);
    await feed.write.setAnswer([PRICE_NVDA * 2n]);
    await (await asAlice("MockERC20", usdc)).write.approve([pool.address, usdcIn]);
    await viem.assertions.revertWithCustomError(
      (await alicePool()).write.swapUsdcForStock([nvdaOn.address, usdcIn, before, alice.account.address, await deadline()]),
      pool,
      "Slippage",
    );
  });

  it("reverts after the deadline", async () => {
    await (await asAlice("MockERC20", usdc)).write.approve([pool.address, USDC("10")]);
    const past = BigInt(await networkHelpers.time.latest()) - 1n;
    await viem.assertions.revertWithCustomError(
      (await alicePool()).write.swapUsdcForStock([nvdaOn.address, USDC("10"), 0n, alice.account.address, past]),
      pool,
      "Expired",
    );
  });

  it("refuses a stale price", async () => {
    await networkHelpers.time.increase(DAY + 1n);
    await viem.assertions.revertWithCustomError(pool.read.priceOf([nvdaOn.address]), pool, "StalePrice");
    await (await asAlice("MockERC20", usdc)).write.approve([pool.address, USDC("10")]);
    await viem.assertions.revertWithCustomError(
      (await alicePool()).write.swapUsdcForStock([nvdaOn.address, USDC("10"), 0n, alice.account.address, await deadline()]),
      pool,
      "StalePrice",
    );
  });

  it("refuses a zero or negative price", async () => {
    await feed.write.setAnswer([0n]);
    await viem.assertions.revertWithCustomError(pool.read.priceOf([nvdaOn.address]), pool, "InvalidPrice");
    await feed.write.setAnswer([-1n]);
    await viem.assertions.revertWithCustomError(pool.read.priceOf([nvdaOn.address]), pool, "InvalidPrice");
  });

  it("refuses a swap bigger than the reserve", async () => {
    await usdc.write.mint([alice.account.address, USDC("500000")]);
    await (await asAlice("MockERC20", usdc)).write.approve([pool.address, USDC("500000")]);
    await viem.assertions.revertWithCustomError(
      (await alicePool()).write.swapUsdcForStock([nvdaOn.address, USDC("500000"), 0n, alice.account.address, await deadline()]),
      pool,
      "NotEnoughLiquidity",
    );
  });

  it("refuses tokens that are not listed, and unlisted ones", async () => {
    const other = await viem.deployContract("MockERC20", ["Other", "OTH", 18]);
    await viem.assertions.revertWithCustomError(pool.read.priceOf([other.address]), pool, "NotListed");
    await pool.write.unlistStock([nvdaX.address]);
    await viem.assertions.revertWithCustomError(pool.read.quoteUsdcToStock([nvdaX.address, USDC("1")]), pool, "NotListed");
  });

  it("stops swaps while paused", async () => {
    await pool.write.pause();
    await (await asAlice("MockERC20", usdc)).write.approve([pool.address, USDC("10")]);
    await viem.assertions.revertWithCustomError(
      (await alicePool()).write.swapUsdcForStock([nvdaOn.address, USDC("10"), 0n, alice.account.address, await deadline()]),
      pool,
      "EnforcedPause",
    );
    await pool.write.unpause();
    await (await alicePool()).write.swapUsdcForStock([nvdaOn.address, USDC("10"), 0n, alice.account.address, await deadline()]);
  });

  it("ignores tokens sent straight to the pool", async () => {
    await (await asAlice("MockERC20", nvdaOn)).write.transfer([pool.address, SHARE("5")]);
    assert.equal(await pool.read.reserveOf([nvdaOn.address]), SHARE("1000"));
  });

  it("keeps listing, funding and pausing to the owner", async () => {
    const p = await alicePool();
    await viem.assertions.revertWithCustomError(p.write.listStock([usdc.address, feed.address, 60]), pool, "OwnableUnauthorizedAccount");
    await viem.assertions.revertWithCustomError(p.write.fundReserve([usdc.address, 1n]), pool, "OwnableUnauthorizedAccount");
    await viem.assertions.revertWithCustomError(p.write.pause(), pool, "OwnableUnauthorizedAccount");
  });

  it("refuses bad listings", async () => {
    await viem.assertions.revertWithCustomError(pool.write.listStock([nvdaOn.address, feed.address, 60]), pool, "AlreadyListed");
    await viem.assertions.revertWithCustomError(pool.write.listStock([usdc.address, feed.address, 60]), pool, "AlreadyListed");
    const other = await viem.deployContract("MockERC20", ["Other", "OTH", 18]);
    await viem.assertions.revertWithCustomError(pool.write.listStock([other.address, feed.address, 0]), pool, "BadPriceAge");
  });

  it("hands over ownership in two steps", async () => {
    await pool.write.transferOwnership([alice.account.address]);
    assert.equal(await pool.read.owner(), getAddress(owner.account.address));
    await (await alicePool()).write.acceptOwnership();
    assert.equal(await pool.read.owner(), getAddress(alice.account.address));
  });
});

// Feature 2: one shared pool for many stocks. The pool starts with stocks only and no USDC, so
// every USDC payout below can only come from USDC that a swap on another stock brought in.
describe("BalongPool: one shared pool for many stocks", async () => {
  const { viem, networkHelpers } = await network.create();
  const [owner, alice, bob] = await viem.getWalletClients();
  const PRICE_TSLA = 431_10_000_000n; // $431.10 with 8 decimals
  const HOUR = 60n * 60n;

  async function setup() {
    const usdc = await viem.deployContract("MockERC20", ["USD Coin (test)", "USDC", 6]);
    const nvdaOn = await viem.deployContract("MockERC20", ["NVIDIA (Ondo, test)", "NVDAon", 18]);
    const nvdaX = await viem.deployContract("MockERC20", ["NVIDIA (xStocks, test)", "NVDAx", 18]);
    const tslaX = await viem.deployContract("MockERC20", ["Tesla (xStocks, test)", "TSLAx", 18]);
    const nvdaFeed = await viem.deployContract("MockAggregator", [8, "NVDA / USD (mock)", PRICE_NVDA]);
    const tslaFeed = await viem.deployContract("MockAggregator", [8, "TSLA / USD (mock)", PRICE_TSLA]);
    const pool = await viem.deployContract("BalongPool", [usdc.address, owner.account.address]);
    await pool.write.listStock([nvdaOn.address, nvdaFeed.address, Number(DAY)]);
    await pool.write.listStock([nvdaX.address, nvdaFeed.address, Number(DAY)]);
    await pool.write.listStock([tslaX.address, tslaFeed.address, Number(HOUR)]);
    for (const token of [nvdaOn, nvdaX, tslaX]) {
      await token.write.mint([owner.account.address, SHARE("100")]);
      await token.write.approve([pool.address, SHARE("100")]);
      await pool.write.fundReserve([token.address, SHARE("100")]);
    }
    await usdc.write.mint([alice.account.address, USDC("10000")]);
    await tslaX.write.mint([bob.account.address, SHARE("10")]);
    const as = (wallet: typeof alice, name: "MockERC20" | "BalongPool", address: `0x${string}`) =>
      viem.getContractAt(name as "MockERC20", address, { client: { wallet } });
    return { usdc, nvdaOn, nvdaX, tslaX, nvdaFeed, tslaFeed, pool, as };
  }

  const deadline = async () => BigInt(await networkHelpers.time.latest()) + 600n;
  const bobPool = (address: `0x${string}`) => viem.getContractAt("BalongPool", address, { client: { wallet: bob } });
  const alicePool = (address: `0x${string}`) => viem.getContractAt("BalongPool", address, { client: { wallet: alice } });

  it("pays a TSLAx seller with USDC that an NVDAon buyer brought in", async () => {
    const { usdc, nvdaOn, tslaX, pool, as } = await setup();
    assert.equal(await pool.read.reserveOf([usdc.address]), 0n);

    // Bob cannot sell yet: the shared USDC reserve is empty.
    await (await as(bob, "MockERC20", tslaX.address)).write.approve([pool.address, SHARE("10")]);
    await viem.assertions.revertWithCustomError(
      (await bobPool(pool.address)).write.swapStockForUsdc([tslaX.address, SHARE("1"), 0n, bob.account.address, await deadline()]),
      pool,
      "NotEnoughLiquidity",
    );

    // Alice buys NVDAon with 1000 USDC. That USDC goes into the one shared reserve.
    await (await as(alice, "MockERC20", usdc.address)).write.approve([pool.address, USDC("1000")]);
    await (await alicePool(pool.address)).write.swapUsdcForStock([nvdaOn.address, USDC("1000"), 0n, alice.account.address, await deadline()]);
    assert.equal(await pool.read.reserveOf([usdc.address]), USDC("1000"));

    // Now Bob's TSLAx sale is paid from it.
    const gross = sellGross(SHARE("2"), PRICE_TSLA);
    const out = gross - fee(gross);
    await (await bobPool(pool.address)).write.swapStockForUsdc([tslaX.address, SHARE("2"), out, bob.account.address, await deadline()]);
    assert.equal(await usdc.read.balanceOf([bob.account.address]), out);
    assert.equal(await pool.read.reserveOf([usdc.address]), USDC("1000") - out);
    assert.equal(await pool.read.reserveOf([tslaX.address]), SHARE("102"));

    // A third sale bigger than what is left is refused, naming the USDC reserve.
    await viem.assertions.revertWithCustomErrorWithArgs(
      (await bobPool(pool.address)).write.swapStockForUsdc([tslaX.address, SHARE("8"), 0n, bob.account.address, await deadline()]),
      pool,
      "NotEnoughLiquidity",
      [getAddress(usdc.address), (() => { const g = sellGross(SHARE("8"), PRICE_TSLA); return g - fee(g); })(), USDC("1000") - out],
    );
  });

  it("shows every stock token, its reserve and its value in one snapshot", async () => {
    const { usdc, nvdaOn, nvdaX, tslaX, pool, as } = await setup();
    let [usdcReserve, fees, total, items] = await pool.read.poolSnapshot();
    assert.equal(usdcReserve, 0n);
    assert.equal(fees, 0n);
    assert.deepEqual(items.map((i) => i.token), [nvdaOn.address, nvdaX.address, tslaX.address].map((a) => getAddress(a)));
    for (const i of items) {
      assert.equal(i.listed, true);
      assert.equal(i.priceOk, true);
      assert.equal(i.reserve, SHARE("100"));
      assert.equal(i.tokenDecimals, 18);
      assert.equal(i.feedDecimals, 8);
    }
    assert.equal(items[0].valueUsdc, USDC("18240"));
    assert.equal(items[1].valueUsdc, USDC("18240"));
    assert.equal(items[2].valueUsdc, USDC("43110"));
    assert.equal(total, USDC("79590"));

    await (await as(alice, "MockERC20", usdc.address)).write.approve([pool.address, USDC("1000")]);
    await (await alicePool(pool.address)).write.swapUsdcForStock([nvdaX.address, USDC("1000"), 0n, alice.account.address, await deadline()]);
    const bought = buyOut(USDC("1000"), PRICE_NVDA);
    [usdcReserve, fees, total, items] = await pool.read.poolSnapshot();
    assert.equal(usdcReserve, USDC("1000"));
    assert.equal(fees, USDC("3"));
    assert.equal(items[1].reserve, SHARE("100") - bought);
    assert.equal(items[1].valueUsdc, sellGross(SHARE("100") - bought, PRICE_NVDA));
    assert.equal(total, usdcReserve + items[0].valueUsdc + items[1].valueUsdc + items[2].valueUsdc);
  });

  it("keeps the snapshot readable when one feed is stale or broken", async () => {
    const { nvdaFeed, tslaFeed, pool } = await setup();
    await networkHelpers.time.increase(HOUR + 1n); // TSLAx allows 1 hour, NVDA tokens a day
    let [, , total, items] = await pool.read.poolSnapshot();
    assert.equal(items[2].priceOk, false);
    assert.equal(items[2].price, 0n);
    assert.equal(items[2].valueUsdc, 0n);
    assert.equal(items[2].reserve, SHARE("100"));
    assert.equal(total, USDC("36480"));

    await tslaFeed.write.setAnswer([PRICE_TSLA]); // fresh again
    await nvdaFeed.write.setAnswer([-5n]);
    [, , total, items] = await pool.read.poolSnapshot();
    assert.equal(items[0].priceOk, false);
    assert.equal(items[1].priceOk, false);
    assert.equal(items[2].priceOk, true);
    assert.equal(total, USDC("43110"));
  });

  it("keeps an unlisted token and its reserve in the snapshot", async () => {
    const { nvdaX, pool } = await setup();
    await pool.write.unlistStock([nvdaX.address]);
    const [, , total, items] = await pool.read.poolSnapshot();
    assert.equal(items[1].listed, false);
    assert.equal(items[1].reserve, SHARE("100"));
    assert.equal(items[1].priceOk, true);
    assert.equal(total, USDC("79590"));
  });});

describe("BalongPool: many issuers for one stock", async () => {
  const { viem } = await network.create();
  const [owner] = await viem.getWalletClients();
  const PRICE_TSLA = 431_10_000_000n;

  async function setup() {
    const usdc = await viem.deployContract("MockERC20", ["USD Coin (test)", "USDC", 6]);
    const nvdaOn = await viem.deployContract("MockERC20", ["NVIDIA (Ondo, test)", "NVDAon", 18]);
    const nvdaX = await viem.deployContract("MockERC20", ["NVIDIA (xStocks, test)", "NVDAx", 18]);
    const tslaX = await viem.deployContract("MockERC20", ["Tesla (xStocks, test)", "TSLAx", 18]);
    const nvdaFeed = await viem.deployContract("MockAggregator", [8, "NVDA / USD (mock)", PRICE_NVDA]);
    const tslaFeed = await viem.deployContract("MockAggregator", [8, "TSLA / USD (mock)", PRICE_TSLA]);
    const pool = await viem.deployContract("BalongPool", [usdc.address, owner.account.address]);
    await pool.write.listStock([nvdaOn.address, nvdaFeed.address, Number(DAY)]);
    await pool.write.listStock([tslaX.address, tslaFeed.address, Number(DAY)]);
    await pool.write.listStock([nvdaX.address, nvdaFeed.address, Number(DAY)]);
    return { usdc, nvdaOn, nvdaX, tslaX, nvdaFeed, tslaFeed, pool };
  }

  it("groups every issuer token of one stock by its price feed", async () => {
    const { nvdaOn, nvdaX, tslaX, nvdaFeed, pool } = await setup();
    const nvda = [nvdaOn.address, nvdaX.address].map((a) => getAddress(a));
    assert.deepEqual(await pool.read.issuerTokensOf([nvdaOn.address]), nvda);
    assert.deepEqual(await pool.read.issuerTokensOf([nvdaX.address]), nvda);
    assert.deepEqual(await pool.read.issuerTokensOf([tslaX.address]), [getAddress(tslaX.address)]);
    const [, , , items] = await pool.read.poolSnapshot();
    assert.equal(items[0].feed, getAddress(nvdaFeed.address));
    assert.equal(items[2].feed, getAddress(nvdaFeed.address));
  });

  it("returns nothing for a token that was never listed", async () => {
    const { usdc, pool } = await setup();
    assert.deepEqual(await pool.read.issuerTokensOf([usdc.address]), []);
    assert.deepEqual(await pool.read.issuerTokensOf(["0x0000000000000000000000000000000000000001"]), []);
  });

  it("keeps an unlisted issuer in its group and lists it again without a duplicate", async () => {
    const { nvdaOn, nvdaX, nvdaFeed, pool } = await setup();
    await pool.write.unlistStock([nvdaX.address]);
    assert.equal((await pool.read.issuerTokensOf([nvdaOn.address])).length, 2);
    await pool.write.listStock([nvdaX.address, nvdaFeed.address, Number(DAY)]);
    assert.deepEqual(await pool.read.issuerTokensOf([nvdaOn.address]), [nvdaOn.address, nvdaX.address].map((a) => getAddress(a)));
    assert.equal((await pool.read.listedStocks()).length, 3);
  });

  it("refuses to move an issuer token to another stock's feed", async () => {
    const { nvdaX, tslaFeed, nvdaFeed, pool } = await setup();
    await pool.write.unlistStock([nvdaX.address]);
    await viem.assertions.revertWithCustomErrorWithArgs(
      pool.write.listStock([nvdaX.address, tslaFeed.address, Number(DAY)]),
      pool,
      "FeedChanged",
      [getAddress(nvdaX.address), getAddress(nvdaFeed.address)],
    );
  });
});

describe("BalongPool: latest price from the price feed", async () => {
  const { viem, networkHelpers } = await network.create();
  const [owner] = await viem.getWalletClients();
  const HOUR = 60n * 60n;

  async function setup() {
    const usdc = await viem.deployContract("MockERC20", ["USD Coin (test)", "USDC", 6]);
    const nvdaOn = await viem.deployContract("MockERC20", ["NVIDIA (Ondo, test)", "NVDAon", 18]);
    const feed = await viem.deployContract("MockAggregator", [8, "NVDA / USD (mock)", PRICE_NVDA]);
    const feedAt = BigInt(await networkHelpers.time.latest()); // the block that set round 1
    const pool = await viem.deployContract("BalongPool", [usdc.address, owner.account.address]);
    await pool.write.listStock([nvdaOn.address, feed.address, Number(HOUR)]);
    return { nvdaOn, feed, pool, feedAt };
  }

  it("shows the feed's latest round, its time and the age limit in the snapshot", async () => {
    const { feed, pool, feedAt: firstAt } = await setup();
    let [, , , items] = await pool.read.poolSnapshot();
    assert.equal(items[0].maxPriceAge, Number(HOUR));
    assert.equal(items[0].feedRound, 1n);
    assert.equal(items[0].feedAnswer, PRICE_NVDA);
    assert.equal(items[0].feedUpdatedAt, firstAt);

    await networkHelpers.time.increase(60n);
    await feed.write.setAnswer([183_00_000_000n]);
    const secondAt = BigInt(await networkHelpers.time.latest());
    [, , , items] = await pool.read.poolSnapshot();
    assert.equal(items[0].feedRound, 2n);
    assert.equal(items[0].feedAnswer, 183_00_000_000n);
    assert.equal(items[0].price, 183_00_000_000n);
    assert.equal(items[0].feedUpdatedAt, secondAt);
  });

  it("still reports the last price and its time when it is too old to swap on", async () => {
    const { feed, pool, feedAt: at } = await setup();
    await networkHelpers.time.increase(HOUR + 1n);
    const [, , , items] = await pool.read.poolSnapshot();
    assert.equal(items[0].priceOk, false);
    assert.equal(items[0].price, 0n);
    assert.equal(items[0].feedAnswer, PRICE_NVDA);
    assert.equal(items[0].feedUpdatedAt, at);
    assert.equal(items[0].feedRound, 1n);
    // A new round makes it usable again.
    await feed.write.setAnswer([PRICE_NVDA]);
    const [, , , fresh] = await pool.read.poolSnapshot();
    assert.equal(fresh[0].priceOk, true);
    assert.equal(fresh[0].feedRound, 2n);
  });

  it("reports zeros when the feed can't be read at all", async () => {
    const usdc = await viem.deployContract("MockERC20", ["USD Coin (test)", "USDC", 6]);
    const token = await viem.deployContract("MockERC20", ["NVIDIA (Ondo, test)", "NVDAon", 18]);
    const feed = await viem.deployContract("MockAggregator", [8, "NVDA / USD (mock)", PRICE_NVDA]);
    const pool = await viem.deployContract("BalongPool", [usdc.address, owner.account.address]);
    await pool.write.listStock([token.address, feed.address, Number(HOUR)]);
    // A feed that answers decimals() (so it can be listed) but fails every price read.
    const broken = await viem.deployContract("BrokenFeed", []);
    const token2 = await viem.deployContract("MockERC20", ["Tesla (Ondo, test)", "TSLAon", 18]);
    await pool.write.listStock([token2.address, broken.address, Number(HOUR)]);
    const [, , , items] = await pool.read.poolSnapshot();
    assert.equal(items[1].priceOk, false);
    assert.equal(items[1].feedRound, 0n);
    assert.equal(items[1].feedAnswer, 0n);
    assert.equal(items[1].feedUpdatedAt, 0n);
  });

  it("keeps every round, so the price history can be read like a real Chainlink feed", async () => {
    const { feed } = await setup();
    await networkHelpers.time.increase(30n);
    await feed.write.setAnswer([181_00_000_000n]);
    await networkHelpers.time.increase(30n);
    await feed.write.setAnswer([184_50_000_000n]);
    const latest = await feed.read.latestRoundData();
    assert.equal(latest[0], 3n);
    assert.equal(latest[1], 184_50_000_000n);
    const r1 = await feed.read.getRoundData([1n]);
    const r2 = await feed.read.getRoundData([2n]);
    assert.equal(r1[1], PRICE_NVDA);
    assert.equal(r2[1], 181_00_000_000n);
    assert.ok(r2[3] > r1[3]);
    await viem.assertions.revertWithCustomError(feed.read.getRoundData([4n]), feed, "NoDataPresent");
    await viem.assertions.revertWithCustomError(feed.read.getRoundData([0n]), feed, "NoDataPresent");
  });
});
