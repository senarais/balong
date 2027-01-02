import "./landing.css";
import { Closing } from "@/components/landing/closing";
import { Hero } from "@/components/landing/hero";
import { SwapShowcase } from "@/components/landing/swap-showcase";
import { IssuerCompare } from "@/components/issuer-compare";
import { LiquiditySection } from "@/components/liquidity-section";
import { PoolSection } from "@/components/pool-section";
import { PriceBoard } from "@/components/price-board";
import { RegistryProvider } from "@/components/registry-provider";
import { StockDirectory } from "@/components/stock-directory";
import { DEMO_STOCKS } from "@/lib/demo-data";
import { getMode } from "@/lib/get-mode";
import { liveSettings } from "@/lib/live-settings";
import { registrySettings } from "@/lib/registry-settings";

export default async function Home() {
  const mode = await getMode();
  // The official list is read from Supabase only in live mode, when both of its settings exist.
  const registry = registrySettings(liveSettings(mode));
  return (
    <div data-landing>
      <Hero stocks={DEMO_STOCKS} />
      <RegistryProvider stocks={DEMO_STOCKS} settings={registry}>
        <SwapShowcase stocks={DEMO_STOCKS} mode={mode.name} />
        <PriceBoard stocks={DEMO_STOCKS} />
        <PoolSection />
        <LiquiditySection />
        <StockDirectory />
        <IssuerCompare stocks={DEMO_STOCKS} />
      </RegistryProvider>
      <Closing mode={mode.name} />
    </div>
  );
}
