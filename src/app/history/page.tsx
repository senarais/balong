import "../landing.css";
import type { Metadata } from "next";
import { HistoryView } from "@/components/history-view";
import { DEMO_STOCKS } from "@/lib/demo-data";
import { readHistoryEnv } from "@/lib/env";
import { getMode } from "@/lib/get-mode";
import { liveSettings } from "@/lib/live-settings";
import { registrySettings } from "@/lib/registry-settings";

export const metadata: Metadata = {
  title: "Your history · Balong",
  description: "Every swap and pool move from your wallet, with the fee and the feed price each one used.",
};

// Feature 9: the connected wallet's transaction history.
export default async function HistoryPage() {
  const mode = await getMode();
  const live = liveSettings(mode);
  return (
    <HistoryView
      stocks={DEMO_STOCKS}
      mode={mode.name}
      live={live}
      supabase={registrySettings(live)}
      fromBlock={live ? readHistoryEnv().fromBlock : undefined}
    />
  );
}
