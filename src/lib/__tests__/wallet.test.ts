import { BaseError, ContractFunctionRevertedError, UserRejectedRequestError, encodeErrorResult, parseAbi } from "viem";
import { describe, expect, it } from "vitest";
import {
  DEMO_ADDRESS,
  chainFor,
  deadlineFrom,
  explainError,
  explorerTxUrl,
  needsApproval,
  shortAddress,
  withdrawMinimums,
} from "@/lib/wallet";

describe("wallet helpers", () => {
  it("names the chain from the site's settings and keeps the site's RPC", () => {
    expect(chainFor(11155111, "https://rpc.example").name).toBe("Sepolia");
    expect(chainFor(11155111, "https://rpc.example").rpcUrls.default.http).toEqual(["https://rpc.example"]);
    expect(chainFor(31337, "http://127.0.0.1:8545").name).toBe("Local test chain");
    expect(chainFor(999, "http://x").name).toBe("Chain 999");
  });

  it("shortens addresses and keeps the demo address a valid hex address", () => {
    expect(shortAddress("0x1234567890abcdef1234567890abcdef12345678")).toBe("0x1234…5678");
    expect(DEMO_ADDRESS).toMatch(/^0x[0-9a-fA-F]{40}$/);
  });

  it("sets the deadline 20 minutes ahead and asks for approval only when short", () => {
    expect(deadlineFrom(1_000)).toBe(2_200n);
    expect(needsApproval(99n, 100n)).toBe(true);
    expect(needsApproval(100n, 100n)).toBe(false);
  });

  it("takes 0.5% off every withdrawal minimum", () => {
    expect(withdrawMinimums([10_000n, 2_000_000n, 0n])).toEqual([9_950n, 1_990_000n, 0n]);
  });

  it("links Etherscan only on Sepolia", () => {
    expect(explorerTxUrl(11155111, "0xabc")).toBe("https://sepolia.etherscan.io/tx/0xabc");
    expect(explorerTxUrl(31337, "0xabc")).toBeNull();
  });

  it("explains a declined request and the pool's own refusals in plain words", () => {
    expect(explainError(new UserRejectedRequestError(new Error("no")))).toMatch(/declined it in your wallet/);
    const abi = parseAbi(["error Slippage()"]);
    const reverted = new ContractFunctionRevertedError({ abi, functionName: "swapUsdcForStock", data: encodeErrorResult({ abi, errorName: "Slippage" }) });
    const wrapped = new BaseError("call failed", { cause: reverted });
    expect(explainError(wrapped)).toBe("The price moved past your 0.5% limit. Nothing was spent; try again.");
    expect(explainError(new Error("User rejected the request."))).toMatch(/declined/);
  });
});
