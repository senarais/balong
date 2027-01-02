// Where the official stock list is read from: Supabase, only in live mode and only when both of
// its public settings exist. Otherwise null, and the list falls back to demo rows.
import { missingRegistryKeys, readRegistryEnv } from "@/lib/env";
import type { LiveSettings } from "@/lib/read-pool";
import type { RegistrySettings } from "@/lib/read-registry";

export function registrySettings(live: LiveSettings | null): RegistrySettings | null {
  const env = readRegistryEnv();
  if (!live || missingRegistryKeys(env).length > 0) return null;
  return {
    url: env.NEXT_PUBLIC_SUPABASE_URL!.replace(/\/+$/, ""),
    anonKey: env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    chainId: live.chainId,
  };
}
