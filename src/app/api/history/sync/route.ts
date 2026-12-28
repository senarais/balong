// Feature 9: copies new BalongPool events into Supabase (balong.transactions), so the history page
// reads one table instead of the whole chain. Runs on the server only, with the service role key.
// Without live settings, Supabase settings or the key it does nothing and says what is missing;
// it never fails the page.
import { NextResponse } from "next/server";
import { missingRegistryKeys, readHistoryEnv, readLiveEnv, readRegistryEnv, readServiceKey } from "@/lib/env";
import { resolveMode } from "@/lib/mode";
import { readChainHistory } from "@/lib/read-history";
import { syncHistory, type SyncResult } from "@/lib/supabase-history";

export const dynamic = "force-dynamic";

export async function POST(): Promise<NextResponse<SyncResult>> {
  const liveEnv = readLiveEnv();
  const mode = resolveMode(liveEnv);
  const registry = readRegistryEnv();
  const serviceKey = readServiceKey();
  const missing: string[] = [...mode.missing, ...missingRegistryKeys(registry)];
  if (!serviceKey) missing.push("SUPABASE_SERVICE_ROLE_KEY");
  if (missing.length > 0) return NextResponse.json({ status: "skipped", missing });

  const result = await syncHistory({
    live: {
      rpcUrl: liveEnv.NEXT_PUBLIC_RPC_URL!,
      chainId: Number(liveEnv.NEXT_PUBLIC_CHAIN_ID),
      pool: liveEnv.NEXT_PUBLIC_POOL_ADDRESS!,
      usdc: liveEnv.NEXT_PUBLIC_USDC_ADDRESS!,
    },
    supabase: { url: registry.NEXT_PUBLIC_SUPABASE_URL!, serviceKey: serviceKey! },
    startBlock: readHistoryEnv().fromBlock,
    read: readChainHistory,
  });
  return NextResponse.json(result, { status: result.status === "error" ? 502 : 200 });
}
