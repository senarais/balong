// Feature 7: connect the user's own wallet. Plain helpers shared by the wallet provider, the
// connect button and the cards, kept free of React so they can be tested on their own.
import { BaseError, ContractFunctionRevertedError, UserRejectedRequestError, defineChain, type Chain } from "viem";
import { hardhat, sepolia } from "viem/chains";

/** Swaps and liquidity changes must land within this many seconds, or the pool refuses them. */
export const DEADLINE_SECONDS = 20 * 60;
/** Slippage used for live minimums (same 0.5% the swap card shows). */
export const SLIPPAGE_BPS = 50n;
/** The sample wallet's address in demo mode (made up, holds nothing on any chain). */
export const DEMO_ADDRESS = "0xBa10000000000000000000000000000000De7000";

/** The chain the site's settings point at, with the site's own RPC. */
export function chainFor(chainId: number, rpcUrl: string): Chain {
  const rpcUrls = { default: { http: [rpcUrl] } };
  if (chainId === sepolia.id) return { ...sepolia, rpcUrls };
  if (chainId === hardhat.id) return { ...hardhat, name: "Local test chain", rpcUrls };
  return defineChain({
    id: chainId,
    name: `Chain ${chainId}`,
    nativeCurrency: { name: "Ether", symbol: "ETH", decimals: 18 },
    rpcUrls,
  });
}

/** 0x1234…abcd */
export function shortAddress(address: string): string {
  return address.length > 10 ? `${address.slice(0, 6)}…${address.slice(-4)}` : address;
}

/** Unix seconds by which a transaction must be mined. */
export function deadlineFrom(nowSeconds: number, seconds = DEADLINE_SECONDS): bigint {
  return BigInt(Math.floor(nowSeconds) + seconds);
}

/** Whether the pool needs a new allowance before it may pull `amount`. */
export function needsApproval(allowance: bigint, amount: bigint): boolean {
  return allowance < amount;
}

/** Each payout minus the slippage, as the pool's removeLiquidity minimums (USDC first). */
export function withdrawMinimums(amounts: readonly bigint[], slippageBps = SLIPPAGE_BPS): bigint[] {
  return amounts.map((a) => (a * (10_000n - slippageBps)) / 10_000n);
}

/** Etherscan page of a transaction, only on Sepolia (a local chain has no explorer). */
export function explorerTxUrl(chainId: number, hash: string): string | null {
  return chainId === sepolia.id ? `https://sepolia.etherscan.io/tx/${hash}` : null;
}

// The pool's own errors, in words a person can act on.
const POOL_ERRORS: Record<string, string> = {
  Slippage: "The price moved past your 0.5% limit. Nothing was spent; try again.",
  StalePrice: "The price is too old right now, so the pool refused it.",
  InvalidPrice: "The price feed gave no usable price.",
  PriceUnavailable: "A stock in the pool has no usable price, so adding is paused.",
  NotEnoughLiquidity: "The pool doesn't hold enough of that token.",
  NotListed: "That token isn't listed in the pool.",
  Expired: "The deadline passed before the network took the transaction.",
  EnforcedPause: "The pool is paused right now.",
  ERC20InsufficientBalance: "Your wallet doesn't hold enough of that token.",
  ERC20InsufficientAllowance: "The pool wasn't allowed to take that much yet. Try again.",
  EmptyPool: "The pool is empty.",
  ZeroAmount: "The amount is too small.",
};

/** A short, plain reason for a failed wallet or contract call. */
export function explainError(err: unknown): string {
  if (err instanceof BaseError) {
    const rejected = err.walk((e) => e instanceof UserRejectedRequestError);
    if (rejected) return "You declined it in your wallet. Nothing was sent.";
    const reverted = err.walk((e) => e instanceof ContractFunctionRevertedError);
    if (reverted instanceof ContractFunctionRevertedError) {
      const name = reverted.data?.errorName ?? "";
      if (POOL_ERRORS[name]) return POOL_ERRORS[name];
      if (reverted.reason) return `The pool refused it: ${reverted.reason}`;
      if (name) return `The pool refused it (${name}).`;
    }
    return err.shortMessage || err.message.split("\n")[0];
  }
  const text = err instanceof Error ? err.message : String(err);
  if (/user rejected|user denied|rejected the request/i.test(text)) return "You declined it in your wallet. Nothing was sent.";
  return text.split("\n")[0].slice(0, 200);
}
