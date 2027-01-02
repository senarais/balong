import "../landing.css";
import type { Metadata } from "next";
import { RegistryProvider } from "@/components/registry-provider";
import { SwapWorkspace } from "@/components/swap-workspace";
import { DEMO_STOCKS } from "@/lib/demo-data";
import { getMode } from "@/lib/get-mode";
import { liveSettings } from "@/lib/live-settings";
import { registrySettings } from "@/lib/registry-settings";
import { parseSwapParams } from "@/lib/swap-url";

export const metadata: Metadata = {
  title: "Swap · Balong",
  description: "Swap USDC with official tokenized stocks at the Chainlink feed price, from one shared pool.",
};

// Feature 8: the swap page. /swap?token=TSLAx&side=sell opens that token on the selling side.
export default async function SwapPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const mode = await getMode();
  const live = liveSettings(mode);
  const symbols = DEMO_STOCKS.flatMap((s) => s.tokens.map((t) => t.symbol));
  const tickerOf = (symbol: string) => DEMO_STOCKS.find((s) => s.tokens.some((t) => t.symbol === symbol))?.ticker ?? "";
  const initial = parseSwapParams({ token: params.token, side: params.side }, symbols, tickerOf);
  return (
    <RegistryProvider stocks={DEMO_STOCKS} settings={registrySettings(live)}>
      <SwapWorkspace stocks={DEMO_STOCKS} mode={mode.name} initial={initial} />
    </RegistryProvider>
  );
}
