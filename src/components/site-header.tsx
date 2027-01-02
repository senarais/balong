import Link from "next/link";
import { ChainChip } from "@/components/chain-chip";
import { Logo } from "@/components/logo";
import { SiteNav } from "@/components/site-nav";
import { WalletButton } from "@/components/wallet-button";

// Follows design-md/revolut/DESIGN.md (awesome-design-md, MIT): a solid bar in the page's own colour with
// a thin line under it, text links with the current page as a filled pill, and pill buttons on the right.
export function SiteHeader({ chainName }: { chainName: string }) {
  return (
    <header className="sticky top-0 z-30 border-b border-line bg-mist">
      <div className="mx-auto flex h-[72px] max-w-[1120px] items-center gap-8 px-5">
        <Link href="/" aria-label="Balong home" className="rounded-full focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ink">
          <Logo />
        </Link>
        <SiteNav placement="header" />
        <div className="ml-auto flex items-center gap-2">
          <ChainChip name={chainName} className="hidden sm:inline-flex" />
          <WalletButton />
        </div>
      </div>
    </header>
  );
}
