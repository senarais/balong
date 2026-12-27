// The live settings (chain, RPC, pool and USDC addresses) for a mode, or null in demo mode.
import { readLiveEnv } from "@/lib/env";
import type { Mode } from "@/lib/mode";
import type { LiveSettings } from "@/lib/read-pool";

export function liveSettings(mode: Mode): LiveSettings | null {
  if (mode.name !== "asli") return null;
  const env = readLiveEnv();
  return {
    rpcUrl: env.NEXT_PUBLIC_RPC_URL!,
    chainId: Number(env.NEXT_PUBLIC_CHAIN_ID),
    pool: env.NEXT_PUBLIC_POOL_ADDRESS!,
    usdc: env.NEXT_PUBLIC_USDC_ADDRESS!,
  };
}
