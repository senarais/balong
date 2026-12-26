import type { Metadata } from "next";
import { ModeBanner } from "@/components/mode-banner";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";
import { getMode } from "@/lib/get-mode";
import "./globals.css";

export const metadata: Metadata = {
  title: "Balong · one pool for tokenized stocks",
  description:
    "Swap USDC with official tokenized stocks from every issuer, priced by Chainlink, from one shared liquidity pool.",
};

export default async function RootLayout({ children }: LayoutProps<"/">) {
  const mode = await getMode();
  return (
    <html lang="en" className="h-full antialiased">
      <body className="flex min-h-full flex-col bg-kabut font-sans text-tinta">
        <ModeBanner mode={mode} />
        <SiteHeader />
        <main className="flex-1">{children}</main>
        <SiteFooter />
      </body>
    </html>
  );
}
