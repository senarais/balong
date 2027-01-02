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
