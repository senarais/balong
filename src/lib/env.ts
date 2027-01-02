// Every public setting the real (live) mode needs. Values come from Vercel /
// GitHub Secrets; names are listed in .env.example. Nothing secret lives here.
export const LIVE_ENV_KEYS = [
  "NEXT_PUBLIC_CHAIN_ID",
  "NEXT_PUBLIC_RPC_URL",
  "NEXT_PUBLIC_POOL_ADDRESS",
  "NEXT_PUBLIC_USDC_ADDRESS",
] as const;

export type LiveEnvKey = (typeof LIVE_ENV_KEYS)[number];

// Next.js inlines NEXT_PUBLIC_* only when written out literally.
export function readLiveEnv(): Record<LiveEnvKey, string | undefined> {
  return {
    NEXT_PUBLIC_CHAIN_ID: process.env.NEXT_PUBLIC_CHAIN_ID,
    NEXT_PUBLIC_RPC_URL: process.env.NEXT_PUBLIC_RPC_URL,
    NEXT_PUBLIC_POOL_ADDRESS: process.env.NEXT_PUBLIC_POOL_ADDRESS,
    NEXT_PUBLIC_USDC_ADDRESS: process.env.NEXT_PUBLIC_USDC_ADDRESS,
  };
}

// The official stock list (feature 3) lives in Supabase, schema "balong", table "stocks".
// The anon key is the public, read-only key: row level security only allows reading.
export const REGISTRY_ENV_KEYS = ["NEXT_PUBLIC_SUPABASE_URL", "NEXT_PUBLIC_SUPABASE_ANON_KEY"] as const;
export type RegistryEnvKey = (typeof REGISTRY_ENV_KEYS)[number];

export function readRegistryEnv(): Record<RegistryEnvKey, string | undefined> {
  return {
    NEXT_PUBLIC_SUPABASE_URL: process.env.NEXT_PUBLIC_SUPABASE_URL,
    NEXT_PUBLIC_SUPABASE_ANON_KEY: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
  };
}

export function missingRegistryKeys(env: Partial<Record<RegistryEnvKey, string | undefined>>): RegistryEnvKey[] {
  return REGISTRY_ENV_KEYS.filter((key) => !env[key] || env[key]!.trim() === "");
}

// Feature 9: transaction history. Both are optional; without them the history page reads the chain.
// NEXT_PUBLIC_POOL_FROM_BLOCK: the block the pool was deployed at (public), so history starts there.
// SUPABASE_SERVICE_ROLE_KEY: server only (never NEXT_PUBLIC_), lets /api/history/sync copy pool
// events into Supabase. It is a secret: it lives in Vercel / GitHub Secrets, never in the repo.
export function readHistoryEnv(): { fromBlock: number | undefined } {
  const raw = process.env.NEXT_PUBLIC_POOL_FROM_BLOCK?.trim();
  const n = raw ? Number(raw) : NaN;
  return { fromBlock: Number.isInteger(n) && n >= 0 ? n : undefined };
}

export function readServiceKey(): string | undefined {
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  return key ? key : undefined;
}
