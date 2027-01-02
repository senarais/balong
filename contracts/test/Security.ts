// Tests for the findings of the contract security check (docs/contract-security.md).
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { network } from "hardhat";
import { parseUnits } from "viem";

const USDC = (v: string) => parseUnits(v, 6);
const SHARE = (v: string) => parseUnits(v, 18);
const DAY = 24 * 60 * 60;

describe("BalongPool security fixes", async () => {
  const { viem, networkHelpers } = await network.create();
  const [owner] = await viem.getWalletClients();
  const deadline = async () => BigInt(await networkHelpers.time.latest()) + 600n;

  it("shows a consistent share price to anyone reading the pool during a withdrawal", async () => {
    // USDC with a transfer hook, so a third contract can read the pool in the middle of
    // removeLiquidity, right when USDC (paid out first) moves.
    const usdc = await viem.deployContract("HookToken", ["USD Coin (hook test)", "USDC", 6]);
    const pool = await viem.deployContract("BalongPool", [usdc.address, owner.account.address]);
    const nvda = await viem.deployContract("MockERC20", ["NVIDIA (test)", "NVDAon", 18]);
    const feed = await viem.deployContract("MockAggregator", [8, "NVDA / USD (mock)", 182_40_000_000n]);
    await pool.write.listStock([nvda.address, feed.address, DAY]);
    await usdc.write.mint([owner.account.address, USDC("100000")]);
    await nvda.write.mint([owner.account.address, SHARE("500")]);
    await usdc.write.approve([pool.address, USDC("100000")]);
    await nvda.write.approve([pool.address, SHARE("500")]);
    await pool.write.addLiquidity([usdc.address, USDC("100000"), 0n, owner.account.address, await deadline()]);
    await pool.write.addLiquidity([nvda.address, SHARE("500"), 0n, owner.account.address, await deadline()]);

    const probe = await viem.deployContract("ReentrancyProbe", [pool.address]);
    await usdc.write.setHook([probe.address]);
    await probe.write.arm();
    const half = (await pool.read.balanceOf([owner.account.address])) / 2n;
    await pool.write.removeLiquidity([half, [], owner.account.address, await deadline()]);
    assert.equal(await probe.read.calls(), 1n);

    const [valueAfter] = await pool.read.poolValue();
    const supplyAfter = await pool.read.totalSupply();
    const seenValue = await probe.read.seenValue();
    const seenSupply = await probe.read.seenSupply();
    // Before the fix the probe saw the smaller supply but the NVDA reserve not yet taken out, so a
    // share looked worth far more than it is. Now every reserve is updated before any transfer.
    assert.equal(seenSupply, supplyAfter);
    assert.equal(seenValue, valueAfter);
  });

  it("refuses to list the pool's own share token as a stock", async () => {
    const usdc = await viem.deployContract("MockERC20", ["USD Coin (test)", "USDC", 6]);
    const pool = await viem.deployContract("BalongPool", [usdc.address, owner.account.address]);
    const feed = await viem.deployContract("MockAggregator", [8, "BLP / USD (mock)", 1_00_000_000n]);
    await assert.rejects(pool.write.listStock([pool.address, feed.address, DAY]), /InvalidToken/);
  });
});
