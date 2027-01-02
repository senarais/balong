import type { Metadata } from "next";
import { ModeBanner } from "@/components/mode-banner";
import { PoolProvider } from "@/components/pool-provider";
import { WalletProvider } from "@/components/wallet-provider";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";
import { SiteNav } from "@/components/site-nav";
import { DEMO_STOCKS } from "@/lib/demo-data";
import { getMode } from "@/lib/get-mode";
import { liveSettings } from "@/lib/live-settings";
import { chainFor } from "@/lib/wallet";
import "./globals.css";

export const metadata: Metadata = {
  title: "Balong · one pool for tokenized stocks",
  description:
    "Swap USDC with official tokenized stocks from every issuer, priced by Chainlink, from one shared liquidity pool.",
};

/** Demo mode: a new sample price round every 10 seconds (feature 5). */
const DEMO_TICK_MS = 10_000;

export default async function RootLayout({ children }: LayoutProps<"/">) {
  const mode = await getMode();
  const live = liveSettings(mode);
  const chainName = live ? chainFor(live.chainId, live.rpcUrl).name : "Sepolia";
  return (
    <html lang="en" className="h-full antialiased">
      <body className="flex min-h-full flex-col bg-kabut font-sans text-tinta">
        {/* The pool and the wallet are shared by the header and every section (features 2 and 7). */}
        <PoolProvider mode={mode.name} stocks={DEMO_STOCKS} live={live} demoTickMs={DEMO_TICK_MS}>
          <WalletProvider live={live}>
            <ModeBanner mode={mode} />
            <SiteHeader chainName={chainName} />
            <main className="flex-1">{children}</main>
            <SiteFooter />
            {/* On phones the page links float at the bottom (feature 8); the header has no room. */}
            <SiteNav placement="bottom" />
          </WalletProvider>
        </PoolProvider>
      </body>
    </html>
  );
}
