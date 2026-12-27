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
